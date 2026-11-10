import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity, Alert } from 'react-native';
import { fetchCitas, CitaItem } from '../api/adminApi';
import { scheduleAppointmentReminder } from '../native/resources';

export const CitasScreen: React.FC = () => {
  const [citas, setCitas] = useState<CitaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mlDisponible, setMlDisponible] = useState(false);
  const [scheduledReminders, setScheduledReminders] = useState<Record<string, string>>({});
  const [syncingReminders, setSyncingReminders] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  const handleScheduleReminder = async (cita: CitaItem) => {
    try {
      const res = await scheduleAppointmentReminder(cita);
      setScheduledReminders((prev) => ({
        ...prev,
        [cita.id]: `Recordatorio programado (${res.fechaHora})`,
      }));
    } catch (err: any) {
      Alert.alert('Error', err.message || 'No se pudo programar el recordatorio');
    }
  };

  const handleSyncAllReminders = async () => {
    if (citas.length === 0) return;
    setSyncingReminders(true);
    setSyncStatus(null);
    try {
      let count = 0;
      const nextScheduled: Record<string, string> = { ...scheduledReminders };
      for (const cita of citas) {
        const res = await scheduleAppointmentReminder(cita);
        nextScheduled[cita.id] = `Recordatorio programado (${res.fechaHora})`;
        count++;
      }
      setScheduledReminders(nextScheduled);
      setSyncStatus(`${count} recordatorios sincronizados desde citas reales de MS3`);
    } catch (err: any) {
      setSyncStatus(`Error al sincronizar recordatorios: ${err.message || 'Error'}`);
    } finally {
      setSyncingReminders(false);
    }
  };

  const loadCitas = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCitas();
      setCitas(res.citas);
      setMlDisponible(res.mlDisponible);
    } catch (err: any) {
      setError(err.message || 'Error al obtener citas desde MS3');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCitas();
  }, []);

  const getRiskBadgeColor = (risk?: string | null) => {
    switch (risk) {
      case 'ALTO':
        return '#DC2626';
      case 'MEDIO':
        return '#F59E0B';
      case 'BAJO':
        return '#10B981';
      default:
        return '#6B7280';
    }
  };

  return (
    <ScrollView style={styles.container} testID="citas-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Agenda de Citas Odontológicas</Text>
        <Text style={styles.subtitle}>
          MS3 REST (`/api/agendamiento/citas`) • ML No-Show: {mlDisponible ? 'Activo' : 'Offline'}
        </Text>
        <TouchableOpacity
          style={styles.syncBtn}
          onPress={handleSyncAllReminders}
          disabled={syncingReminders || citas.length === 0}
          testID="sync-all-reminders-btn"
        >
          <Text style={styles.syncBtnText}>
            {syncingReminders ? 'Sincronizando recordatorios...' : '🔔 Sincronizar recordatorios de citas'}
          </Text>
        </TouchableOpacity>
        {syncStatus ? (
          <View style={styles.syncStatusBox} testID="sync-reminders-status">
            <Text style={styles.syncStatusText}>✅ {syncStatus}</Text>
          </View>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.loadingBox} testID="citas-loading">
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={styles.loadingText}>Consultando citas de agenda...</Text>
        </View>
      ) : error ? (
        <View style={styles.errorCard} testID="citas-error-box">
          <Text style={styles.errorTitle}>Error al consultar citas</Text>
          <Text style={styles.errorBody}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadCitas} testID="citas-retry-btn">
            <Text style={styles.retryBtnText}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      ) : citas.length === 0 ? (
        <View style={styles.emptyCard} testID="citas-empty-box">
          <Text style={styles.emptyTitle}>Sin citas agendadas</Text>
          <Text style={styles.emptyBody}>
            No existen citas programadas en este momento en la base de datos de MS3.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {citas.map((cita) => {
            const riskColor = getRiskBadgeColor(cita.nivelRiesgo);
            return (
              <View key={cita.id} style={styles.card} testID={`cita-card-${cita.id}`}>
                <View style={styles.cardHeader}>
                  <Text style={styles.motivo}>{cita.motivo || 'Consulta odontológica'}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: '#E0E7FF' }]}>
                    <Text style={styles.statusText}>{cita.estado}</Text>
                  </View>
                </View>

                <Text style={styles.metaText}>Fecha y Hora: {cita.fechaHora}</Text>
                <Text style={styles.metaText}>Paciente ID: {cita.pacienteId}</Text>
                <Text style={styles.metaText}>Odontólogo ID: {cita.odontologoId}</Text>

                {/* ML No-Show Risk & Imputed Features per S6 */}
                <View style={styles.mlBox} testID={`cita-ml-${cita.id}`}>
                  <View style={styles.riskRow}>
                    <Text style={styles.mlLabel}>Riesgo Inasistencia (ML):</Text>
                    <View style={[styles.riskBadge, { backgroundColor: riskColor }]}>
                      <Text style={styles.riskBadgeText}>{cita.nivelRiesgo || 'N/A'}</Text>
                    </View>
                    {cita.probabilidadNoShow != null ? (
                      <Text style={styles.probText}>
                        ({(cita.probabilidadNoShow * 100).toFixed(1)}%)
                      </Text>
                    ) : null}
                  </View>

                  {cita.accionRecomendada ? (
                    <Text style={styles.recommendationText}>
                      Acción: {cita.accionRecomendada}
                    </Text>
                  ) : null}

                  {cita.featuresImputadas && cita.featuresImputadas.length > 0 ? (
                    <Text style={styles.imputedText}>
                      Features imputadas: {cita.featuresImputadas.join(', ')}
                    </Text>
                  ) : null}
                </View>

                {/* Local Notification Reminder derived from real MS3 appointment (S5, S6) */}
                <View style={styles.reminderActionsRow}>
                  <TouchableOpacity
                    style={styles.reminderBtn}
                    onPress={() => handleScheduleReminder(cita)}
                    testID={`cita-reminder-btn-${cita.id}`}
                  >
                    <Text style={styles.reminderBtnText}>🔔 Recordatorio Local</Text>
                  </TouchableOpacity>
                  {scheduledReminders[cita.id] ? (
                    <View style={styles.reminderStatusBadge} testID={`cita-reminder-status-${cita.id}`}>
                      <Text style={styles.reminderStatusText}>✅ {scheduledReminders[cita.id]}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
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
  loadingBox: {
    padding: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    color: '#4B5563',
  },
  errorCard: {
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
    padding: 16,
    marginBottom: 20,
  },
  errorTitle: {
    fontWeight: 'bold',
    color: '#991B1B',
    marginBottom: 4,
  },
  errorBody: {
    color: '#B91C1C',
    fontSize: 13,
    marginBottom: 10,
  },
  retryBtn: {
    backgroundColor: '#DC2626',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  retryBtnText: {
    color: '#FFF',
    fontWeight: '600',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#374151',
    marginBottom: 4,
  },
  emptyBody: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
  },
  list: {
    gap: 12,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  motivo: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1F2937',
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#3730A3',
  },
  metaText: {
    fontSize: 12,
    color: '#4B5563',
    marginBottom: 2,
  },
  mlBox: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  riskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mlLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  riskBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  riskBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  probText: {
    fontSize: 11,
    color: '#6B7280',
  },
  recommendationText: {
    fontSize: 11,
    color: '#1F2937',
    marginTop: 4,
  },
  imputedText: {
    fontSize: 10,
    color: '#9CA3AF',
    fontStyle: 'italic',
    marginTop: 2,
  },
  syncBtn: {
    marginTop: 10,
    backgroundColor: '#2563EB',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  syncBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
  syncStatusBox: {
    marginTop: 8,
    backgroundColor: '#D1FAE5',
    borderColor: '#6EE7B7',
    borderWidth: 1,
    borderRadius: 6,
    padding: 8,
  },
  syncStatusText: {
    color: '#065F46',
    fontSize: 12,
    fontWeight: '500',
  },
  reminderActionsRow: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  reminderBtn: {
    backgroundColor: '#EEF2FF',
    borderColor: '#C7D2FE',
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  reminderBtnText: {
    color: '#3730A3',
    fontWeight: '600',
    fontSize: 12,
  },
  reminderStatusBadge: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  reminderStatusText: {
    color: '#047857',
    fontSize: 11,
    fontWeight: '500',
  },
});
