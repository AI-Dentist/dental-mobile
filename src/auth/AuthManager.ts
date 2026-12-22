import { extractRoles, parseJwtPayload, AppRole, computeAvailableViews, ActiveView, isTokenExpired } from './roles';
import { getStoredTokens, saveTokens, clearStoredTokens, StoredTokens } from './tokenStorage';
import { clearOfflineCache } from '../patient/offlineCache';

export interface AuthState {
  isAuthenticated: boolean;
  accessToken: string | null;
  username: string | null;
  roles: AppRole[];
  activeView: ActiveView | null;
  canSwitchView: boolean;
  allowedViews: ActiveView[];
}

export type AuthListener = (state: AuthState) => void;
export type RefreshTokenFn = () => Promise<boolean>;

class AuthManager {
  private state: AuthState = {
    isAuthenticated: false,
    accessToken: null,
    username: null,
    roles: [],
    activeView: null,
    canSwitchView: false,
    allowedViews: [],
  };

  private listeners: Set<AuthListener> = new Set();
  private onUnauthorizedCallback: (() => void) | null = null;
  private refreshFn: RefreshTokenFn | null = null;
  private sessionEpoch: number = 0;
  private refreshPromise: Promise<boolean> | null = null;

  public getState(): AuthState {
    return { ...this.state };
  }

  public getSessionEpoch(): number {
    return this.sessionEpoch;
  }

  public subscribe(listener: AuthListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setOnUnauthorized(cb: () => void) {
    this.onUnauthorizedCallback = cb;
  }

  public setRefreshHandler(fn: RefreshTokenFn) {
    this.refreshFn = fn;
  }

  public async refreshToken(): Promise<boolean> {
    if (!this.refreshFn) return false;
    if (this.refreshPromise) {
      return this.refreshPromise;
    }
    this.refreshPromise = (async () => {
      try {
        return await this.refreshFn!();
      } catch {
        return false;
      } finally {
        this.refreshPromise = null;
      }
    })();
    return this.refreshPromise;
  }

  public async triggerUnauthorized(): Promise<void> {
    await this.logout();
    if (this.onUnauthorizedCallback) {
      this.onUnauthorizedCallback();
    }
  }

  public async initialize(): Promise<AuthState> {
    const initializationEpoch = this.sessionEpoch;
    const tokens = await getStoredTokens();
    if (this.sessionEpoch !== initializationEpoch) {
      return this.getState();
    }
    if (!tokens || !tokens.accessToken) {
      await this.logout();
      return this.getState();
    }

    if (isTokenExpired(tokens.accessToken)) {
      if (tokens.refreshToken && this.refreshFn) {
        const refreshed = await this.refreshToken();
        // A newer login or logout owns the state, even if this refresh failed.
        if (refreshed || this.sessionEpoch !== initializationEpoch) {
          return this.getState();
        }
      }
      // Expired token that cannot be refreshed -> clean logout
      await this.logout();
      return this.getState();
    }

    return this.applyToken(tokens.accessToken, tokens.refreshToken, tokens.idToken);
  }

  public async setSession(
    tokens: StoredTokens,
    options?: { expectedEpoch?: number; newSession?: boolean }
  ): Promise<AuthState | null> {
    if (options?.expectedEpoch !== undefined && options.expectedEpoch !== this.sessionEpoch) {
      return null;
    }

    const payload = parseJwtPayload(tokens.accessToken);
    const newSub = payload?.sub;
    const newUsername = payload?.preferred_username || payload?.name;

    const currentPayload = this.state.accessToken ? parseJwtPayload(this.state.accessToken) : null;
    const currentSub = currentPayload?.sub;
    const currentUsername = this.state.username;

    const isDifferentUser =
      (Boolean(newSub) && Boolean(currentSub) && newSub !== currentSub) ||
      (Boolean(newUsername) && Boolean(currentUsername) && newUsername !== currentUsername);

    if (isDifferentUser) {
      await clearOfflineCache();
    }

    if (!this.state.isAuthenticated || isDifferentUser || options?.newSession) {
      this.sessionEpoch++;
    }

    await saveTokens(tokens);
    return this.applyToken(tokens.accessToken, tokens.refreshToken, tokens.idToken);
  }

  public async logout(): Promise<void> {
    this.sessionEpoch++;
    this.refreshPromise = null;
    await clearStoredTokens();
    await clearOfflineCache();
    this.setState({
      isAuthenticated: false,
      accessToken: null,
      username: null,
      roles: [],
      activeView: null,
      canSwitchView: false,
      allowedViews: [],
    });
  }

  public setActiveView(view: ActiveView): boolean {
    if (!this.state.allowedViews.includes(view)) {
      return false;
    }
    this.setState({
      ...this.state,
      activeView: view,
    });
    return true;
  }

  public toggleView(): boolean {
    if (!this.state.canSwitchView) {
      return false;
    }
    const nextView: ActiveView =
      this.state.activeView === 'ADMIN' ? 'PACIENTE' : 'ADMIN';
    return this.setActiveView(nextView);
  }

  private applyToken(
    accessToken: string,
    _refreshToken?: string,
    _idToken?: string
  ): AuthState {
    const payload = parseJwtPayload(accessToken);
    const roles = extractRoles(payload);
    const views = computeAvailableViews(roles);

    const newState: AuthState = {
      isAuthenticated: true,
      accessToken,
      username: payload?.preferred_username || payload?.name || 'Usuario',
      roles,
      activeView: views.defaultView,
      canSwitchView: views.canSwitch,
      allowedViews: views.allowedViews,
    };
    this.setState(newState);
    return newState;
  }

  private setState(state: AuthState) {
    this.state = state;
    this.listeners.forEach((l) => l(this.state));
  }
}

export const authManager = new AuthManager();
