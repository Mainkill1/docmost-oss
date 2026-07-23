/**
 * Type contract for the page-permission feature.
 *
 * A page can be "locked" so that it — and everything nested beneath it — is
 * reachable only by an explicit set of users and groups. Each grantee holds one
 * of two page-scoped roles: `writer` (read, change, and manage access) or
 * `reader` (read only). These interfaces describe the request bodies, the
 * read-model shapes, and the client-side dropdown metadata.
 *
 * NOTE: field names and the string literals used as wire values are part of the
 * server contract and must not change; only their grouping and documentation
 * here are ours.
 */

/* ================================================================== */
/* String-literal unions (wire values)                                */
/* ================================================================== */

/** A grantee's page-scoped role. Serialized as `"writer"` or `"reader"`. */
export type PageAccessRole = "reader" | "writer";

/** A page's own base posture: fully `open`, or `restricted` to a list. */
export type PageGeneralAccess = "open" | "restricted";

/* ================================================================== */
/* Read model — who currently has access                              */
/* ================================================================== */

/** Fields common to every grantee, regardless of user vs. group. */
interface IPagePermissionMemberBase {
  id: string;
  name: string;
  role: PageAccessRole;
  createdAt: string;
}

/** A single-person grantee. */
export interface IPagePermissionUser extends IPagePermissionMemberBase {
  type: "user";
  email: string;
  avatarUrl: string | null;
}

/** A group grantee; `isDefault` marks a workspace's built-in group. */
export interface IPagePermissionGroup extends IPagePermissionMemberBase {
  type: "group";
  memberCount: number;
  isDefault: boolean;
}

/** Discriminated on `type` — narrow before touching type-specific fields. */
export type IPagePermissionMember =
  | IPagePermissionUser
  | IPagePermissionGroup;

/* ================================================================== */
/* Read model — restriction status for one page                       */
/* ================================================================== */

/** A restricted ancestor referenced when access is inherited. */
export interface IPageRestrictionAncestor {
  id: string;
  slugId: string;
  title: string | null;
}

/** What the current viewer is allowed to do on the page. */
export interface IPageUserAccess {
  /** Unlocks the base-state selector, add-members row, per-row menus, clear-all. */
  canManage: boolean;
  canEdit: boolean;
  canView: boolean;
}

/** The full restriction picture for a page plus the viewer's own capabilities. */
export interface IPageRestrictionInfo {
  /** True when the page carries a lock of its own. */
  hasDirectRestriction: boolean;
  /** Present only for a direct lock — the id of that restriction. */
  restrictionId?: string | null;
  /** True when a lock is inherited from somewhere above this page. */
  hasInheritedRestriction: boolean;
  /** The nearest locked ancestor, populated when inheritance applies. */
  inheritedFrom?: IPageRestrictionAncestor | null;
  userAccess: IPageUserAccess;
}

/* ================================================================== */
/* Write model — request bodies                                       */
/* ================================================================== */

// TODO(cleanroom): synthesis wants time-boxed, auto-expiring grants
// ("edit for 14 days, auto-revoke") and a legible "simulate what user Z can do"
// resolver. Both need server support absent from the spec (an `expiresAt` field
// on the grant + a scheduler, and an evaluate-as-user endpoint), so the grant
// payloads below carry no expiry and no simulation call is made yet.

/** Grant a role to any mix of users and/or groups on one page. */
export interface IAddPagePermissionInput {
  pageId: string;
  role: PageAccessRole;
  /** Leave undefined instead of passing an empty array. */
  userIds?: string[];
  /** Leave undefined instead of passing an empty array. */
  groupIds?: string[];
}

/** Revoke access from any mix of users and/or groups on one page. */
export interface IRemovePagePermissionInput {
  pageId: string;
  userIds?: string[];
  groupIds?: string[];
}

/** Re-role exactly one grantee — supply userId XOR groupId, never both. */
export interface IUpdatePagePermissionInput {
  pageId: string;
  role: PageAccessRole;
  userId?: string;
  groupId?: string;
}

/** Cursor-based request for a page of grantees. */
export interface IPagePermissionMembersInput {
  pageId: string;
  cursor?: string;
  limit?: number;
}

/* ================================================================== */
/* Client-only — role dropdown metadata                               */
/* ================================================================== */

export interface IPagePermissionRoleOption {
  value: PageAccessRole;
  /** Source-language label; run through `t()` when rendering. */
  label: string;
  /** Source-language blurb; run through `t()` when rendering. */
  description: string;
}
