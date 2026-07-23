import { IPagePermissionMember } from "@/features/page-permission/types/page-permission.types.ts";

const USER_PREFIX = "user-";
const GROUP_PREFIX = "group-";

/**
 * The shared member/group picker emits prefixed values (`user-<id>` /
 * `group-<id>`). Split them back into the id arrays the API expects, dropping
 * the prefix. Empty arrays are returned as `[]`; callers omit whichever side is
 * empty before sending.
 */
export function splitMemberSelection(values: string[]): {
  userIds: string[];
  groupIds: string[];
} {
  const userIds: string[] = [];
  const groupIds: string[] = [];

  for (const value of values) {
    if (value.startsWith(USER_PREFIX)) {
      userIds.push(value.slice(USER_PREFIX.length));
    } else if (value.startsWith(GROUP_PREFIX)) {
      groupIds.push(value.slice(GROUP_PREFIX.length));
    }
  }

  return { userIds, groupIds };
}

/**
 * Build an add/remove payload that omits an empty array rather than sending it,
 * as required by the API (a single call may still carry both users and groups).
 */
export function toMemberIdPayload(values: string[]): {
  userIds?: string[];
  groupIds?: string[];
} {
  const { userIds, groupIds } = splitMemberSelection(values);
  return {
    ...(userIds.length > 0 ? { userIds } : {}),
    ...(groupIds.length > 0 ? { groupIds } : {}),
  };
}

/**
 * Ordering for the people-with-access list:
 *   1. the current user's own row is pinned first,
 *   2. then groups before individual users,
 *   3. otherwise stable (preserves server order).
 * Array.prototype.sort is stable, so returning 0 keeps the incoming order.
 */
export function sortPermissionMembers(
  members: IPagePermissionMember[],
  currentUserId?: string,
): IPagePermissionMember[] {
  return [...members].sort((a, b) => {
    const aSelf = a.type === "user" && a.id === currentUserId;
    const bSelf = b.type === "user" && b.id === currentUserId;
    if (aSelf !== bSelf) return aSelf ? -1 : 1;

    const aGroup = a.type === "group";
    const bGroup = b.type === "group";
    if (aGroup !== bGroup) return aGroup ? -1 : 1;

    return 0;
  });
}

/** De-duplicate members across accumulated infinite-scroll pages by id+type. */
export function dedupeMembers(
  members: IPagePermissionMember[],
): IPagePermissionMember[] {
  const seen = new Set<string>();
  const result: IPagePermissionMember[] = [];
  for (const member of members) {
    const key = `${member.type}:${member.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(member);
  }
  return result;
}
