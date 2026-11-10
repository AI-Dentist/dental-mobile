export type AppRole =
  | 'ADMIN'
  | 'PACIENTE'
  | 'ODONTOLOGO'
  | 'RECEPCIONISTA'
  | 'CAJERO';

export type ActiveView = 'ADMIN' | 'PACIENTE';

export interface DecodedTokenPayload {
  sub?: string;
  preferred_username?: string;
  name?: string;
  email?: string;
  exp?: number;
  realm_access?: {
    roles?: string[];
  };
  resource_access?: Record<string, { roles?: string[] }>;
}

export function isTokenExpired(token: string, bufferSeconds = 10): boolean {
  const payload = parseJwtPayload(token);
  if (!payload || typeof payload.exp !== 'number') {
    return false;
  }
  const now = Math.floor(Date.now() / 1000);
  return payload.exp <= now + bufferSeconds;
}

export function parseJwtPayload(token: string): DecodedTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }
    // Base64url decode
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload) as DecodedTokenPayload;
  } catch {
    return null;
  }
}

export function extractRoles(payload: DecodedTokenPayload | null): AppRole[] {
  if (!payload) return [];
  const rolesSet = new Set<string>();

  if (Array.isArray(payload.realm_access?.roles)) {
    payload.realm_access.roles.forEach((r) => rolesSet.add(r));
  }

  if (payload.resource_access) {
    for (const clientKey of Object.keys(payload.resource_access)) {
      const clientRoles = payload.resource_access[clientKey]?.roles;
      if (Array.isArray(clientRoles)) {
        clientRoles.forEach((r) => rolesSet.add(r));
      }
    }
  }

  const validRoles: AppRole[] = [
    'ADMIN',
    'PACIENTE',
    'ODONTOLOGO',
    'RECEPCIONISTA',
    'CAJERO',
  ];

  return Array.from(rolesSet).filter((r): r is AppRole =>
    validRoles.includes(r as AppRole)
  );
}

export interface AvailableViewsResult {
  hasAdmin: boolean;
  hasPatient: boolean;
  canSwitch: boolean;
  defaultView: ActiveView | null;
  allowedViews: ActiveView[];
}

/**
 * Derives allowable views strictly from authenticated token roles (S4).
 * Quick switch [Vista: Cliente] <-> [Vista: Administrador] is allowed ONLY
 * if the authenticated token really carries both roles.
 */
export function computeAvailableViews(roles: AppRole[]): AvailableViewsResult {
  const hasAdmin = roles.includes('ADMIN');
  const hasPatient = roles.includes('PACIENTE');
  const canSwitch = hasAdmin && hasPatient;

  const allowedViews: ActiveView[] = [];
  if (hasAdmin) allowedViews.push('ADMIN');
  if (hasPatient) allowedViews.push('PACIENTE');

  let defaultView: ActiveView | null = null;
  if (hasAdmin) {
    defaultView = 'ADMIN';
  } else if (hasPatient) {
    defaultView = 'PACIENTE';
  }

  return {
    hasAdmin,
    hasPatient,
    canSwitch,
    defaultView,
    allowedViews,
  };
}
