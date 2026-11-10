import {
  makeRedirectUri,
  useAutoDiscovery,
  useAuthRequest,
  exchangeCodeAsync,
  refreshAsync,
  DiscoveryDocument,
  TokenResponse,
} from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { config } from '../config/env';
import { authManager } from './AuthManager';
import { getStoredTokens, saveTokens } from './tokenStorage';

// Ensure browser session finishes properly
WebBrowser.maybeCompleteAuthSession();

// Safe redirect URI resolution (falls back to custom scheme if expo-constants manifest is absent in test runners)
export function getAppRedirectUri(): string {
  try {
    return makeRedirectUri({
      scheme: 'dentalmobile',
      path: 'auth',
    });
  } catch {
    return 'dentalmobile://auth';
  }
}

export const REDIRECT_URI = getAppRedirectUri();

/**
 * Builds the standard Keycloak Discovery endpoints fallback when discovery fails or offline.
 */
export function getKeycloakDiscovery(issuerUrl: string): DiscoveryDocument {
  const normalizedIssuer = issuerUrl.replace(/\/+$/, '');
  return {
    authorizationEndpoint: `${normalizedIssuer}/protocol/openid-connect/auth`,
    tokenEndpoint: `${normalizedIssuer}/protocol/openid-connect/token`,
    revocationEndpoint: `${normalizedIssuer}/protocol/openid-connect/revoke`,
    endSessionEndpoint: `${normalizedIssuer}/protocol/openid-connect/logout`,
    userInfoEndpoint: `${normalizedIssuer}/protocol/openid-connect/userinfo`,
  };
}

/**
 * Exchanges authorization code and PKCE code_verifier for access, refresh, and id tokens.
 */
export async function handleCodeExchange(
  code: string,
  codeVerifier: string,
  discovery: DiscoveryDocument
): Promise<TokenResponse> {
  const tokenResult = await exchangeCodeAsync(
    {
      clientId: config.keycloakClientId,
      code,
      redirectUri: REDIRECT_URI,
      extraParams: {
        code_verifier: codeVerifier,
      },
    },
    discovery
  );

  await authManager.setSession(
    {
      accessToken: tokenResult.accessToken,
      refreshToken: tokenResult.refreshToken,
      idToken: tokenResult.idToken,
    },
    { newSession: true }
  );

  return tokenResult;
}

/**
 * Refreshes an expired access token using the stored refresh token.
 * Defaults to getKeycloakDiscovery(config.keycloakIssuer) when discovery is omitted.
 */
export async function refreshAccessToken(
  discovery?: DiscoveryDocument | null
): Promise<TokenResponse | null> {
  const activeDiscovery = discovery || getKeycloakDiscovery(config.keycloakIssuer);
  const sessionEpochAtStart = authManager.getSessionEpoch();
  const stored = await getStoredTokens();
  if (!stored || !stored.refreshToken) {
    return null;
  }
  const startingRefreshToken = stored.refreshToken;

  try {
    const refreshed = await refreshAsync(
      {
        clientId: config.keycloakClientId,
        refreshToken: startingRefreshToken,
      },
      activeDiscovery
    );

    // Invalidation barrier: verify that the session has not been logged out,
    // invalidated, or replaced while refreshAsync was pending.
    const currentEpoch = authManager.getSessionEpoch();
    const latestStored = await getStoredTokens();

    const isSessionValid =
      currentEpoch === sessionEpochAtStart &&
      latestStored !== null &&
      latestStored.refreshToken === startingRefreshToken;

    if (!isSessionValid) {
      // Stale refresh: user logged out, session changed, or tokens were cleared.
      // Stale refresh must neither persist tokens nor retry stale request nor overwrite a newly logged-in session.
      return null;
    }

    const sessionResult = await authManager.setSession(
      {
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken || startingRefreshToken,
        idToken: refreshed.idToken || stored.idToken,
      },
      { expectedEpoch: sessionEpochAtStart }
    );

    if (!sessionResult) {
      return null;
    }

    return refreshed;
  } catch (err) {
    // Only trigger clean logout if the failure occurred on the still-current session
    if (authManager.getSessionEpoch() === sessionEpochAtStart) {
      await authManager.logout();
    }
    return null;
  }
}

/**
 * Performs end-session logout against Keycloak OIDC if endSessionEndpoint is available.
 * Defaults to getKeycloakDiscovery(config.keycloakIssuer) when discovery is omitted.
 */
export async function performOidcLogout(discovery?: DiscoveryDocument | null): Promise<void> {
  const activeDiscovery = discovery || getKeycloakDiscovery(config.keycloakIssuer);
  const stored = await getStoredTokens();
  const idToken = stored?.idToken;

  await authManager.logout();

  if (activeDiscovery?.endSessionEndpoint && idToken) {
    const logoutUrl = `${activeDiscovery.endSessionEndpoint}?id_token_hint=${encodeURIComponent(
      idToken
    )}&post_logout_redirect_uri=${encodeURIComponent(REDIRECT_URI)}`;
    try {
      await WebBrowser.openAuthSessionAsync(logoutUrl, REDIRECT_URI);
    } catch {
      // In case browser dismisses or Keycloak is unreachable
    }
  }
}

// Wire refresh handler into AuthManager for automatic session lifecycle and 401 recovery
authManager.setRefreshHandler(async () => {
  const result = await refreshAccessToken();
  return result !== null;
});

