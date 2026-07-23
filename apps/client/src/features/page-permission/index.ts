/**
 * page-permission — per-page access control (restrict a page to explicit
 * users/groups with reader/writer roles; direct + inherited restrictions).
 *
 * Public API. Integration code (toolbar Share button / Share modal) should
 * import from this module only; everything else is an internal detail.
 */

/* Primary UI surface */
export { PageAccessPanel } from "@/features/page-permission/components/page-access-panel.tsx";
export { PermissionUpsell } from "@/features/page-permission/components/permission-upsell.tsx";
export { RestrictionStateBadge } from "@/features/page-permission/components/restriction-state-badge.tsx";

/* Capability + derived state hooks */
export { usePagePermissionCapability } from "@/features/page-permission/hooks/use-page-permission-capability.ts";
export {
  usePageRestrictionState,
  type IPageRestrictionState,
} from "@/features/page-permission/hooks/use-page-restriction-state.ts";

/* Data hooks (for advanced/embedded consumers) */
export {
  pagePermissionKeys,
  usePageRestrictionInfoQuery,
  usePagePermissionMembersQuery,
  useRestrictPageMutation,
  useRemovePageRestrictionMutation,
  useAddPagePermissionMutation,
  useRemovePagePermissionMutation,
  useUpdatePagePermissionMutation,
} from "@/features/page-permission/queries/page-permission-query.ts";

/* Role metadata */
export {
  pagePermissionRoleOptions,
  DEFAULT_PAGE_ROLE,
  getPageRoleOption,
  getPageRoleLabel,
} from "@/features/page-permission/data/role-options.ts";

/* Types */
export type {
  PageAccessRole,
  PageGeneralAccess,
  IAddPagePermissionInput,
  IRemovePagePermissionInput,
  IUpdatePagePermissionInput,
  IPagePermissionMembersInput,
  IPageRestrictionAncestor,
  IPageUserAccess,
  IPageRestrictionInfo,
  IPagePermissionUser,
  IPagePermissionGroup,
  IPagePermissionMember,
  IPagePermissionRoleOption,
} from "@/features/page-permission/types/page-permission.types.ts";
