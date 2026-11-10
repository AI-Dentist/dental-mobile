import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import App from '../App';
import { authManager } from '../src/auth/AuthManager';
import { handleCodeExchange, performOidcLogout, getKeycloakDiscovery } from '../src/auth/pkceAuth';
import * as tokenStorage from '../src/auth/tokenStorage';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import * as FileSystem from 'expo-file-system/legacy';
import { apiFetch } from '../src/api/client';
import { downloadAndShareReport } from '../src/native/resources';

(global as any).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('expo-auth-session', () => {
  const actual = jest.requireActual('expo-auth-session');
  return {
    ...actual,
    useAutoDiscovery: jest.fn().mockReturnValue(null),
    exchangeCodeAsync: jest.fn(),
    refreshAsync: jest.fn(),
  };
});

jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
  openAuthSessionAsync: jest.fn().mockResolvedValue({ type: 'success' }),
}));

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///mock/files/',
  downloadAsync: jest.fn(),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  shareAsync: jest.fn(),
}));

describe('T1b - Session Lifecycle, Expired Tokens, Role Deny Screen, and 401 Parity', () => {
  const mockDiscovery = getKeycloakDiscovery('https://auth.example.com/realms/dental-erp');

  function makeMockJwt(roles: string[], expEpochSeconds?: number): string {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = btoa(
      JSON.stringify({
        sub: 'user-t1b',
        preferred_username: 'cajero_user',
        exp: expEpochSeconds ?? Math.floor(Date.now() / 1000) + 3600,
        realm_access: { roles },
      })
    );
    return `${header}.${payload}.sig`;
  }

  beforeEach(async () => {
    await authManager.logout();
    jest.clearAllMocks();
  });

  describe('1. Expired saved token behavior', () => {
    it('does NOT restore expired access token unchecked when refresh fails or is absent', async () => {
      // Token expired 10 minutes ago
      const expiredToken = makeMockJwt(['ADMIN'], Math.floor(Date.now() / 1000) - 600);
      await tokenStorage.saveTokens({
        accessToken: expiredToken,
        refreshToken: 'invalid_or_expired_refresh',
      });

      // Mock refresh failure
      (AuthSession.refreshAsync as jest.Mock).mockRejectedValue(new Error('Invalid refresh token'));

      const state = await authManager.initialize();
      expect(state.isAuthenticated).toBe(false);
      expect(state.accessToken).toBeNull();

      // Ensure storage was cleaned up
      const stored = await tokenStorage.getStoredTokens();
      expect(stored).toBeNull();
    });

    it('refreshes expired token during initialize() when valid refresh token exists', async () => {
      const expiredToken = makeMockJwt(['ADMIN'], Math.floor(Date.now() / 1000) - 600);
      await tokenStorage.saveTokens({
        accessToken: expiredToken,
        refreshToken: 'valid_refresh_token_xyz',
      });

      const freshToken = makeMockJwt(['ADMIN'], Math.floor(Date.now() / 1000) + 3600);
      (AuthSession.refreshAsync as jest.Mock).mockResolvedValue({
        accessToken: freshToken,
        refreshToken: 'new_refresh_token_123',
        tokenType: 'Bearer',
      });

      const state = await authManager.initialize();
      expect(state.isAuthenticated).toBe(true);
      expect(state.accessToken).toBe(freshToken);
      expect(state.roles).toContain('ADMIN');
    });
  });

  describe('2. Unsupported-role deny screen (CAJERO denies admin tabs)', () => {
    it('renders AccessDeniedScreen and NO admin tabs when user has only CAJERO role', async () => {
      const cajeroToken = makeMockJwt(['CAJERO']);
      await authManager.setSession({ accessToken: cajeroToken });

      const { getByTestId, queryByTestId, getByText } = await render(<App />);

      // Must render AccessDeniedScreen
      expect(getByTestId('access-denied-screen')).toBeTruthy();
      expect(getByText('Acceso No Autorizado')).toBeTruthy();
      expect(getByText('CAJERO')).toBeTruthy();

      // Must NOT render Admin tabs
      expect(queryByTestId('admin-tab-bar')).toBeNull();
      expect(queryByTestId('tab-kpis')).toBeNull();
    });

    it('deny screen logout button terminates session', async () => {
      const cajeroToken = makeMockJwt(['CAJERO']);
      await authManager.setSession({ accessToken: cajeroToken });

      const { getByTestId, queryByTestId } = await render(<App />);

      expect(getByTestId('access-denied-screen')).toBeTruthy();

      // Click Cerrar Sesión
      fireEvent.press(getByTestId('deny-logout-btn'));

      await waitFor(() => {
        expect(authManager.getState().isAuthenticated).toBe(false);
        expect(queryByTestId('access-denied-screen')).toBeNull();
        expect(getByTestId('login-screen')).toBeTruthy();
      });
    });
  });

  describe('3. Export 401 parity with API 401', () => {
    it('downloadAndShareReport triggers unauthorized logout on HTTP 401', async () => {
      const adminToken = makeMockJwt(['ADMIN']);
      await authManager.setSession({ accessToken: adminToken });
      expect(authManager.getState().isAuthenticated).toBe(true);

      const onUnauthorized = jest.fn();
      authManager.setOnUnauthorized(onUnauthorized);

      (FileSystem.downloadAsync as jest.Mock).mockResolvedValue({
        status: 401,
        uri: '',
      });

      const result = await downloadAndShareReport(
        'https://example.com/api/v1/reports/export/123/pdf',
        'reporte.pdf',
        adminToken
      );

      expect(result.success).toBe(false);
      expect(authManager.getState().isAuthenticated).toBe(false);
      expect(onUnauthorized).toHaveBeenCalled();
    });
  });

  describe('4. Logout passes Keycloak discovery', () => {
    it('App logout passes discovery and invokes Keycloak end-session endpoint with id_token_hint', async () => {
      const adminToken = makeMockJwt(['ADMIN']);
      await authManager.setSession({
        accessToken: adminToken,
        idToken: 'mock_id_token_xyz',
      });

      const { getByTestId } = await render(<App />);

      const logoutBtn = getByTestId('logout-btn');
      fireEvent.press(logoutBtn);

      await waitFor(() => {
        expect(authManager.getState().isAuthenticated).toBe(false);
        expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalled();
      });

      const callArgs = (WebBrowser.openAuthSessionAsync as jest.Mock).mock.calls[0];
      const logoutUrl = callArgs[0];
      expect(logoutUrl).toContain('id_token_hint=mock_id_token_xyz');
      expect(logoutUrl).toContain('/protocol/openid-connect/logout');
    });
  });
});
