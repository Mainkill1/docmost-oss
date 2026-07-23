/**
 * Feature-entitlement gate for comment resolution (spec §5A).
 *
 * Resolution is a licensed capability on cloud, but self-hosted deployments treat
 * it as always available — which is our product. So this returns `true` by default.
 *
 * TODO(cleanroom): for a licensed/cloud build, wire this to the workspace
 * entitlement flag (the integration layer can pass an explicit `entitled` prop to
 * every control, so no component in this module hard-codes a license dependency).
 */
export function useResolutionEntitlement(): boolean {
  return true;
}
