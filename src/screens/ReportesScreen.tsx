import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import * as SpeechRecognition from 'expo-speech-recognition';
import { ejecutarAgenteErp, ReporteGenerativoPayload } from '../api/adminApi';
import { authManager } from '../auth/AuthManager';
import { config } from '../config/env';
import {
  authenticateWithBiometrics,
  downloadAndShareReport,
  requestSpeechRecognitionPermissions,
  scheduleLocalNotification,
} from '../native/resources';
import { ManualReportBuilder } from './ManualReportBuilder';

export const ReportesScreen: React.FC = () => {
  const [activeMode, setActiveMode] = useState<'ia' | 'manual'>('ia');

  // IA Mode State
  const [instruccion, setInstruccion] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [respuestaNatural, setRespuestaNatural] = useState<string | null>(null);
  const [reporte, setReporte] = useState<ReporteGenerativoPayload | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  // Auto-submit after voice transcription (S4 / T3)
  useEffect(() => {
    let resultSub: any = null;
    let endSub: any = null;

    try {
      const module = SpeechRecognition.ExpoSpeechRecognitionModule;
      if (module?.addListener) {
        resultSub = module.addListener('result', (event: any) => {
          const transcript = event?.results?.[0]?.transcript || '';
          if (transcript) {
            setInstruccion(transcript);
            if (event.isFinal) {
              // Auto-submit automatically after speech transcription completes
              handleSubmit(transcript);
            }
          }
        });

        endSub = module.addListener('end', () => {
          setIsRecording(false);
        });
      }
    } catch {
      // Mocked or non-supported environment
    }

    return () => {
      if (resultSub?.remove) resultSub.remove();
      if (endSub?.remove) endSub.remove();
    };
  }, []);

  const handleToggleVoiceRecording = async () => {
    if (isRecording) {
      try {
        SpeechRecognition.ExpoSpeechRecognitionModule.stop();
      } catch {
        // Safe catch
      }
      setIsRecording(false);
      return;
    }

    const hasPermission = await requestSpeechRecognitionPermissions();
    if (!hasPermission) {
      Alert.alert('Permiso requerido', 'Se requiere acceso al micrófono para el reconocimiento de voz');
      return;
    }

    try {
      setIsRecording(true);
      setError(null);
      SpeechRecognition.ExpoSpeechRecognitionModule.start({
        lang: 'es-BO',
        interimResults: true,
        maxAlternatives: 1,
      });
    } catch (err: any) {
      setIsRecording(false);
      setError(err.message || 'Error al iniciar reconocimiento de voz');
    }
  };

  const handleSubmit = async (overridePrompt?: string) => {
    const textToRun = overridePrompt ?? instruccion;
    if (!textToRun.trim()) {
      setError('Escribe o dicta una consulta para el agente ERP');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const resp = await ejecutarAgenteErp(textToRun.trim());
      setRespuestaNatural(resp.respuestaNaturalAgente);
      setReporte(resp.reporteGenerado || null);
    } catch (err: any) {
      setError(err.message || 'Error al ejecutar la instrucción con el agente ERP');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (format: 'pdf' | 'xlsx') => {
    if (!reporte) return;

    // Biometric confirmation for sensitive export/share action (S5, S6)
    const bioResult = await authenticateWithBiometrics(
      `Confirme su identidad biométrica para exportar y compartir el reporte en formato ${format.toUpperCase()}`
    );
    if (!bioResult.success) {
      Alert.alert('Acción cancelada', bioResult.error || 'Confirmación biométrica requerida para exportar');
      return;
    }

    setDownloading(true);
    try {
      const exportUrl = config.endpoints.reportExport(reporte.reporteId, format);
      const filename = `reporte_${reporte.reporteId.slice(0, 8)}.${format}`;
      const token = authManager.getState().accessToken;
      const res = await downloadAndShareReport(exportUrl, filename, token);
      if (res.success) {
        await scheduleLocalNotification(
          'Reporte Listo',
          `El reporte "${reporte.titulo}" en formato ${format.toUpperCase()} se descargó correctamente.`,
          1
        );
      } else {
        Alert.alert('Error de descarga', res.error || 'No se pudo descargar el archivo');
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <ScrollView style={styles.container} testID="reportes-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Centro de Reportes</Text>
        <Text style={styles.subtitle}>
          Consultas Inteligentes con IA y Constructor Manual (S1, S2, S6)
        </Text>
      </View>

      {/* Mode Selector Tabs */}
      <View style={styles.modeTabsRow}>
        <TouchableOpacity
          style={[styles.modeTab, activeMode === 'ia' && styles.modeTabActive]}
          onPress={() => setActiveMode('ia')}
          testID="mode-tab-ia"
        >
          <Text style={[styles.modeTabText, activeMode === 'ia' && styles.modeTabTextActive]}>
            🤖 Agente IA & Voz
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.modeTab, activeMode === 'manual' && styles.modeTabActive]}
          onPress={() => setActiveMode('manual')}
          testID="mode-tab-manual"
        >
          <Text style={[styles.modeTabText, activeMode === 'manual' && styles.modeTabTextActive]}>
            🛠️ Constructor Manual
          </Text>
        </TouchableOpacity>
      </View>

      {/* Mode 1: IA Generativa & Dictado por voz con auto-submit */}
      {activeMode === 'ia' && (
        <>
          <View style={styles.promptCard}>
            <TextInput
              style={styles.input}
              placeholder="Ej: ¿Cuáles fueron los ingresos del mes? o pulsa el micrófono"
              placeholderTextColor="#9CA3AF"
              value={instruccion}
              onChangeText={setInstruccion}
              multiline
              testID="prompt-input"
            />

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.micButton, isRecording && styles.micButtonRecording]}
                onPress={handleToggleVoiceRecording}
                testID="voice-record-btn"
              >
                <Text style={styles.micButtonText}>
                  {isRecording ? '🔴 Grabando... (Habla)' : '🎙️ Dictar por Voz'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.sendButton}
                onPress={() => handleSubmit()}
                disabled={loading}
                testID="send-prompt-btn"
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.sendButtonText}>Consultar</Text>
                )}
              </TouchableOpacity>
            </View>

            {error ? <Text style={styles.errorText} testID="report-error">{error}</Text> : null}
          </View>

          {respuestaNatural ? (
            <View style={styles.responseCard} testID="agent-response-box">
              <Text style={styles.responseTitle}>Respuesta del Agente ERP</Text>
              <Text style={styles.responseText}>{respuestaNatural}</Text>

              {reporte ? (
                <View style={styles.reportPreview} testID="report-preview-box">
                  <Text style={styles.reportTitle}>{reporte.titulo || 'Vista previa del reporte'}</Text>
                  <Text style={styles.reportMeta}>
                    Tipo sugerido: {reporte.tipoGraficoSugerido} • {reporte.columnas.length} columnas
                  </Text>

                  {reporte.filasTruncadas && (
                    <View style={styles.truncatedNotice}>
                      <Text style={styles.truncatedNoticeText}>
                        ⚠️ Reporte limitado a 500 filas máximas para optimizar rendimiento.
                      </Text>
                    </View>
                  )}

                  {(() => {
                    let parsedRows: any[] = [];
                    if (Array.isArray((reporte as any).filas)) {
                      parsedRows = (reporte as any).filas;
                    } else if (typeof reporte.filasJson === 'string' && reporte.filasJson.trim()) {
                      try {
                        const decoded = JSON.parse(reporte.filasJson);
                        if (Array.isArray(decoded)) parsedRows = decoded;
                      } catch {
                        parsedRows = [];
                      }
                    }
                    if (parsedRows.length === 0 || reporte.columnas.length === 0) return null;
                    const previewRows = parsedRows.slice(0, 10);
                    return (
                      <ScrollView horizontal style={{ marginVertical: 10 }} testID="ia-report-table">
                        <View>
                          <View style={{ flexDirection: 'row', backgroundColor: '#E5E7EB', paddingVertical: 6, paddingHorizontal: 4 }}>
                            {reporte.columnas.map((col, idx) => (
                              <Text key={idx} style={{ width: 110, fontSize: 11, fontWeight: '700', color: '#111827', paddingHorizontal: 4 }}>
                                {col}
                              </Text>
                            ))}
                          </View>
                          {previewRows.map((row, rIdx) => (
                            <View key={rIdx} style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#E5E7EB', paddingVertical: 5, paddingHorizontal: 4 }}>
                              {reporte.columnas.map((col, cIdx) => {
                                const val = Array.isArray(row) ? row[cIdx] : row?.[col];
                                return (
                                  <Text key={cIdx} style={{ width: 110, fontSize: 11, color: '#374151', paddingHorizontal: 4 }} numberOfLines={2}>
                                    {val !== undefined && val !== null ? String(val) : '-'}
                                  </Text>
                                );
                              })}
                            </View>
                          ))}
                          {parsedRows.length > 10 ? (
                            <Text style={{ fontSize: 11, color: '#6B7280', marginTop: 4 }}>
                              Mostrando 10 de {parsedRows.length} filas. Exporta PDF o Excel para ver el detalle completo.
                            </Text>
                          ) : null}
                        </View>
                      </ScrollView>
                    );
                  })()}

                  <View style={styles.exportRow}>
                    <TouchableOpacity
                      style={[styles.exportBtn, styles.pdfBtn]}
                      onPress={() => handleDownload('pdf')}
                      disabled={downloading}
                      testID="export-pdf-btn"
                    >
                      <Text style={styles.exportBtnText}>📄 Exportar PDF</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.exportBtn, styles.excelBtn]}
                      onPress={() => handleDownload('xlsx')}
                      disabled={downloading}
                      testID="export-xlsx-btn"
                    >
                      <Text style={styles.exportBtnText}>📊 Exportar Excel</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}
        </>
      )}

      {/* Mode 2: Constructor Manual de Reportes (S1, S2, S4) */}
      {activeMode === 'manual' && <ManualReportBuilder />}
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
    marginBottom: 14,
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
  modeTabsRow: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: 8,
    padding: 3,
    marginBottom: 16,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 6,
  },
  modeTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 2,
    elevation: 2,
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
  },
  modeTabTextActive: {
    color: '#1E3A8A',
    fontWeight: '700',
  },
  promptCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 2,
  },
  input: {
    minHeight: 80,
    borderColor: '#E5E7EB',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    textAlignVertical: 'top',
    backgroundColor: '#F9FAFB',
    marginBottom: 12,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  micButton: {
    flex: 1,
    backgroundColor: '#4B5563',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  micButtonRecording: {
    backgroundColor: '#DC2626',
  },
  micButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
  sendButton: {
    flex: 1,
    backgroundColor: '#2563EB',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  errorText: {
    color: '#DC2626',
    marginTop: 8,
    fontSize: 12,
  },
  responseCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 40,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 2,
  },
  responseTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E40AF',
    marginBottom: 8,
  },
  responseText: {
    fontSize: 14,
    color: '#1F2937',
    lineHeight: 20,
    marginBottom: 16,
  },
  reportPreview: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
  },
  reportTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  reportMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 12,
  },
  truncatedNotice: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
    borderWidth: 1,
    borderRadius: 6,
    padding: 8,
    marginBottom: 10,
  },
  truncatedNoticeText: {
    fontSize: 11,
    color: '#92400E',
  },
  exportRow: {
    flexDirection: 'row',
    gap: 10,
  },
  exportBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 6,
    alignItems: 'center',
  },
  pdfBtn: {
    backgroundColor: '#DC2626',
  },
  excelBtn: {
    backgroundColor: '#059669',
  },
  exportBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
});
