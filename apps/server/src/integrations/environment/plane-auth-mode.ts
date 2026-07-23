export type PlaneAuthMode = 'hybrid' | 'managed';

type Environment = Record<string, string | undefined>;

export function planeAuthModeFromEnvironment(
  environment: Environment = process.env,
): PlaneAuthMode {
  return environment.PLANE_AUTH_MODE?.trim().toLowerCase() === 'managed'
    ? 'managed'
    : 'hybrid';
}

export function isPlaneManagedAuthEnforced(
  environment: Environment = process.env,
): boolean {
  const breakGlass =
    environment.PLANE_BREAK_GLASS_AUTH?.trim().toLowerCase() === 'true';
  return planeAuthModeFromEnvironment(environment) === 'managed' && !breakGlass;
}
