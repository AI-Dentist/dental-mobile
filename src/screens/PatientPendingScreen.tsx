import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export const PatientPendingScreen: React.FC = () => {
  return (
    <View style={styles.container} testID="patient-pending-screen">
      <View style={styles.card}>
        <Text style={styles.badge}>Fase 1 • Vista Paciente</Text>
        <Text style={styles.title}>Portal del Paciente</Text>
        <Text style={styles.pendingText}>[Pendiente de Backend]</Text>
        <Text style={styles.description}>
          El rol PACIENTE y los endpoints de consulta para el historial médico del
          paciente no existen aún en los microservicios del backend (S4 / Log L2).
        </Text>
        <Text style={styles.policyNotice}>
          Política S0: Nunca se inventan endpoints ni se envían datos simulados en producción.
          Esta vista se activará plenamente en la Fase 2 una vez que el backend incorpore el rol
          y los endpoints de consulta del paciente.
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 4,
    elevation: 3,
  },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#D97706',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 6,
  },
  pendingText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#DC2626',
    marginBottom: 12,
  },
  description: {
    fontSize: 13,
    color: '#4B5563',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 12,
  },
  policyNotice: {
    fontSize: 11,
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: 15,
  },
});
