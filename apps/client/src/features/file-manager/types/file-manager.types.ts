/**
 * ============================================================================
 * File Manager — core type layer  (PARTIAL / FRAMEWORK)
 * ----------------------------------------------------------------------------
 * A "smooth as butter" file-browser scaffold adapted to Docmost's storage /
 * attachment model. This module owns the vocabulary the whole feature speaks:
 * nodes (file | folder), scope, view/sort/selection state.
 *
 * DESIGN NOTE — Docmost has NO folder hierarchy today. Attachments are FLAT
 * and page-scoped (see apps/server/src/core/attachment). The `FolderNode` shape
 * and every folder-mutating action are therefore FRAMEWORK SEAMS: today they
 * are satisfied by *virtual* folders synthesised on the client (grouping by
 * `directory`, e.g. "Attached-Images" / "Files"), and are wired to `TODO`
 * server stubs. When the `eng-2026-134` branch (or a new Docmost endpoint set)
 * lands real folders, only the adapter + service change — the UI stays put.
 *
 * FREEZE POLICY: additive only, mirroring base/registry conventions. Optional
 * fields may be added; required-shape changes are breaking.
 * ============================================================================
 */

import type { IPageAttachment } from "@/features/attachments/services/page-attachment-service";
import type { IFileFolder } from "../folder-contract";

/** Coarse content classes used for icons, filtering and preview routing. */
export type FileTypeGroup =
  | "image"
  | "video"
  | "audio"
  | "pdf"
  | "document"
  | "archive"
  | "text"
  | "file";

/**
 * Discriminant for the node union. Docmost-native model (see folder-contract):
 *   - `page`   : a wiki page acting as a folder (navigable; its children are
 *                sub-pages + page-scoped folders + its attachments).
 *   - `folder` : a real file folder organizing attachments within a page/space.
 *   - `file`   : an attachment.
 */
export type FileNodeKind = "file" | "folder" | "page";

/** Common fields shared by files and folders in the browser. */
interface FileManagerNodeBase {
  /** Stable id. For virtual folders this is a synthetic `folder:<key>` id. */
  id: string;
  kind: FileNodeKind;
  name: string;
  /** Parent folder id, or null at the root of the current scope. */
  parentId: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface FileNode extends FileManagerNodeBase {
  kind: "file";
  typeGroup: FileTypeGroup;
  sizeBytes: number;
  mimeType?: string;
  fileExt?: string;
  /** Absolute (getFileUrl-resolved) URL to stream/download the file. */
  url: string;
  /** True when the file is directly image-renderable. */
  isImage: boolean;
  /** The underlying Docmost attachment this node was derived from. */
  attachment: IPageAttachment;
}

export interface FolderNode extends FileManagerNodeBase {
  kind: "folder";
  /** Direct child folder count (server-computed). */
  folderCount: number;
  /** Direct child file count (server-computed). */
  fileCount: number;
  /**
   * TRUE only for legacy client-synthesised folders (the old `directory`
   * grouping). Real server folders set this false and populate `folder`.
   */
  isVirtual: boolean;
  /** The backing server folder (absent for legacy virtual folders). */
  folder?: IFileFolder;
}

/**
 * A wiki page rendered as a folder in the browser. Opening it re-roots the
 * browser at that page (BrowserReq.pageId) to reveal its sub-pages, folders and
 * attachments. Pages are navigable but not move/rename/delete targets here.
 */
export interface PageNode extends FileManagerNodeBase {
  kind: "page";
  /** The wiki page id used to re-root the browser (BrowserReq.pageId). */
  pageId: string;
  icon?: string | null;
  hasChildren?: boolean;
}

export type FileManagerNode = FileNode | FolderNode | PageNode;

export function isFolder(node: FileManagerNode): node is FolderNode {
  return node.kind === "folder";
}
export function isFile(node: FileManagerNode): node is FileNode {
  return node.kind === "file";
}
export function isPage(node: FileManagerNode): node is PageNode {
  return node.kind === "page";
}
/** Navigable containers: pages and folders both descend the browser. */
export function isContainer(node: FileManagerNode): node is PageNode | FolderNode {
  return node.kind === "page" || node.kind === "folder";
}

/**
 * Where the manager is rooted. `spaceId` roots a space-wide browser (top-level
 * pages + space folders + space-root files). `pageId` roots the browser at a
 * page. Both may be set (space route that deep-links into a page).
 */
export interface FileManagerScope {
  spaceId?: string;
  pageId?: string;
  /** Current folder id within the scope; null = scope root. */
  folderId?: string | null;
}

/**
 * A resolved position in the browser. The current level is fully described by
 * the (pageId, folderId) pair the server's `/files/browser` needs.
 */
export interface FileManagerLocation {
  /** Page context, or null at the space root. */
  pageId: string | null;
  /** Folder within the page/space, or null at a page/space root. */
  folderId: string | null;
}

export type FileManagerViewMode = "grid" | "list";

export type FileManagerSortKey = "name" | "size" | "updatedAt" | "type";
export type SortDirection = "asc" | "desc";

export interface FileManagerSort {
  key: FileManagerSortKey;
  direction: SortDirection;
}

/**
 * A crumb in the path navigator. Crumbs mix `root`, `page` and `folder` levels,
 * each carrying the browser location it navigates to.
 */
export interface FileManagerCrumb {
  /** Stable key: "root" | `page:<id>` | `folder:<id>`. */
  id: string;
  name: string;
  kind: "root" | "page" | "folder";
  location: FileManagerLocation;
  /** Folder crumbs are drop targets for move; carries the folder id. */
  folderId?: string | null;
}

/** Client-side filter state (search / type filter). Server glob is TODO. */
export interface FileManagerFilter {
  query: string;
  typeGroup: FileTypeGroup | "all";
}

/**
 * Actions surface. Each is optional so a host can mount a read-only manager.
 * All actions are now WIRED to real server endpoints (see folder-contract).
 */
export interface FileManagerActions {
  onUpload?: (files: FileList | File[]) => void | Promise<void>;
  onRename?: (node: FileManagerNode, nextName: string) => void | Promise<void>;
  onDelete?: (nodes: FileManagerNode[]) => void | Promise<void>;
  onDownload?: (node: FileNode) => void;
  onCopyLink?: (node: FileNode) => void;
  onCreateFolder?: (name: string, parentId: string | null) => void | Promise<void>;
  /** Drag-and-drop / "Move to…" target. `null` moves to the current root. */
  onMove?: (nodes: FileManagerNode[], targetFolderId: string | null) => void | Promise<void>;
}

export const DEFAULT_SORT: FileManagerSort = { key: "updatedAt", direction: "desc" };
export const DEFAULT_FILTER: FileManagerFilter = { query: "", typeGroup: "all" };
export const DEFAULT_VIEW_MODE: FileManagerViewMode = "grid";
