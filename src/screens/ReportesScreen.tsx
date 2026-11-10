import React, { useState } from 'react';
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
import { ejecutarAgenteErp, ReporteGenerativoPayload } from '../api/adminApi';
import { authManager } from '../auth/AuthManager';
import { config } from '../config/env';
import { downloadAndShareReport } from '../native/resources';

interface ReportesScreenProps {
  onStartVoiceRecording?: () => void;
}

export const ReportesScreen: React.FC<ReportesScreenProps> = ({ onStartVoiceRecording }) => {
  const [instruccion, setInstruccion] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [respuestaNatural, setRespuestaNatural] = useState<string | null>(null);
  const [reporte, setReporte] = useState<ReporteGenerativoPayload | null>(null);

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
    setDownloading(true);
    try {
      const exportUrl = config.endpoints.reportExport(reporte.reporteId, format);
      const filename = `reporte_${reporte.reporteId.slice(0, 8)}.${format}`;
      const token = authManager.getState().accessToken;
      const res = await downloadAndShareReport(exportUrl, filename, token);
      if (!res.success) {
        Alert.alert('Error de descarga', res.error || 'No se pudo descargar el archivo');
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <ScrollView style={styles.container} testID="reportes-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Reportes e IA Generativa</Text>
        <Text style={styles.subtitle}>
          Agente Inteligente ERP vía MS1 GraphQL (`ejecutarAgenteErp`)
        </Text>
      </View>

      {/* Manual Table Builder disabled entry per S6 */}
      <View style={styles.disabledBanner} testID="manual-builder-disabled">
        <Text style={styles.disabledBannerTitle}>Constructor Manual de Tablas</Text>
        <Text style={styles.disabledBannerText}>
          [Pendiente de Backend] — Estará disponible en fase posterior.
        </Text>
      </View>

      <View style={styles.promptCard}>
        <TextInput
          style={styles.input}
          placeholder="Ej: ¿Cuáles fueron las ventas de implantes del último mes?"
          placeholderTextColor="#9CA3AF"
          value={instruccion}
          onChangeText={setInstruccion}
          multiline
          testID="prompt-input"
        />

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.micButton}
            onPress={onStartVoiceRecording}
            testID="voice-record-btn"
          >
            <Text style={styles.micButtonText}>🎙️ Dictar por Voz</Text>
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
  disabledBanner: {
    backgroundColor: '#E5E7EB',
    borderColor: '#D1D5DB',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 16,
  },
  disabledBannerTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B7280',
  },
  disabledBannerText: {
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 2,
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
  micButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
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
