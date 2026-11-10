import { computeAvailableViews, extractRoles, parseJwtPayload, AppRole } from '../src/auth/roles';

describe('S4 Roles and Token Derivation', () => {
  function makeMockToken(roles: string[]): string {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = btoa(
      JSON.stringify({
        sub: 'user-123',
        preferred_username: 'doctor_test',
        realm_access: {
          roles,
        },
      })
    );
    const signature = 'mock_signature';
    return `${header}.${payload}.${signature}`;
  }

  it('correctly parses JWT payload and extracts roles', () => {
    const token = makeMockToken(['ADMIN', 'ODONTOLOGO']);
    const payload = parseJwtPayload(token);
    expect(payload?.preferred_username).toBe('doctor_test');

    const extracted = extractRoles(payload);
    expect(extracted).toEqual(['ADMIN', 'ODONTOLOGO']);
  });

  it('returns empty roles for malformed token', () => {
    expect(parseJwtPayload('invalid.token')).toBeNull();
    expect(extractRoles(null)).toEqual([]);
  });

  it('allows ONLY ADMIN view when user has only ADMIN role', () => {
    const roles: AppRole[] = ['ADMIN'];
    const views = computeAvailableViews(roles);

    expect(views.hasAdmin).toBe(true);
    expect(views.hasPatient).toBe(false);
    expect(views.canSwitch).toBe(false);
    expect(views.defaultView).toBe('ADMIN');
    expect(views.allowedViews).toEqual(['ADMIN']);
  });

  it('allows ONLY PACIENTE view when user has only PACIENTE role', () => {
    const roles: AppRole[] = ['PACIENTE'];
    const views = computeAvailableViews(roles);

    expect(views.hasAdmin).toBe(false);
    expect(views.hasPatient).toBe(true);
    expect(views.canSwitch).toBe(false);
    expect(views.defaultView).toBe('PACIENTE');
    expect(views.allowedViews).toEqual(['PACIENTE']);
  });

  it('allows quick switch ONLY when token carries BOTH roles (S4)', () => {
    const roles: AppRole[] = ['ADMIN', 'PACIENTE'];
    const views = computeAvailableViews(roles);

    expect(views.hasAdmin).toBe(true);
    expect(views.hasPatient).toBe(true);
    expect(views.canSwitch).toBe(true);
    expect(views.defaultView).toBe('ADMIN');
    expect(views.allowedViews).toEqual(['ADMIN', 'PACIENTE']);
  });

  it('disallows both views when user has neither role (e.g. CAJERO alone)', () => {
    const roles: AppRole[] = ['CAJERO'];
    const views = computeAvailableViews(roles);

    expect(views.hasAdmin).toBe(false);
    expect(views.hasPatient).toBe(false);
    expect(views.canSwitch).toBe(false);
    expect(views.defaultView).toBeNull();
    expect(views.allowedViews).toEqual([]);
  });
});
