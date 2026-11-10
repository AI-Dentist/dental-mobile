import { authManager } from '../auth/AuthManager';
import { config } from '../config/env';

export class ApiError extends Error {
  public status: number;
  public responseBody?: any;

  constructor(message: string, status: number, responseBody?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.responseBody = responseBody;
  }
}

export interface RequestOptions extends RequestInit {
  authenticated?: boolean;
}

/**
 * Universal authenticated fetch wrapper.
 * Intercepts 401 Unauthorized responses -> triggers authManager.triggerUnauthorized()
 * and attaches Bearer token to headers when authenticated !== false.
 */
export async function apiFetch<T = any>(
  url: string,
  options: RequestOptions = {}
): Promise<T> {
  const { authenticated = true, headers = {}, ...rest } = options;

  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...(headers as Record<string, string>),
  };

  const initialEpoch = authManager.getSessionEpoch();

  if (authenticated) {
    const token = authManager.getState().accessToken;
    if (token) {
      requestHeaders['Authorization'] = `Bearer ${token}`;
    }
  }

  let response = await fetch(url, {
    ...rest,
    headers: requestHeaders,
  });

  if (response.status === 401 && authenticated) {
    const refreshed = await authManager.refreshToken();
    if (refreshed) {
      const currentEpoch = authManager.getSessionEpoch();
      const currentState = authManager.getState();
      if (
        currentEpoch === initialEpoch &&
        currentState.isAuthenticated &&
        currentState.accessToken
      ) {
        requestHeaders['Authorization'] = `Bearer ${currentState.accessToken}`;
        response = await fetch(url, {
          ...rest,
          headers: requestHeaders,
        });
      }
    }
  }

  if (response.status === 401) {
    const currentEpoch = authManager.getSessionEpoch();
    if (currentEpoch === initialEpoch && authManager.getState().isAuthenticated) {
      await authManager.triggerUnauthorized();
    }
    throw new ApiError('Sesión expirada o no autorizada (401)', 401);
  }

  if (!response.ok) {
    let errorBody: any = null;
    try {
      errorBody = await response.json();
    } catch {
      // not JSON
    }
    throw new ApiError(
      `Error HTTP ${response.status}: ${response.statusText}`,
      response.status,
      errorBody
    );
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return (await response.json()) as T;
  }

  return (await response.text()) as unknown as T;
}

/**
 * GraphQL client specifically for MS1 ERP (/api/erp/graphql).
 */
export async function ms1GraphqlClient<T = any>(
  query: string,
  variables: Record<string, any> = {}
): Promise<T> {
  const result = await apiFetch<{ data?: T; errors?: Array<{ message: string; extensions?: any }> }>(
    config.endpoints.ms1Graphql,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, variables }),
    }
  );

  if (result.errors && result.errors.length > 0) {
    const first = result.errors[0];
    const isForbidden =
      first.message.includes('FORBIDDEN') ||
      first.extensions?.classification === 'FORBIDDEN';
    if (isForbidden) {
      throw new ApiError('Acceso denegado en MS1 GraphQL (FORBIDDEN)', 403, result.errors);
    }
    throw new ApiError(`Error GraphQL: ${first.message}`, 400, result.errors);
  }

  if (!result.data) {
    throw new ApiError('Respuesta GraphQL vacía sin datos', 500);
  }

  return result.data;
}
