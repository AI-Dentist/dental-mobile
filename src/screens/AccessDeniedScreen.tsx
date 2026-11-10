import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { performOidcLogout } from '../auth/pkceAuth';

interface AccessDeniedScreenProps {
  roles?: string[];
  username?: string | null;
}

export const AccessDeniedScreen: React.FC<AccessDeniedScreenProps> = ({ roles = [], username }) => {
  return (
    <View style={styles.safeArea} testID="access-denied-screen">
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.icon}>🚫</Text>
          <Text style={styles.title}>Acceso No Autorizado</Text>
          <Text style={styles.subtitle}>
            {username ? `Usuario: ${username}` : 'Sesión iniciada'}
          </Text>

          <View style={styles.rolesBox} testID="assigned-roles-box">
            <Text style={styles.rolesTitle}>Roles detectados en el token:</Text>
            <Text style={styles.rolesList} testID="assigned-roles-text">
              {roles.length > 0 ? roles.join(', ') : 'Ningún rol asignado'}
            </Text>
          </View>

          <Text style={styles.description}>
            La aplicación móvil Dental Mobile en Fase 1 está reservada exclusivamente para los roles
            de Administrador (ADMIN) y Paciente (PACIENTE). Su rol actual no dispone de vistas móviles autorizadas.
          </Text>

          <TouchableOpacity
            style={styles.logoutBtn}
            onPress={() => performOidcLogout()}
            testID="deny-logout-btn"
          >
            <Text style={styles.logoutBtnText}>Cerrar Sesión</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 4,
  },
  icon: {
    fontSize: 48,
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#991B1B',
    marginBottom: 4,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 16,
  },
  rolesBox: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    width: '100%',
    marginBottom: 16,
    alignItems: 'center',
  },
  rolesTitle: {
    fontSize: 11,
    color: '#7F1D1D',
    fontWeight: '600',
    marginBottom: 2,
  },
  rolesList: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#991B1B',
  },
  description: {
    fontSize: 13,
    color: '#4B5563',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 24,
  },
  logoutBtn: {
    backgroundColor: '#DC2626',
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
  },
  logoutBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});
