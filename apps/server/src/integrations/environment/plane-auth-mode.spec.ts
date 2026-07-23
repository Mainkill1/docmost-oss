import {
  isPlaneManagedAuthEnforced,
  planeAuthModeFromEnvironment,
} from './plane-auth-mode';

describe('Plane authentication mode', () => {
  it('preserves hybrid authentication by default', () => {
    expect(planeAuthModeFromEnvironment({})).toBe('hybrid');
    expect(isPlaneManagedAuthEnforced({})).toBe(false);
  });

  it('enforces managed authentication when configured', () => {
    expect(isPlaneManagedAuthEnforced({ PLANE_AUTH_MODE: 'managed' })).toBe(
      true,
    );
  });

  it('restores local authentication with explicit break glass', () => {
    expect(
      isPlaneManagedAuthEnforced({
        PLANE_AUTH_MODE: 'managed',
        PLANE_BREAK_GLASS_AUTH: 'true',
      }),
    ).toBe(false);
  });
});
