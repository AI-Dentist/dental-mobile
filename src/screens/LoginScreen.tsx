import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useAutoDiscovery, useAuthRequest } from 'expo-auth-session';
import { config } from '../config/env';
import {
  REDIRECT_URI,
  getKeycloakDiscovery,
  handleCodeExchange,
} from '../auth/pkceAuth';

interface LoginScreenProps {
  onSuccess?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onSuccess }) => {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Auto discovery from Keycloak issuer (S3)
  const autoDiscovery = useAutoDiscovery(config.keycloakIssuer);
  const activeDiscovery = autoDiscovery || getKeycloakDiscovery(config.keycloakIssuer);

  // Authorization Code Request with PKCE
  const [request, response, promptAsync] = useAuthRequest(
    {
      clientId: config.keycloakClientId,
      scopes: ['openid', 'profile', 'email'],
      redirectUri: REDIRECT_URI,
      usePKCE: true,
    },
    activeDiscovery
  );

  useEffect(() => {
    async function processAuthResponse() {
      if (!response) return;

      if (response.type === 'success') {
        const { code } = response.params;
        const codeVerifier = request?.codeVerifier;

        if (!code) {
          setErrorMessage('No se recibió código de autorización desde Keycloak');
          return;
        }

        if (!codeVerifier) {
          setErrorMessage('Falta el verificador PKCE (code_verifier) de la solicitud');
          return;
        }

        setLoading(true);
        setErrorMessage(null);
        try {
          await handleCodeExchange(code, codeVerifier, activeDiscovery);
          if (onSuccess) onSuccess();
        } catch (err: any) {
          setErrorMessage(
            err.message || 'Error al intercambiar el código de autorización por tokens'
          );
        } finally {
          setLoading(false);
        }
      } else if (response.type === 'error') {
        setErrorMessage(
          response.error?.message ||
            'Error durante la autenticación con el proveedor Keycloak'
        );
      } else if (response.type === 'cancel' || response.type === 'dismiss') {
        setErrorMessage('Inicio de sesión cancelado');
      }
    }

    processAuthResponse();
  }, [response]);

  const handleLoginPress = async () => {
    setErrorMessage(null);
    setLoading(true);
    try {
      if (!request) {
        throw new Error(
          'La solicitud OIDC PKCE aún se está preparando o el servidor Keycloak no está disponible'
        );
      }
      await promptAsync();
    } catch (err: any) {
      setErrorMessage(
        err.message ||
          'Keycloak se encuentra pendiente de despliegue en GCP o inaccesible'
      );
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
          <Text style={styles.noticeTitle}>Autenticación OIDC Keycloak + PKCE (S3)</Text>
          <Text style={styles.noticeBody}>
            Inicio de sesión seguro mediante Authorization Code con PKCE (S256).
            Los tokens se almacenan de manera segura en SecureStore y los roles
            del token determinan las vistas autorizadas (ADMIN / PACIENTE).
          </Text>
        </View>

        <View style={styles.configDetailsBox}>
          <Text style={styles.configLabel}>Issuer:</Text>
          <Text style={styles.configValue}>{config.keycloakIssuer}</Text>
          <Text style={styles.configLabel}>Client ID:</Text>
          <Text style={styles.configValue}>{config.keycloakClientId}</Text>
          <Text style={styles.configLabel}>Redirect URI:</Text>
          <Text style={styles.configValue}>{REDIRECT_URI}</Text>
        </View>

        {errorMessage ? (
          <View style={styles.errorContainer} testID="login-error-container">
            <Text style={styles.errorTitle}>Estado de conexión:</Text>
            <Text style={styles.errorText} testID="login-error">
              {errorMessage}
            </Text>
            <Text style={styles.errorAdvice}>
              Nota: Keycloak está pendiente de despliegue en GCP. En local verifique
              que el realm 'dental-erp' y el cliente público 'dental-mobile' estén activos.
            </Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.button, (!request || loading) && styles.buttonDisabled]}
          onPress={handleLoginPress}
          disabled={!request || loading}
          testID="login-submit-btn"
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Iniciar Sesión con Keycloak</Text>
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
    maxWidth: 420,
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
    marginBottom: 16,
  },
  noticeBox: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 14,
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
  configDetailsBox: {
    backgroundColor: '#F9FAFB',
    borderColor: '#E5E7EB',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 16,
  },
  configLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
  },
  configValue: {
    fontSize: 11,
    color: '#1F2937',
    marginBottom: 6,
    fontFamily: 'monospace',
  },
  button: {
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  errorContainer: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 14,
  },
  errorTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#991B1B',
    marginBottom: 2,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 6,
  },
  errorAdvice: {
    color: '#7F1D1D',
    fontSize: 11,
    fontStyle: 'italic',
    lineHeight: 14,
  },
});
