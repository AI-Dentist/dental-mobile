import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { PatientCitasTab } from './PatientCitasTab';
import { PatientCuotasTab } from './PatientCuotasTab';
import { PatientPerfilTab } from './PatientPerfilTab';
import { liveSync } from './liveSync';

type Tab = 'citas' | 'cuotas' | 'perfil';

export const PatientHome: React.FC = () => {
  const [tab, setTab] = useState<Tab>('citas');

  useEffect(() => {
    liveSync.start();
    return () => liveSync.stop();
  }, []);

  const item = (id: Tab, label: string) => (
    <TouchableOpacity
      style={[styles.item, tab === id && styles.active]}
      onPress={() => setTab(id)}
      testID={`patient-tab-${id}`}
    >
      <Text style={[styles.text, tab === id && styles.textActive]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1 }} testID="patient-home">
      <View style={{ flex: 1 }}>
        {tab === 'citas' && <PatientCitasTab />}
        {tab === 'cuotas' && <PatientCuotasTab />}
        {tab === 'perfil' && <PatientPerfilTab />}
      </View>
      <View style={styles.bar}>
        {item('citas', '📅 Citas')}
        {item('cuotas', '💳 Cuotas / QR')}
        {item('perfil', '👤 Perfil y avisos')}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#E5E7EB', backgroundColor: '#fff' },
  item: { flex: 1, paddingVertical: 14, alignItems: 'center' },
  active: { borderTopWidth: 2, borderTopColor: '#2563EB' },
  text: { fontSize: 12, color: '#6B7280' },
  textActive: { color: '#2563EB', fontWeight: '700' },
});
