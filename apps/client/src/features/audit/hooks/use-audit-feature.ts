import useUserRole from "@/hooks/use-user-role.tsx";

/**
 * Whether the audit-log feature is available to the current user (spec §5).
 *
 * This OSS fork ships the audit log un-gated: the previous plan/deployment
 * entitlement stand-in (`!isCloud()`) is removed, so availability now depends
 * only on the caller's role. Audit remains owner-only — that `isOwner` role
 * check is kept.
 */
export function useAuditFeatureEnabled(): boolean {
  const { isOwner } = useUserRole();
  return isOwner;
}
