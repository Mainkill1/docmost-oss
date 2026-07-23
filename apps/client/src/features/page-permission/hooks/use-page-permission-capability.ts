/**
 * Whether the page-permissions capability is available in this workspace.
 *
 * This OSS fork ships page permissions un-gated: the capability is always
 * available, so there is no plan/license inference here. Per-page manage
 * rights (`info.userAccess.canManage`) still govern who may edit access — that
 * check lives in the panel/components, not in this capability gate.
 */
export function usePagePermissionCapability(): boolean {
  return true;
}
