import api from "@/lib/api-client";
import { IPagination } from "@/lib/types.ts";
import {
  IAddPagePermissionInput,
  IPagePermissionMember,
  IPagePermissionMembersInput,
  IPageRestrictionInfo,
  IRemovePagePermissionInput,
  IUpdatePagePermissionInput,
} from "@/features/page-permission/types/page-permission.types.ts";

/**
 * HTTP layer for page permissions. Every call is a page-scoped POST; the page
 * is identified by its internal `pageId` (UUID), never the slug. Mutating
 * endpoints return a void body; read endpoints return the shapes below. The
 * shared api-client unwraps the response envelope, so read helpers return
 * `req.data`.
 */

/** Create a direct restriction on the page. */
export async function restrictPage(pageId: string): Promise<void> {
  await api.post("/pages/restrict", { pageId });
}

/** Remove the direct restriction, making the page open again. */
export async function removePageRestriction(pageId: string): Promise<void> {
  await api.post("/pages/remove-restriction", { pageId });
}

/** Grant a role to one or more users and/or groups. */
export async function addPagePermission(
  data: IAddPagePermissionInput,
): Promise<void> {
  await api.post("/pages/add-permission", data);
}

/** Revoke access from one or more users and/or groups. */
export async function removePagePermission(
  data: IRemovePagePermissionInput,
): Promise<void> {
  await api.post("/pages/remove-permission", data);
}

/** Change a single member's role (userId XOR groupId). */
export async function updatePagePermission(
  data: IUpdatePagePermissionInput,
): Promise<void> {
  await api.post("/pages/update-permission", data);
}

/** Cursor-paginated list of users/groups with explicit access. */
export async function getPagePermissionMembers(
  input: IPagePermissionMembersInput,
): Promise<IPagination<IPagePermissionMember>> {
  const req = await api.post<IPagination<IPagePermissionMember>>(
    "/pages/permissions",
    input,
  );
  return req.data;
}

/** Direct/inherited restriction breakdown + the viewer's derived access. */
export async function getPageRestrictionInfo(
  pageId: string,
): Promise<IPageRestrictionInfo> {
  const req = await api.post<IPageRestrictionInfo>("/pages/permission-info", {
    pageId,
  });
  return req.data;
}
