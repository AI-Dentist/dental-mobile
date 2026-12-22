import * as LocalAuthentication from 'expo-local-authentication';
import * as SpeechRecognition from 'expo-speech-recognition';
import * as Camera from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform, Vibration } from 'react-native';
import { authManager } from '../auth/AuthManager';

/**
 * Normalizes MS3 timestamps ("YYYY-MM-DD HH:mm:ss" or ISO) into a Date.
 * Hermes returns Invalid Date for the space-separated form, so the separator is rewritten.
 * Timestamps without an offset are interpreted as Bolivia time (UTC-4).
 */
export function parseCitaDate(value: string): Date {
  let text = (value || '').trim().replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) text += ':00';
  if (/T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(text)) text += '-04:00';
  return new Date(text);
}

/** Short haptic feedback (vibration motor) for live alerts and confirmations. */
export function hapticFeedback(kind: 'success' | 'alert' = 'success'): void {
  try {
    Vibration.vibrate(kind === 'alert' ? [0, 250, 120, 250] : 60);
  } catch {
    // vibration unavailable (simulator / web)
  }
}

/**
 * 1. Biometrics (expo-local-authentication)
 * Used to unlock saved sessions and authorize sensitive actions.
 */
export async function authenticateWithBiometrics(
  promptMessage = 'Autenticación biométrica Dental Mobile'
): Promise<{ success: boolean; error?: string }> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) {
      return { success: false, error: 'Dispositivo sin hardware biométrico' };
    }
    // Without enrolled biometrics the OS prompt still offers the device PIN / pattern fallback.
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Usar PIN del dispositivo',
      cancelLabel: 'Cancelar',
      disableDeviceFallback: false,
    });
    return { success: result.success, error: result.success ? undefined : result.error };
  } catch (err: any) {
    return { success: false, error: err.message || 'Error biométrico' };
  }
}

/**
 * 2. Speech Recognition (expo-speech-recognition)
 * Microphone + speech recognition in es-BO / es-ES for voice report requests.
 */
export async function requestSpeechRecognitionPermissions(): Promise<boolean> {
  try {
    const res = await SpeechRecognition.ExpoSpeechRecognitionModule.requestPermissionsAsync();
    return res.status === 'granted';
  } catch {
    return false;
  }
}

/**
 * 3. Camera & Document Preview (expo-camera + expo-image-picker)
 * Captures and previews clinical documents (target S3 arrives in later phases).
 */
export async function captureDocumentImage(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    return null;
  }
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    quality: 0.8,
  });
  if (!result.canceled && result.assets && result.assets.length > 0) {
    return result.assets[0].uri;
  }
  return null;
}

export async function pickDocumentImage(): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    return null;
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    quality: 0.8,
  });
  if (!result.canceled && result.assets && result.assets.length > 0) {
    return result.assets[0].uri;
  }
  return null;
}

/**
 * 4. Notifications (expo-notifications)
 * Local notifications for report-ready and appointment reminders.
 */
export async function configureNotifications(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Avisos de la clínica',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldPresentAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

export async function scheduleLocalNotification(
  title: string,
  body: string,
  secondsFromNow = 1
): Promise<string> {
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: Math.max(1, secondsFromNow),
    },
  });
  return id;
}

export interface AppointmentReminderScheduleResult {
  notificationId: string;
  citaId: string;
  fechaHora: string;
  secondsAhead: number;
}

/**
 * Derives a local notification reminder from an actual MS3 appointment (S5, S6).
 */
export async function scheduleAppointmentReminder(
  cita: { id: string; motivo?: string | null; fechaHora: string; pacienteId?: string },
  bufferMinutes = 60
): Promise<AppointmentReminderScheduleResult> {
  const citaDate = parseCitaDate(cita.fechaHora);
  const now = new Date();
  const diffMillis = citaDate.getTime() - now.getTime();

  let targetSeconds = Math.round((diffMillis - bufferMinutes * 60 * 1000) / 1000);
  if (targetSeconds <= 0) {
    targetSeconds = Math.max(1, Math.round(diffMillis / 1000));
  }
  if (isNaN(targetSeconds) || targetSeconds <= 0) {
    targetSeconds = 1;
  }

  const title = 'Recordatorio de Cita Odontológica';
  const body = `Cita de ${cita.motivo || 'Consulta'} programada para ${cita.fechaHora}`;

  const notificationId = await scheduleLocalNotification(title, body, targetSeconds);
  return {
    notificationId,
    citaId: cita.id,
    fechaHora: cita.fechaHora,
    secondsAhead: targetSeconds,
  };
}

/**
 * 5. File System & Sharing (expo-file-system + expo-sharing)
 * Downloads real PDF/XLSX report files from the export endpoint and opens the native share sheet.
 */
export async function downloadAndShareReport(
  exportUrl: string,
  filename: string,
  authToken?: string | null
): Promise<{ success: boolean; localUri?: string; error?: string }> {
  try {
    const isSharingAvailable = await Sharing.isAvailableAsync();
    const destinationUri = `${FileSystem.documentDirectory || FileSystem.cacheDirectory || ''}${filename}`;

    const headers: Record<string, string> = {};
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }

    const downloadResult = await FileSystem.downloadAsync(exportUrl, destinationUri, {
      headers,
    });

    if (downloadResult.status !== 200) {
      if (downloadResult.status === 401) {
        await authManager.triggerUnauthorized();
      }
      return {
        success: false,
        error: `Error al descargar archivo (HTTP ${downloadResult.status})`,
      };
    }

    if (isSharingAvailable) {
      await Sharing.shareAsync(downloadResult.uri);
    }

    return { success: true, localUri: downloadResult.uri };
  } catch (err: any) {
    return { success: false, error: err.message || 'Error al descargar o compartir archivo' };
  }
}
