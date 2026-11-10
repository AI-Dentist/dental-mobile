import { authManager } from '../src/auth/AuthManager';
import { apiFetch, ms1GraphqlClient, ApiError } from '../src/api/client';

describe('S1, S2, S3 API Client & Auth Guard', () => {
  const originalFetch = global.fetch;

  beforeEach(async () => {
    await authManager.logout();
    jest.clearAllMocks();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('attaches Bearer token when authenticated', async () => {
    // Generate valid dummy JWT for ADMIN
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = btoa(
      JSON.stringify({
        sub: 'admin-1',
        preferred_username: 'admin',
        realm_access: { roles: ['ADMIN'] },
      })
    );
    const mockJwt = `${header}.${payload}.sig`;
    await authManager.setSession({ accessToken: mockJwt });

    let capturedHeaders: any = null;
    global.fetch = jest.fn().mockImplementation((_url, init) => {
      capturedHeaders = init.headers;
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: {
          get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
        },
        json: async () => ({ success: true }),
      });
    });

    const res = await apiFetch('https://20-83-242-208.sslip.io/test');
    expect(res).toEqual({ success: true });
    expect(capturedHeaders['Authorization']).toBe(`Bearer ${mockJwt}`);
  });

  it('triggers 401 logout when API returns 401 Unauthorized', async () => {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = btoa(
      JSON.stringify({
        sub: 'admin-1',
        realm_access: { roles: ['ADMIN'] },
      })
    );
    const mockJwt = `${header}.${payload}.sig`;
    await authManager.setSession({ accessToken: mockJwt });
    expect(authManager.getState().isAuthenticated).toBe(true);

    const onUnauthorizedMock = jest.fn();
    authManager.setOnUnauthorized(onUnauthorizedMock);

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      headers: { get: () => 'application/json' },
      json: async () => ({ error: 'Token expired' }),
    });

    await expect(apiFetch('https://20-83-242-208.sslip.io/test')).rejects.toThrow(ApiError);
    expect(authManager.getState().isAuthenticated).toBe(false);
    expect(onUnauthorizedMock).toHaveBeenCalled();
  });

  it('handles MS1 GraphQL errors and returns typed data', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        data: {
          obtenerKpisFinancieros: {
            fechaInicio: '2026-11-01',
            fechaFin: '2026-11-30',
          },
        },
      }),
    });

    const res = await ms1GraphqlClient('{ test }');
    expect(res).toEqual({
      obtenerKpisFinancieros: {
        fechaInicio: '2026-11-01',
        fechaFin: '2026-11-30',
      },
    });
  });

  it('throws ApiError with classification FORBIDDEN when MS1 returns GraphQL error', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({
        errors: [
          {
            message: 'Access Denied',
            extensions: { classification: 'FORBIDDEN' },
          },
        ],
      }),
    });

    await expect(ms1GraphqlClient('{ test }')).rejects.toThrow('Acceso denegado en MS1 GraphQL (FORBIDDEN)');
  });

  it('attempts token refresh on 401 and retries request with new token', async () => {
    const oldJwt = 'old_jwt_token';
    const newJwt = 'refreshed_jwt_token';
    await authManager.setSession({ accessToken: oldJwt });

    // Mock refresh handler to update session
    authManager.setRefreshHandler(async () => {
      await authManager.setSession({ accessToken: newJwt });
      return true;
    });

    let calls = 0;
    const capturedAuthHeaders: string[] = [];
    global.fetch = jest.fn().mockImplementation((_url, init) => {
      calls++;
      capturedAuthHeaders.push(init.headers['Authorization']);
      if (calls === 1) {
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

    const res = await apiFetch('https://20-83-242-208.sslip.io/test-refresh');
    expect(res).toEqual({ success: true, retried: true });
    expect(calls).toBe(2);
    expect(capturedAuthHeaders[0]).toBe(`Bearer ${oldJwt}`);
    expect(capturedAuthHeaders[1]).toBe(`Bearer ${newJwt}`);
    expect(authManager.getState().isAuthenticated).toBe(true);
  });
});
