import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert,
} from 'react-native';
import {
  fetchMisCitas, fetchHorarios, fetchMisPagos, agendarCita, cancelarCita, newIdempotencyKey,
  CitaPaciente, HorarioDisponible, PagoPaciente,
} from './patientApi';
import { saveCacheEntry, loadCacheEntry } from './offlineCache';
import { hapticFeedback, scheduleAppointmentReminder } from '../native/resources';

interface CitasCachePayload {
  citas: CitaPaciente[];
  horarios: HorarioDisponible[];
  pagos: PagoPaciente[];
}

export const PatientCitasTab: React.FC = () => {
  const [citas, setCitas] = useState<CitaPaciente[]>([]);
  const [horarios, setHorarios] = useState<HorarioDisponible[]>([]);
  const [pagos, setPagos] = useState<PagoPaciente[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineUpdatedAt, setOfflineUpdatedAt] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    setOfflineUpdatedAt(null);
    try {
      const [c, h, pg] = await Promise.all([
        fetchMisCitas(),
        fetchHorarios(),
        fetchMisPagos().catch(() => [] as PagoPaciente[]),
      ]);
      setCitas(c);
      setHorarios(h);
      setPagos(pg);
      await saveCacheEntry<CitasCachePayload>('citas_historial', { citas: c, horarios: h, pagos: pg });
    } catch (e: any) {
      const cached = await loadCacheEntry<CitasCachePayload>('citas_historial');
      if (cached) {
        setCitas(cached.data.citas);
        setHorarios(cached.data.horarios);
        setPagos(cached.data.pagos || []);
        setOfflineUpdatedAt(cached.updatedAt);
      } else {
        setError(e.message || 'No se pudieron cargar tus citas');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const reservar = async (h: HorarioDisponible) => {
    if (offlineUpdatedAt) return;
    setBusy(true);
    try {
      // One Idempotency-Key per tap: a network retry of the same tap can never double-book.
      const cita = await agendarCita(h, newIdempotencyKey());
      hapticFeedback('success');
      await scheduleAppointmentReminder({ id: cita.id, fechaHora: cita.fechaHora, motivo: 'Consulta' }).catch(() => undefined);
      Alert.alert('Cita reservada', `${cita.fechaHora}`);
      await load();
    } catch (e: any) {
      Alert.alert('No se pudo reservar', e.responseBody?.error || e.message);
    } finally {
      setBusy(false);
    }
  };

  const cancelar = (c: CitaPaciente) => {
    if (offlineUpdatedAt) return;
    Alert.alert('Cancelar cita', `¿Cancelar la cita del ${c.fechaHora}?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Sí, cancelar',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await cancelarCita(c.id);
            hapticFeedback('success');
            await load();
          } catch (e: any) {
            Alert.alert('Error', e.message);
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} testID="patient-citas-loading" />;

  const proximasCitas = citas.filter((c) => c.estado !== 'COMPLETADA');
  const citasCompletadas = citas.filter((c) => c.estado === 'COMPLETADA');

  return (
    <ScrollView style={s.container} testID="patient-citas-tab">
      {offlineUpdatedAt ? (
        <View style={{ backgroundColor: '#FEF3C7', padding: 10, borderRadius: 8, marginBottom: 10 }} testID="offline-banner">
          <Text style={{ color: '#92400E', fontSize: 12, fontWeight: '600' }}>
            Modo Offline — Caché local · Última sync: {new Date(offlineUpdatedAt).toLocaleTimeString()}
          </Text>
        </View>
      ) : null}

      {error ? <Text style={s.error}>{error}</Text> : null}

      <Text style={s.h}>Próximas citas</Text>
      {proximasCitas.length === 0 ? <Text style={s.muted}>Aún no tienes citas próximas.</Text> : null}
      {proximasCitas.map((c) => (
        <View key={c.id} style={s.card} testID={`cita-${c.id}`}>
          <Text style={s.title}>{c.fechaHora}</Text>
          <Text style={s.muted}>Estado: {c.estado}</Text>
          {c.nivelRiesgo ? <Text style={s.muted}>Riesgo de inasistencia: {c.nivelRiesgo}</Text> : null}
          {c.estado === 'RESERVADA' || c.estado === 'REPROGRAMADA' ? (
            <TouchableOpacity
              style={[s.danger, offlineUpdatedAt ? { backgroundColor: '#9CA3AF' } : null]}
              disabled={busy || offlineUpdatedAt !== null}
              onPress={() => cancelar(c)}
              testID={`cancel-${c.id}`}
            >
              <Text style={s.btnText}>Cancelar</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ))}

      <Text style={s.h}>Horarios disponibles</Text>
      {horarios.length === 0 ? <Text style={s.muted}>No hay horarios publicados.</Text> : null}
      {horarios.map((h) => (
        <View key={h.id} style={s.card}>
          <Text style={s.title}>{h.fecha} · {h.horaInicio}–{h.horaFin}</Text>
          {h.especialidad ? <Text style={s.muted}>{h.especialidad}</Text> : null}
          <TouchableOpacity
            style={[s.primary, offlineUpdatedAt ? { backgroundColor: '#9CA3AF' } : null]}
            disabled={busy || offlineUpdatedAt !== null}
            onPress={() => reservar(h)}
            testID={`reservar-${h.id}`}
          >
            <Text style={s.btnText}>Reservar</Text>
          </TouchableOpacity>
        </View>
      ))}

      <View testID="treatment-history-section">
        <Text style={s.h}>Historial de tratamientos</Text>
        {citasCompletadas.length === 0 && pagos.length === 0 ? (
          <Text style={s.muted}>Aún no tienes tratamientos completados registrados.</Text>
        ) : null}
        {citasCompletadas.map((c) => (
          <View key={`hist-${c.id}`} style={s.card} testID={`treatment-cita-${c.id}`}>
            <Text style={s.title}>Atención odontológica · {c.fechaHora}</Text>
            <Text style={s.muted}>{c.motivo || 'Consulta / Procedimiento clínico'} · COMPLETADA</Text>
          </View>
        ))}
        {pagos.map((p) => (
          <View key={`tx-${p.id}`} style={s.card} testID={`treatment-pago-${p.id}`}>
            <Text style={s.title}>{p.concepto || 'Tratamiento odontológico'}</Text>
            <Text style={s.muted}>
              Recibo {p.numeroRecibo} · Bs {p.montoTotalBs}{p.fechaEmision ? ` · ${p.fechaEmision}` : ''}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
};

const s = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#F3F4F6' },
  h: { fontSize: 18, fontWeight: 'bold', color: '#111827', marginVertical: 8 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, elevation: 2 },
  title: { fontSize: 15, fontWeight: '600', color: '#1F2937' },
  muted: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  error: { color: '#DC2626', marginBottom: 8 },
  primary: { backgroundColor: '#2563EB', padding: 10, borderRadius: 8, alignItems: 'center', marginTop: 8 },
  danger: { backgroundColor: '#DC2626', padding: 10, borderRadius: 8, alignItems: 'center', marginTop: 8 },
  btnText: { color: '#fff', fontWeight: '600' },
});

export const patientStyles = s;
