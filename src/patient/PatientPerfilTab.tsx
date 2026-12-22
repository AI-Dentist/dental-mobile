import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, ActivityIndicator } from 'react-native';
import { fetchMiPerfil, PerfilPaciente } from './patientApi';
import { saveCacheEntry, loadCacheEntry } from './offlineCache';
import { liveSync, LiveEvent } from './liveSync';
import { patientStyles as s } from './PatientCitasTab';

export const PatientPerfilTab: React.FC = () => {
  const [perfil, setPerfil] = useState<PerfilPaciente | null>(null);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [offlineUpdatedAt, setOfflineUpdatedAt] = useState<string | null>(null);

  useEffect(() => {
    fetchMiPerfil()
      .then(async (p) => {
        setPerfil(p);
        await saveCacheEntry<PerfilPaciente>('perfil', p);
      })
      .catch(async (e) => {
        const cached = await loadCacheEntry<PerfilPaciente>('perfil');
        if (cached) {
          setPerfil(cached.data);
          setOfflineUpdatedAt(cached.updatedAt);
        } else {
          setError(e.message);
        }
      });
    return liveSync.subscribe(setEvents);
  }, []);

  return (
    <ScrollView style={s.container} testID="patient-perfil-tab">
      {offlineUpdatedAt ? (
        <View style={{ backgroundColor: '#FEF3C7', padding: 10, borderRadius: 8, marginBottom: 10 }} testID="offline-banner">
          <Text style={{ color: '#92400E', fontSize: 12, fontWeight: '600' }}>
            Modo Offline — Caché local · Última sync: {new Date(offlineUpdatedAt).toLocaleTimeString()}
          </Text>
        </View>
      ) : null}

      <Text style={s.h}>Mi perfil</Text>
      {error ? <Text style={s.error}>{error}</Text> : null}
      {perfil ? (
        <View style={s.card}>
          <Text style={s.title}>{perfil.nombres} {perfil.apellidos}</Text>
          <Text style={s.muted}>CI/NIT: {perfil.ciNit}</Text>
        </View>
      ) : !error ? (
        <ActivityIndicator />
      ) : null}

      <Text style={s.h}>Avisos en tiempo real</Text>
      {events.length === 0 ? (
        <Text style={s.muted}>Recibirás aquí los cambios en tus citas y pagos al instante.</Text>
      ) : null}
      {events.map((e) => (
        <View key={e.id} style={s.card} testID="live-event">
          <Text style={s.title}>{e.title}</Text>
          <Text style={s.muted}>{e.body}</Text>
          <Text style={s.muted}>{new Date(e.at).toLocaleTimeString()}</Text>
        </View>
      ))}
    </ScrollView>
  );
};
