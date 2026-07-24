/**
 * ============================================================================
 * File-manager service
 * ----------------------------------------------------------------------------
 * Thin, intent-named wrappers the hook calls. All functions delegate to real
 * Docmost endpoints: the legacy page-attachment set (`/files/page|upload|rename
 * |delete|history|log-action`) plus the folder-contract set (`/files/browser`,
 * `/files/folders/*`, `/files/move`). Keeping every capability behind this one
 * module means the UI never learns endpoint shapes — it speaks intents only.
 * ============================================================================
 */

import api from "@/lib/api-client";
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
import type {
  BrowserReq,
  CreateFolderReq,
  DeleteFolderReq,
  IFileBrowserResponse,
  IFileFolder,
  IFileManagerAttachment,
  ListFoldersReq,
  MoveFileReq,
  UpdateFolderReq,
} from "../folder-contract";

/** Unwrap the `{ data }` envelope Docmost's controller may or may not add. */
function unwrap<T>(response: T | { data: T }): T {
  return response && typeof response === "object" && "data" in response
    ? (response as { data: T }).data
    : (response as T);
}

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

/**
 * Upload one file into the current browser level. Extends Docmost's multipart
 * `/files/upload` with folder placement (`folderId`) and space/page context.
 * When a `pageId` is present we reuse the page-service helper (keeps the legacy
 * attachment pipeline intact) then move it into the folder if needed; otherwise
 * we post directly with the space/folder context the server folder work adds.
 */
export async function uploadBrowserFile(
  file: File,
  target: { spaceId?: string; pageId?: string | null; folderId?: string | null },
): Promise<IFileManagerAttachment> {
  const formData = new FormData();
  formData.append("file", file);
  if (target.pageId) formData.append("pageId", target.pageId);
  if (target.spaceId) formData.append("spaceId", target.spaceId);
  if (target.folderId) formData.append("folderId", target.folderId);
  const res = await api.post("/files/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return unwrap<IFileManagerAttachment>(res as any);
}

export async function uploadBrowserFiles(
  files: File[] | FileList,
  target: { spaceId?: string; pageId?: string | null; folderId?: string | null },
): Promise<IFileManagerAttachment[]> {
  const out: IFileManagerAttachment[] = [];
  for (const file of Array.from(files)) out.push(await uploadBrowserFile(file, target));
  return out;
}

// ---------------------------------------------------------------------------
// WIRED — folder hierarchy + browser + move (frozen folder-contract endpoints)
// ---------------------------------------------------------------------------

/** One level of the unified browser (pages + folders + files). POST /files/browser. */
export async function browseLevel(req: BrowserReq): Promise<IFileBrowserResponse> {
  const res = await api.post("/files/browser", req);
  return unwrap<IFileBrowserResponse>(res as any);
}

/** List folders under a parent (tree building / move picker). POST /files/folders/list. */
export async function listFolders(req: ListFoldersReq): Promise<IFileFolder[]> {
  const res = await api.post("/files/folders/list", req);
  return unwrap<IFileFolder[]>(res as any);
}

/** Create a folder at the current level. POST /files/folders/create. */
export async function createFolder(req: CreateFolderReq): Promise<IFileFolder> {
  const res = await api.post("/files/folders/create", req);
  return unwrap<IFileFolder>(res as any);
}

/** Rename and/or re-parent a folder. POST /files/folders/update. */
export async function updateFolder(req: UpdateFolderReq): Promise<IFileFolder> {
  const res = await api.post("/files/folders/update", req);
  return unwrap<IFileFolder>(res as any);
}

/** Delete a folder (reparent | cascade). POST /files/folders/delete. */
export async function deleteFolder(req: DeleteFolderReq): Promise<void> {
  await api.post("/files/folders/delete", req);
}

/** Move a file into a folder (or to the root when folderId is null). POST /files/move. */
export async function moveFile(req: MoveFileReq): Promise<IFileManagerAttachment> {
  const res = await api.post("/files/move", req);
  return unwrap<IFileManagerAttachment>(res as any);
}
