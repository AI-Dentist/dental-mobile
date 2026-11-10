import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'dental_auth_access_token';
const REFRESH_TOKEN_KEY = 'dental_auth_refresh_token';
const ID_TOKEN_KEY = 'dental_auth_id_token';

export interface StoredTokens {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
}

export async function saveTokens(tokens: StoredTokens): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, tokens.accessToken);
  if (tokens.refreshToken) {
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken);
  } else {
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  }
  if (tokens.idToken) {
    await SecureStore.setItemAsync(ID_TOKEN_KEY, tokens.idToken);
  } else {
    await SecureStore.deleteItemAsync(ID_TOKEN_KEY);
  }
}

export async function getStoredTokens(): Promise<StoredTokens | null> {
  const accessToken = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  if (!accessToken) {
    return null;
  }
  const refreshToken = (await SecureStore.getItemAsync(REFRESH_TOKEN_KEY)) || undefined;
  const idToken = (await SecureStore.getItemAsync(ID_TOKEN_KEY)) || undefined;
  return {
    accessToken,
    refreshToken,
    idToken,
  };
}

export async function clearStoredTokens(): Promise<void> {
  await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  await SecureStore.deleteItemAsync(ID_TOKEN_KEY);
}
