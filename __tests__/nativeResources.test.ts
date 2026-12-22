import * as LocalAuthentication from 'expo-local-authentication';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Notifications from 'expo-notifications';
import {
  authenticateWithBiometrics,
  configureNotifications,
  downloadAndShareReport,
  parseCitaDate,
  scheduleLocalNotification,
} from '../src/native/resources';

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(),
  isEnrolledAsync: jest.fn(),
  authenticateAsync: jest.fn(),
}));

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///data/user/0/com.aidentist.dentalmobile/files/',
  cacheDirectory: 'file:///data/user/0/com.aidentist.dentalmobile/cache/',
  downloadAsync: jest.fn(),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

jest.mock('expo-notifications', () => ({
  setNotificationChannelAsync: jest.fn().mockResolvedValue(undefined),
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  scheduleNotificationAsync: jest.fn(),
  AndroidImportance: { MAX: 5 },
  SchedulableTriggerInputTypes: {
    TIME_INTERVAL: 'timeInterval',
  },
}));

describe('S5 Native Resources (Functional and boundary-mocked in tests)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('authenticateWithBiometrics delegates to expo-local-authentication', async () => {
    (LocalAuthentication.hasHardwareAsync as jest.Mock).mockResolvedValue(true);
    (LocalAuthentication.isEnrolledAsync as jest.Mock).mockResolvedValue(true);
    (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValue({ success: true });

    const res = await authenticateWithBiometrics();
    expect(res.success).toBe(true);
    expect(LocalAuthentication.authenticateAsync).toHaveBeenCalled();
  });

  it('authenticateWithBiometrics returns error if hardware is missing', async () => {
    (LocalAuthentication.hasHardwareAsync as jest.Mock).mockResolvedValue(false);

    const res = await authenticateWithBiometrics();
    expect(res.success).toBe(false);
    expect(res.error).toBe('Dispositivo sin hardware biométrico');
  });

  it('downloadAndShareReport downloads file with Bearer header and invokes share sheet', async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
    (FileSystem.downloadAsync as jest.Mock).mockResolvedValue({
      status: 200,
      uri: 'file:///data/user/0/com.aidentist.dentalmobile/files/reporte.pdf',
    });

    const res = await downloadAndShareReport(
      'https://20-83-242-208.sslip.io/api/v1/reports/export/rep-123/pdf',
      'reporte.pdf',
      'mock_token_jwt'
    );

    expect(res.success).toBe(true);
    expect(FileSystem.downloadAsync).toHaveBeenCalledWith(
      'https://20-83-242-208.sslip.io/api/v1/reports/export/rep-123/pdf',
      'file:///data/user/0/com.aidentist.dentalmobile/files/reporte.pdf',
      {
        headers: {
          Authorization: 'Bearer mock_token_jwt',
        },
      }
    );
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      'file:///data/user/0/com.aidentist.dentalmobile/files/reporte.pdf'
    );
  });

  it('scheduleLocalNotification schedules local reminder via expo-notifications', async () => {
    (Notifications.scheduleNotificationAsync as jest.Mock).mockResolvedValue('notif-id-777');

    const id = await scheduleLocalNotification('Título', 'Cuerpo', 5);
    expect(id).toBe('notif-id-777');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      content: {
        title: 'Título',
        body: 'Cuerpo',
        sound: true,
      },
      trigger: {
        type: 'timeInterval',
        seconds: 5,
      },
    });
  });

  it('parseCitaDate parses space-separated MS3 timestamps without returning NaN', () => {
    const parsed = parseCitaDate('2026-12-22 10:30:00');
    expect(Number.isNaN(parsed.getTime())).toBe(false);
    expect(parsed.toISOString()).toBe('2026-12-22T14:30:00.000Z');
  });

  it('configureNotifications sets handler, channel, and requests permissions', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: true });

    const granted = await configureNotifications();
    expect(granted).toBe(true);
    expect(Notifications.setNotificationHandler).toHaveBeenCalled();
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalled();
  });
});
