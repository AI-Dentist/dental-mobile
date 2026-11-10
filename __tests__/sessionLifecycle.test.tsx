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

    it('preserves a newer OIDC login when initialization refresh becomes stale', async () => {
      await tokenStorage.saveTokens({
        accessToken: makeMockJwt(['ADMIN'], Math.floor(Date.now() / 1000) - 600),
        refreshToken: 'expired_session_refresh',
      });
      let resolveRefresh!: (value: unknown) => void;
      (AuthSession.refreshAsync as jest.Mock).mockImplementationOnce(
        () => new Promise((resolve) => { resolveRefresh = resolve; })
      );
      const initialization = authManager.initialize();
      await waitFor(() => expect(AuthSession.refreshAsync).toHaveBeenCalledTimes(1));

      const newTokens = {
        accessToken: makeMockJwt(['PACIENTE']),
        refreshToken: 'new_patient_refresh',
        idToken: 'new_patient_id',
      };
      (AuthSession.exchangeCodeAsync as jest.Mock).mockResolvedValueOnce({
        ...newTokens, tokenType: 'Bearer',
      });
      await handleCodeExchange('new_code', 'pkce_verifier', mockDiscovery);
      const newState = authManager.getState();
      expect(newState.isAuthenticated).toBe(true);
      expect(newState.activeView).toBe('PACIENTE');
      expect(await tokenStorage.getStoredTokens()).toEqual(newTokens);

      resolveRefresh({
        accessToken: makeMockJwt(['ADMIN']),
        refreshToken: 'stale_refresh',
        tokenType: 'Bearer',
      });
      expect(await initialization).toEqual(newState);
      expect(authManager.getState()).toEqual(newState);
      expect(await tokenStorage.getStoredTokens()).toEqual(newTokens);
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

  describe('5. Session identity invalidation barrier on logout / race conditions (S3, S8)', () => {
    const originalFetch = global.fetch;

    afterEach(() => {
      global.fetch = originalFetch;
    });

    it('controlled deferred refresh during 401: performOidcLogout prevents late refresh resurrection and stale retry', async () => {
      const oldToken = makeMockJwt(['ADMIN']);
      await authManager.setSession({
        accessToken: oldToken,
        refreshToken: 'old_refresh_token_123',
        idToken: 'old_id_token_123',
      });

      let resolveRefresh!: (value: any) => void;
      const deferredRefreshPromise = new Promise((resolve) => {
        resolveRefresh = resolve;
      });
      (AuthSession.refreshAsync as jest.Mock).mockImplementation(() => deferredRefreshPromise);

      let fetchCalls = 0;
      global.fetch = jest.fn().mockImplementation(() => {
        fetchCalls++;
        if (fetchCalls === 1) {
          return Promise.resolve({
            ok: false,
            status: 401,
            statusText: 'Unauthorized',
            headers: { get: () => 'application/json' },
            json: async () => ({ error: 'Token expired' }),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ success: true, retried: true }),
        });
      });

      let caughtError: any = null;
      const requestPromise = apiFetch('https://example.com/api/test').catch((err) => {
        caughtError = err;
      });

      // Allow apiFetch to run until refreshAsync is invoked
      await waitFor(() => {
        expect(AuthSession.refreshAsync).toHaveBeenCalled();
      });

      // User performs OIDC logout while refresh is pending
      await performOidcLogout(mockDiscovery);
      expect(authManager.getState().isAuthenticated).toBe(false);
      expect(await tokenStorage.getStoredTokens()).toBeNull();

      // Late refresh resolves
      const refreshedToken = makeMockJwt(['ADMIN']);
      resolveRefresh({
        accessToken: refreshedToken,
        refreshToken: 'new_resurrected_refresh',
        idToken: 'new_resurrected_id',
        tokenType: 'Bearer',
      });

      await requestPromise;

      // Invalidation barrier must hold:
      // 1. Remains logged out
      expect(authManager.getState().isAuthenticated).toBe(false);
      expect(authManager.getState().accessToken).toBeNull();
      // 2. Stored tokens remain null (no resurrection or idToken persistence)
      expect(await tokenStorage.getStoredTokens()).toBeNull();
      // 3. Stale request was not retried
      expect(fetchCalls).toBe(1);
      expect(caughtError).toBeTruthy();
    });

    it('stale refresh from previous session does not overwrite newly logged-in different session', async () => {
      const userAToken = makeMockJwt(['ADMIN']);
      await authManager.setSession({
        accessToken: userAToken,
        refreshToken: 'user_a_refresh',
        idToken: 'user_a_id',
      });

      let resolveRefreshUserA!: (value: any) => void;
      const deferredRefreshPromise = new Promise((resolve) => {
        resolveRefreshUserA = resolve;
      });
      (AuthSession.refreshAsync as jest.Mock).mockImplementation(() => deferredRefreshPromise);

      // Trigger refresh for User A in background
      const refreshPromise = authManager.refreshToken();

      await waitFor(() => {
        expect(AuthSession.refreshAsync).toHaveBeenCalled();
      });

      // While refresh is pending, User B logs in
      const userBPayload = btoa(
        JSON.stringify({
          sub: 'user-b-id',
          preferred_username: 'user_b_doctor',
          exp: Math.floor(Date.now() / 1000) + 3600,
          realm_access: { roles: ['ADMIN'] },
        })
      );
      const userBToken = `header.${userBPayload}.sig`;

      await authManager.setSession({
        accessToken: userBToken,
        refreshToken: 'user_b_refresh',
        idToken: 'user_b_id_token',
      });

      expect(authManager.getState().username).toBe('user_b_doctor');

      // Now User A's refresh resolves
      resolveRefreshUserA({
        accessToken: userAToken,
        refreshToken: 'stale_user_a_refresh',
        idToken: 'stale_user_a_id',
        tokenType: 'Bearer',
      });

      const refreshResult = await refreshPromise;
      expect(refreshResult).toBe(false);

      // User B session must remain intact and not overwritten
      expect(authManager.getState().username).toBe('user_b_doctor');
      expect(authManager.getState().accessToken).toBe(userBToken);
      const stored = await tokenStorage.getStoredTokens();
      expect(stored?.refreshToken).toBe('user_b_refresh');
      expect(stored?.idToken).toBe('user_b_id_token');
    });

    it('ordinary successful refresh without concurrent logout or session change proceeds normally', async () => {
      const initialToken = makeMockJwt(['ADMIN']);
      await authManager.setSession({
        accessToken: initialToken,
        refreshToken: 'initial_refresh_token',
        idToken: 'initial_id_token',
      });

      const refreshedToken = makeMockJwt(['ADMIN', 'PACIENTE']);
      (AuthSession.refreshAsync as jest.Mock).mockResolvedValue({
        accessToken: refreshedToken,
        refreshToken: 'updated_refresh_token',
        idToken: 'updated_id_token',
        tokenType: 'Bearer',
      });

      let fetchCalls = 0;
      global.fetch = jest.fn().mockImplementation((_url, init) => {
        fetchCalls++;
        if (fetchCalls === 1) {
          return Promise.resolve({
            ok: false,
            status: 401,
            statusText: 'Unauthorized',
            headers: { get: () => 'application/json' },
            json: async () => ({ error: 'Token expired' }),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ success: true, authHeader: init.headers['Authorization'] }),
        });
      });

      const res = await apiFetch('https://example.com/api/normal-refresh');
      expect(res.success).toBe(true);
      expect(res.authHeader).toBe(`Bearer ${refreshedToken}`);
      expect(fetchCalls).toBe(2);
      expect(authManager.getState().accessToken).toBe(refreshedToken);
      const stored = await tokenStorage.getStoredTokens();
      expect(stored?.refreshToken).toBe('updated_refresh_token');
      expect(stored?.idToken).toBe('updated_id_token');
    });
  });
});
