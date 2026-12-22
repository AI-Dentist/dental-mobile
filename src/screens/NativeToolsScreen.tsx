import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, Alert, ActivityIndicator } from 'react-native';
import {
  authenticateWithBiometrics,
  captureDocumentImage,
  pickDocumentImage,
  scheduleLocalNotification,
  hapticFeedback,
} from '../native/resources';
import { analizarRadiografia, HallazgoRadiografia } from '../api/adminApi';

export const NativeToolsScreen: React.FC = () => {
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [biometricStatus, setBiometricStatus] = useState<string | null>(null);
  const [notificationStatus, setNotificationStatus] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<{ hallazgos: HallazgoRadiografia[]; resumen?: string } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleBiometrics = async () => {
    setBiometricStatus('Verificando...');
    const res = await authenticateWithBiometrics('Confirmar identidad para acción sensible');
    if (res.success) {
      hapticFeedback('success');
      setBiometricStatus('✅ Biometría autenticada correctamente');
    } else {
      setBiometricStatus(`❌ Error o cancelado: ${res.error}`);
    }
  };

  const handleCaptureCamera = async () => {
    const uri = await captureDocumentImage();
    if (uri) {
      setCapturedUri(uri);
      setAiResult(null);
      setAiError(null);
    } else {
      Alert.alert('Cámara', 'Captura cancelada o sin permisos concedidos');
    }
  };

  const handlePickGallery = async () => {
    const uri = await pickDocumentImage();
    if (uri) {
      setCapturedUri(uri);
      setAiResult(null);
      setAiError(null);
    }
  };

  const handleAnalyzeRadiograph = async () => {
    if (!capturedUri) return;
    setAnalyzing(true);
    setAiError(null);
    setAiResult(null);
    try {
      const data = await analizarRadiografia(capturedUri);
      const rawList =
        data?.hallazgos ||
        data?.detecciones ||
        data?.detections ||
        data?.predicciones ||
        data?.data?.hallazgos ||
        data?.data?.detecciones ||
        [];
      const hallazgos: HallazgoRadiografia[] = Array.isArray(rawList) ? rawList : [];
      const resumen =
        data?.resumen ||
        data?.mensaje ||
        data?.modelo ||
        `Análisis completado (${hallazgos.length} hallazgo${hallazgos.length === 1 ? '' : 's'} detectado${hallazgos.length === 1 ? '' : 's'}).`;
      setAiResult({ hallazgos, resumen });
      hapticFeedback('success');
    } catch (err: any) {
      setAiError(err?.responseBody?.message || err?.message || 'No se pudo analizar la radiografía en MS2.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleTestNotification = async () => {
    try {
      const id = await scheduleLocalNotification(
        'Dental Mobile - Recordatorio',
        'Tu cita de control está programada para el día de mañana a las 10:00.',
        2
      );
      setNotificationStatus(`Notificación programada con ID: ${id}`);
    } catch (err: any) {
      setNotificationStatus(`Error: ${err.message}`);
    }
  };

  return (
    <ScrollView style={styles.container} testID="native-tools-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Recursos Nativos (S5)</Text>
        <Text style={styles.subtitle}>
          Biometría, Cámara/Documentos, Notificaciones y Almacenamiento
        </Text>
      </View>

      {/* 1. Biometrics */}
      <View style={styles.card} testID="native-biometrics-card">
        <Text style={styles.cardTitle}>1. Biometría (expo-local-authentication)</Text>
        <Text style={styles.cardDesc}>
          Desbloquea la sesión guardada y confirma acciones sensibles.
        </Text>
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={handleBiometrics}
          testID="biometrics-btn"
        >
          <Text style={styles.actionBtnText}>Probar Autenticación Biométrica</Text>
        </TouchableOpacity>
        {biometricStatus ? (
          <Text style={styles.statusText} testID="biometrics-status">{biometricStatus}</Text>
        ) : null}
      </View>

      {/* 2. Camera & Radiograph AI Analysis (MS2 YOLO11 ONNX) */}
      <View style={styles.card} testID="native-camera-card">
        <Text style={styles.cardTitle}>2. Escáner de Radiografías con IA (MS2 ONNX)</Text>
        <Text style={styles.cardDesc}>
          Captura o selecciona una radiografía dental para analizar patologías en tiempo real con el modelo YOLO11 ONNX de MS2.
        </Text>
        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.flex1]}
            onPress={handleCaptureCamera}
            testID="camera-btn"
          >
            <Text style={styles.actionBtnText}>📷 Tomar Foto</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.flex1, styles.secondaryBtn]}
            onPress={handlePickGallery}
            testID="gallery-btn"
          >
            <Text style={styles.actionBtnText}>🖼️ Galería</Text>
          </TouchableOpacity>
        </View>

        {capturedUri ? (
          <View style={styles.previewContainer} testID="image-preview">
            <Text style={styles.previewTitle}>Imagen seleccionada:</Text>
            <Image source={{ uri: capturedUri }} style={styles.image} />
            <TouchableOpacity
              style={[styles.actionBtn, { marginTop: 10, alignSelf: 'stretch', backgroundColor: '#7C3AED' }]}
              onPress={handleAnalyzeRadiograph}
              disabled={analyzing}
              testID="analyze-radiograph-btn"
            >
              {analyzing ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.actionBtnText}>🧠 Analizar Radiografía con IA (MS2)</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}

        {aiError ? (
          <Text style={[styles.statusText, { color: '#DC2626' }]} testID="ai-radiograph-error">
            {aiError}
          </Text>
        ) : null}

        {aiResult ? (
          <View style={{ marginTop: 10, padding: 10, backgroundColor: '#F5F3FF', borderRadius: 8 }} testID="ai-radiograph-result">
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#4C1D95' }}>{aiResult.resumen}</Text>
            {aiResult.hallazgos.length === 0 ? (
              <Text style={{ fontSize: 12, color: '#6B7280', marginTop: 4 }}>
                Sin hallazgos patológicos relevantes detectados.
              </Text>
            ) : (
              aiResult.hallazgos.map((h, idx) => {
                const label = h.clase || h.label || `Hallazgo #${idx + 1}`;
                const score = typeof h.confianza === 'number' ? h.confianza : typeof h.confidence === 'number' ? h.confidence : null;
                const pct = score !== null ? ` (${Math.round((score <= 1 ? score * 100 : score))}%)` : '';
                return (
                  <Text key={idx} style={{ fontSize: 12, color: '#1F2937', marginTop: 4 }}>
                    • {label}{pct}
                  </Text>
                );
              })
            )}
          </View>
        ) : null}
      </View>

      {/* 3. Notifications */}
      <View style={styles.card} testID="native-notifications-card">
        <Text style={styles.cardTitle}>3. Notificaciones Locales (expo-notifications)</Text>
        <Text style={styles.cardDesc}>
          Notificaciones de reportes listos y recordatorios de citas.
        </Text>
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={handleTestNotification}
          testID="notification-btn"
        >
          <Text style={styles.actionBtnText}>Enviar Notificación de Prueba</Text>
        </TouchableOpacity>
        {notificationStatus ? (
          <Text style={styles.statusText} testID="notification-status">{notificationStatus}</Text>
        ) : null}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    padding: 16,
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#111827',
  },
  subtitle: {
    fontSize: 13,
    color: '#4B5563',
    marginTop: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 4,
  },
  cardDesc: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 12,
    lineHeight: 16,
  },
  actionBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  secondaryBtn: {
    backgroundColor: '#4B5563',
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flex1: {
    flex: 1,
  },
  statusText: {
    fontSize: 12,
    color: '#059669',
    marginTop: 8,
  },
  previewContainer: {
    marginTop: 12,
    alignItems: 'center',
  },
  previewTitle: {
    fontSize: 12,
    color: '#374151',
    marginBottom: 6,
  },
  image: {
    width: 200,
    height: 150,
    borderRadius: 8,
    resizeMode: 'cover',
  },
});
