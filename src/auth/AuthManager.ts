import { extractRoles, parseJwtPayload, AppRole, computeAvailableViews, ActiveView, isTokenExpired } from './roles';
import { getStoredTokens, saveTokens, clearStoredTokens, StoredTokens } from './tokenStorage';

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

  public getState(): AuthState {
    return { ...this.state };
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
    try {
      return await this.refreshFn();
    } catch {
      return false;
    }
  }

  public async triggerUnauthorized(): Promise<void> {
    await this.logout();
    if (this.onUnauthorizedCallback) {
      this.onUnauthorizedCallback();
    }
  }

  public async initialize(): Promise<AuthState> {
    const tokens = await getStoredTokens();
    if (!tokens || !tokens.accessToken) {
      await this.logout();
      return this.getState();
    }

    if (isTokenExpired(tokens.accessToken)) {
      if (tokens.refreshToken && this.refreshFn) {
        const refreshed = await this.refreshFn();
        if (refreshed) {
          return this.getState();
        }
      }
      // Expired token that cannot be refreshed -> clean logout
      await this.logout();
      return this.getState();
    }

    return this.applyToken(tokens.accessToken, tokens.refreshToken, tokens.idToken);
  }

  public async setSession(tokens: StoredTokens): Promise<AuthState> {
    await saveTokens(tokens);
    return this.applyToken(tokens.accessToken, tokens.refreshToken, tokens.idToken);
  }

  public async logout(): Promise<void> {
    await clearStoredTokens();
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
