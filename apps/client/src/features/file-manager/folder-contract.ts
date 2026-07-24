/**
 * File-manager folder API — FROZEN contract (Docmost-adapted).
 *
 * Full folder hierarchy on top of Docmost attachments, adapted from the
 * Plane-DeepDive-Go file-browser (eng-2026-137). Plane's "project" scope maps to
 * Docmost's **space**; "page" scope is unchanged. Endpoints are POST under
 * `/api/files/*` (matching Docmost's file controller). Server DTOs mirror these.
 *
 * Freeze policy: additive only once both server + client are in flight.
 */

export type FileFolderScope = "space" | "page";

export interface IFileFolder {
  id: string;
  workspaceId: string;
  spaceId: string;
  /** null for space-scoped folders; set for page-scoped folders. */
  pageId: string | null;
  /** parent folder id; null at the scope root (tree structure). */
  parentId: string | null;
  name: string;
  description?: string | null;
  scope: FileFolderScope;
  /** materialized path, e.g. "/Design/Logos" (server-maintained). */
  path: string;
  sortOrder: number;
  isArchived: boolean;
  /** direct file children count (server-computed). */
  fileCount: number;
  /** direct sub-folder count (server-computed). */
  childCount: number;
  createdAt: string;
  updatedAt: string;
  createdById: string | null;
  updatedById: string | null;
}

/**
 * Docmost-native browser model (NOT a 1:1 Plane port):
 * Docmost's page tree is ALREADY folder-like, so the browser unifies three node
 * kinds at each level —
 *   - `page`   : a wiki page, navigable like a folder (its children = sub-pages,
 *                its page-scoped folders, and its own attachments). This is the
 *                primary hierarchy — pages behave as folders.
 *   - `folder` : a real file folder that organizes attachments WITHIN a page (or
 *                at the space root) — the value-add: "folders in a page".
 *   - `file`   : an attachment.
 *
 * Levels:
 *   space root  (no pageId, no folderId) -> top-level pages of the space (page
 *               nodes) + space-scoped folders + space-root files.
 *   page root   (pageId set, no folderId) -> that page's sub-pages (page nodes) +
 *               that page's page-scoped folders + that page's unfiled attachments.
 *   inside folder (folderId set) -> sub-folders + files in that folder.
 */
export type FileBrowserNode =
  | {
      id: string;
      kind: "page";
      name: string;
      parentId: string | null;
      /** the wiki page acting as a folder; navigate by setting BrowserReq.pageId. */
      pageId: string;
      icon?: string | null;
      hasChildren?: boolean;
    }
  | {
      id: string;
      kind: "folder";
      name: string;
      parentId: string | null;
      folder: IFileFolder;
    }
  | {
      id: string;
      kind: "file";
      name: string;
      parentId: string | null;
      /** the attachment; shape is Docmost's IPageAttachment (+ folderId/folderPath). */
      file: IFileManagerAttachment;
    };

/** Docmost attachment extended with folder placement. */
export interface IFileManagerAttachment {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  type?: string;
  spaceId?: string | null;
  pageId?: string | null;
  /** null = attachment sits at the scope root (no folder). */
  folderId: string | null;
  folderPath?: string | null;
  creatorId?: string | null;
  lastUpdatedById?: string | null;
  createdAt: string;
  updatedAt: string;
  [k: string]: unknown;
}

export interface IFileBrowserResponse {
  spaceId: string;
  pageId?: string | null;
  folderId: string | null;
  nodes: FileBrowserNode[];
}

// ---------------------------------------------------------------------------
// Request DTOs (POST /api/files/*)
// ---------------------------------------------------------------------------

export interface ListFoldersReq { spaceId: string; pageId?: string; parentId?: string | null; }
export interface CreateFolderReq {
  spaceId: string;
  pageId?: string;
  parentId?: string | null;
  name: string;
  scope: FileFolderScope;
  description?: string;
}
export interface UpdateFolderReq {
  folderId: string;
  name?: string;
  /** re-parent (move) by setting a new parentId (null = to scope root). */
  parentId?: string | null;
  description?: string;
  sortOrder?: number;
  isArchived?: boolean;
}
export interface DeleteFolderReq {
  folderId: string;
  /** how to handle contents: 'reparent' lifts children to the parent; 'cascade' soft-deletes them. */
  strategy?: "reparent" | "cascade";
}
export interface BrowserReq { spaceId: string; pageId?: string; folderId?: string | null; }
/** move a file into a folder (or to the scope root when folderId is null). */
export interface MoveFileReq { attachmentId: string; folderId: string | null; }

/**
 * Endpoint map (server implements; client `file-manager-service.ts` calls):
 *   POST /files/folders/list     ListFoldersReq  -> IFileFolder[]
 *   POST /files/folders/create   CreateFolderReq -> IFileFolder
 *   POST /files/folders/update   UpdateFolderReq -> IFileFolder   (rename + move)
 *   POST /files/folders/delete   DeleteFolderReq -> void
 *   POST /files/browser          BrowserReq      -> IFileBrowserResponse
 *   POST /files/move             MoveFileReq     -> IFileManagerAttachment
 * Existing (reuse): /files/page (list), /files/upload, /files/rename, /files/delete, /files/history.
 */
