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

/** Discriminant for the node union. */
export type FileNodeKind = "file" | "folder";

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
  /** Direct child folder count (best-effort; 0 until server hierarchy lands). */
  folderCount: number;
  /** Direct child file count. */
  fileCount: number;
  /**
   * TRUE while folders are synthesised on the client (no server hierarchy).
   * The UI hides folder-mutation affordances (rename/delete/move) for these.
   */
  isVirtual: boolean;
}

export type FileManagerNode = FileNode | FolderNode;

export function isFolder(node: FileManagerNode): node is FolderNode {
  return node.kind === "folder";
}
export function isFile(node: FileManagerNode): node is FileNode {
  return node.kind === "file";
}

/**
 * Where the manager reads/writes files. Docmost is page-scoped today; `spaceId`
 * is reserved for a future space-library endpoint (TODO server-side).
 */
export interface FileManagerScope {
  pageId?: string;
  /** RESERVED — needs a new space-scoped listing endpoint. Not wired yet. */
  spaceId?: string;
  /** Current folder id within the scope; null = scope root. */
  folderId?: string | null;
}

export type FileManagerViewMode = "grid" | "list";

export type FileManagerSortKey = "name" | "size" | "updatedAt" | "type";
export type SortDirection = "asc" | "desc";

export interface FileManagerSort {
  key: FileManagerSortKey;
  direction: SortDirection;
}

/** A crumb in the path navigator. `id === null` => scope root. */
export interface FileManagerCrumb {
  id: string | null;
  name: string;
}

/** Client-side filter state (search / type filter). Server glob is TODO. */
export interface FileManagerFilter {
  query: string;
  typeGroup: FileTypeGroup | "all";
}

/**
 * Actions surface. Each is optional so a host can mount a read-only manager.
 * Folder actions are FRAMEWORK SEAMS (see module note) — no-op / toast today.
 */
export interface FileManagerActions {
  onUpload?: (files: FileList | File[]) => void | Promise<void>;
  onRename?: (node: FileManagerNode, nextName: string) => void | Promise<void>;
  onDelete?: (nodes: FileManagerNode[]) => void | Promise<void>;
  onDownload?: (node: FileNode) => void;
  onCopyLink?: (node: FileNode) => void;
  /** TODO(server): needs folder-create endpoint. */
  onCreateFolder?: (name: string, parentId: string | null) => void | Promise<void>;
  /** TODO(server): needs move endpoint. Drag-and-drop target of the shell. */
  onMove?: (nodes: FileManagerNode[], targetFolderId: string | null) => void | Promise<void>;
}

export const DEFAULT_SORT: FileManagerSort = { key: "updatedAt", direction: "desc" };
export const DEFAULT_FILTER: FileManagerFilter = { query: "", typeGroup: "all" };
export const DEFAULT_VIEW_MODE: FileManagerViewMode = "grid";
