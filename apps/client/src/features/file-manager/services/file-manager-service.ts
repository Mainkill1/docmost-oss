/**
 * ============================================================================
 * File-manager service  (PARTIAL / FRAMEWORK)
 * ----------------------------------------------------------------------------
 * Thin, intent-named wrappers the hook calls. WIRED functions delegate to
 * Docmost's real endpoints; TODO functions are explicit, throwing stubs that
 * document the server work required (folders, move, space-scope, search).
 *
 * Keeping every capability behind this single module means the UI never learns
 * which features are real vs. pending — flip a stub to a wired call when the
 * eng-2026-134 endpoints exist and the browser lights up unchanged.
 * ============================================================================
 */

import { uploadFile } from "@/features/page/services/page-service";
import {
  deleteAttachment,
  getAttachmentHistory,
  listAllPageAttachments,
  logAttachmentAction,
  renameAttachment,
  type IAttachmentHistoryEntry,
  type IPageAttachment,
} from "@/features/attachments/services/page-attachment-service";

// ---------------------------------------------------------------------------
// WIRED — backed by existing Docmost endpoints
// ---------------------------------------------------------------------------

/** GET all attachments for a page (server: POST /files/page, auto-paginated). */
export async function listPageFiles(pageId: string): Promise<IPageAttachment[]> {
  const res = await listAllPageAttachments({ pageId, limit: 100 });
  return res.items;
}

/** Upload one file to a page (server: POST /files/upload, multipart). */
export async function uploadPageFile(
  file: File,
  pageId: string,
): Promise<IPageAttachment> {
  // uploadFile returns IAttachment; IPageAttachment is a structural superset.
  return (await uploadFile(file, pageId)) as unknown as IPageAttachment;
}

/** Upload many files, preserving order, surfacing the first failure. */
export async function uploadPageFiles(
  files: File[] | FileList,
  pageId: string,
): Promise<IPageAttachment[]> {
  const out: IPageAttachment[] = [];
  for (const file of Array.from(files)) {
    out.push(await uploadPageFile(file, pageId));
  }
  return out;
}

/** Rename (server: POST /files/rename). */
export async function renameFile(
  attachmentId: string,
  fileName: string,
): Promise<IPageAttachment> {
  return renameAttachment({ attachmentId, fileName });
}

/** Soft-delete (server: POST /files/delete). */
export async function deleteFile(attachmentId: string): Promise<void> {
  await deleteAttachment(attachmentId);
}

/** Delete several, best-effort sequential. */
export async function deleteFiles(attachmentIds: string[]): Promise<void> {
  for (const id of attachmentIds) await deleteFile(id);
}

/** Audit history (server: POST /files/history). */
export async function fileHistory(
  attachmentId: string,
): Promise<IAttachmentHistoryEntry[]> {
  const res = await getAttachmentHistory(attachmentId);
  return res.items;
}

/** Record a download/copy-link/permission-viewed action (server: /files/log-action). */
export function logFileAction(
  attachmentId: string,
  action: "download" | "copy-link" | "permission-viewed",
): Promise<void> {
  return logAttachmentAction(attachmentId, action);
}

// ---------------------------------------------------------------------------
// TODO — require NEW server endpoints (do not exist in Docmost today)
// ---------------------------------------------------------------------------
//
// Each throws a labelled error so a caller that forgets the capability gap
// fails loudly in dev rather than silently no-op'ing. Port from eng-2026-134.

const NOT_IMPLEMENTED = "[file-manager] not implemented — needs server support";

/** TODO(server): create a real folder. Docmost stores flat attachments only. */
export async function createFolder(
  _name: string,
  _parentId: string | null,
  _scope: { pageId?: string; spaceId?: string },
): Promise<never> {
  throw new Error(`${NOT_IMPLEMENTED}: POST /files/folder (create)`);
}

/** TODO(server): rename a folder. */
export async function renameFolder(
  _folderId: string,
  _name: string,
): Promise<never> {
  throw new Error(`${NOT_IMPLEMENTED}: POST /files/folder/rename`);
}

/** TODO(server): delete a folder (and cascade / reparent decision TBD). */
export async function deleteFolder(_folderId: string): Promise<never> {
  throw new Error(`${NOT_IMPLEMENTED}: POST /files/folder/delete`);
}

/** TODO(server): move nodes between folders. Needs a `folderId` column. */
export async function moveNodes(
  _nodeIds: string[],
  _targetFolderId: string | null,
): Promise<never> {
  throw new Error(`${NOT_IMPLEMENTED}: POST /files/move`);
}

/** TODO(server): list a folder's children with real hierarchy + paging. */
export async function listFolderChildren(
  _folderId: string | null,
  _scope: { pageId?: string; spaceId?: string },
): Promise<never> {
  throw new Error(`${NOT_IMPLEMENTED}: POST /files/folder/list`);
}

/** TODO(server): space-scoped file library (cross-page). */
export async function listSpaceFiles(_spaceId: string): Promise<never> {
  throw new Error(`${NOT_IMPLEMENTED}: POST /files/space`);
}

/** TODO(server): server-side search/glob/recursive. Client filters today. */
export async function searchFiles(
  _scope: { pageId?: string; spaceId?: string },
  _params: { query?: string; glob?: string; recursive?: boolean },
): Promise<never> {
  throw new Error(`${NOT_IMPLEMENTED}: POST /files/search`);
}
