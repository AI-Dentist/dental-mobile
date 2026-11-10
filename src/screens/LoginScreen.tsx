import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { authManager } from '../auth/AuthManager';

interface LoginScreenProps {
  onSuccess?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onSuccess }) => {
  const [tokenInput, setTokenInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleManualTokenSubmit = async () => {
    if (!tokenInput.trim()) {
      setError('Introduce un token JWT válido');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await authManager.setSession({
        accessToken: tokenInput.trim(),
      });
      if (onSuccess) onSuccess();
    } catch (err: any) {
      setError(err.message || 'Error al procesar el token');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container} testID="login-screen">
      <View style={styles.card}>
        <Text style={styles.title}>Dental Mobile</Text>
        <Text style={styles.subtitle}>Clínica Dental Inteligente</Text>

        <View style={styles.noticeBox}>
          <Text style={styles.noticeTitle}>Autenticación OIDC Keycloak (S3)</Text>
          <Text style={styles.noticeBody}>
            Keycloak se encuentra pendiente de despliegue en GCP. En producción la app
            utiliza el flujo Authorization Code + PKCE con almacenamiento en SecureStore.
          </Text>
        </View>

        <TextInput
          style={styles.input}
          placeholder="Pega un JWT con roles (ADMIN / PACIENTE)"
          placeholderTextColor="#888"
          value={tokenInput}
          onChangeText={setTokenInput}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          testID="jwt-input"
        />

        {error ? <Text style={styles.errorText} testID="login-error">{error}</Text> : null}

        <TouchableOpacity
          style={styles.button}
          onPress={handleManualTokenSubmit}
          disabled={loading}
          testID="login-submit-btn"
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Iniciar Sesión</Text>
          )}
        </TouchableOpacity>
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1E3A8A',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 20,
  },
  noticeBox: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  noticeTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#1E40AF',
    marginBottom: 4,
  },
  noticeBody: {
    fontSize: 12,
    color: '#1E3A8A',
    lineHeight: 16,
  },
  input: {
    minHeight: 80,
    borderColor: '#D1D5DB',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    textAlignVertical: 'top',
    fontSize: 13,
    marginBottom: 16,
    backgroundColor: '#F9FAFB',
  },
  button: {
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 13,
    marginBottom: 12,
  },
});
