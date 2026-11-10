import {
  handleCodeExchange,
  refreshAccessToken,
  performOidcLogout,
  getKeycloakDiscovery,
  REDIRECT_URI,
} from '../src/auth/pkceAuth';
import { authManager } from '../src/auth/AuthManager';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import * as SecureStore from 'expo-secure-store';

jest.mock('expo-auth-session', () => {
  const actual = jest.requireActual('expo-auth-session');
  return {
    ...actual,
    exchangeCodeAsync: jest.fn(),
    refreshAsync: jest.fn(),
  };
});

jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
  openAuthSessionAsync: jest.fn().mockResolvedValue({ type: 'success' }),
}));

describe('S3 PKCE Auth Flow (expo-auth-session boundary)', () => {
  const mockDiscovery = getKeycloakDiscovery('http://localhost:8080/realms/dental-erp');

  function makeMockJwt(roles: string[]): string {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = btoa(
      JSON.stringify({
        sub: 'pkce-user-1',
        preferred_username: 'doctor_pkce',
        realm_access: { roles },
      })
    );
    return `${header}.${payload}.sig`;
  }

  beforeEach(async () => {
    await authManager.logout();
    jest.clearAllMocks();
  });

  it('exchanges authorization code and code_verifier for tokens via exchangeCodeAsync', async () => {
    const mockAccessToken = makeMockJwt(['ADMIN']);
    const mockRefreshToken = 'mock_refresh_token_123';
    const mockIdToken = 'mock_id_token_123';

    (AuthSession.exchangeCodeAsync as jest.Mock).mockResolvedValue({
      accessToken: mockAccessToken,
      refreshToken: mockRefreshToken,
      idToken: mockIdToken,
      tokenType: 'Bearer',
      expiresIn: 300,
    });

    const tokenResponse = await handleCodeExchange(
      'auth-code-xyz',
      'code-verifier-abc',
      mockDiscovery
    );

    expect(tokenResponse.accessToken).toBe(mockAccessToken);
    expect(AuthSession.exchangeCodeAsync).toHaveBeenCalledWith(
      {
        clientId: 'dental-mobile',
        code: 'auth-code-xyz',
        redirectUri: REDIRECT_URI,
        extraParams: {
          code_verifier: 'code-verifier-abc',
        },
      },
      mockDiscovery
    );

    const state = authManager.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.roles).toContain('ADMIN');
    expect(state.activeView).toBe('ADMIN');
  });

  it('refreshes token using stored refresh token', async () => {
    const initialAccessToken = makeMockJwt(['ADMIN']);
    await authManager.setSession({
      accessToken: initialAccessToken,
      refreshToken: 'old_refresh_token',
    });

    const newAccessToken = makeMockJwt(['ADMIN', 'PACIENTE']);
    (AuthSession.refreshAsync as jest.Mock).mockResolvedValue({
      accessToken: newAccessToken,
      refreshToken: 'new_refresh_token',
      tokenType: 'Bearer',
    });

    const refreshed = await refreshAccessToken(mockDiscovery);
    expect(refreshed?.accessToken).toBe(newAccessToken);

    const state = authManager.getState();
    expect(state.accessToken).toBe(newAccessToken);
    expect(state.roles).toEqual(['ADMIN', 'PACIENTE']);
    expect(state.canSwitchView).toBe(true);
  });

  it('logs out and clears session when refresh token fails', async () => {
    await authManager.setSession({
      accessToken: 'sample_token',
      refreshToken: 'invalid_refresh',
    });

    (AuthSession.refreshAsync as jest.Mock).mockRejectedValue(new Error('Invalid grant'));

    const res = await refreshAccessToken(mockDiscovery);
    expect(res).toBeNull();
    expect(authManager.getState().isAuthenticated).toBe(false);
  });

  it('performOidcLogout logs out from AuthManager and calls WebBrowser endSession', async () => {
    await authManager.setSession({
      accessToken: makeMockJwt(['ADMIN']),
      idToken: 'mock_id_token_for_logout',
    });

    await performOidcLogout(mockDiscovery);

    expect(authManager.getState().isAuthenticated).toBe(false);
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalled();
  });
});
