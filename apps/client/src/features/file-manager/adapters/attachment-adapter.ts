/**
 * ============================================================================
 * Attachment adapter  (PARTIAL / FRAMEWORK)
 * ----------------------------------------------------------------------------
 * Translates Docmost's flat, page-scoped `IPageAttachment` model into the
 * file-manager's `FileManagerNode` vocabulary — and, until real server folders
 * exist, synthesises *virtual* folders so the browser has a hierarchy to show.
 *
 * This is the ONLY place that knows about `IPageAttachment`. When the
 * eng-2026-134 branch lands real folder + move endpoints, swap the virtual
 * grouping here for server nodes; nothing downstream changes.
 * ============================================================================
 */

import { getFileUrl } from "@/lib/config";
import type { IPageAttachment } from "@/features/attachments/services/page-attachment-service";
import type {
  FileBrowserNode,
  IFileBrowserResponse,
  IFileManagerAttachment,
} from "../folder-contract";
import {
  type FileNode,
  type FileManagerNode,
  type FileTypeGroup,
  type FolderNode,
  type PageNode,
} from "../types/file-manager.types";

const IMAGE_EXT = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".svg", ".avif"];
const VIDEO_EXT = [".mp4", ".webm", ".mov", ".mkv", ".avi", ".m4v"];
const AUDIO_EXT = [".mp3", ".wav", ".ogg", ".flac", ".m4a", ".aac"];
const ARCHIVE_EXT = [".zip", ".tar", ".gz", ".rar", ".7z", ".bz2"];
const DOC_EXT = [".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".odt", ".rtf"];
const TEXT_EXT = [".txt", ".md", ".json", ".csv", ".log", ".xml", ".yml", ".yaml"];

export function classifyAttachment(file: IPageAttachment): FileTypeGroup {
  const ext = (file.fileExt ?? "").toLowerCase();
  const mime = (file.mimeType ?? "").toLowerCase();

  if (mime.startsWith("image/") || IMAGE_EXT.includes(ext) || file.isImage) return "image";
  if (mime.startsWith("video/") || VIDEO_EXT.includes(ext)) return "video";
  if (mime.startsWith("audio/") || AUDIO_EXT.includes(ext)) return "audio";
  if (mime === "application/pdf" || ext === ".pdf") return "pdf";
  if (ARCHIVE_EXT.includes(ext)) return "archive";
  if (DOC_EXT.includes(ext)) return "document";
  if (mime.startsWith("text/") || TEXT_EXT.includes(ext)) return "text";
  return "file";
}

function fileDownloadUrl(file: IPageAttachment): string {
  return getFileUrl(`/api/files/${file.id}/${encodeURIComponent(file.fileName)}`);
}

/** Map one Docmost attachment to a file node (parentId resolved by the caller). */
export function toFileNode(
  file: IPageAttachment,
  parentId: string | null = null,
): FileNode {
  const typeGroup = classifyAttachment(file);
  return {
    id: file.id,
    kind: "file",
    name: file.fileName,
    parentId,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
    typeGroup,
    sizeBytes: Number(file.fileSize) || 0,
    mimeType: file.mimeType,
    fileExt: file.fileExt,
    url: fileDownloadUrl(file),
    isImage: typeGroup === "image",
    attachment: file,
  };
}

/**
 * Map a browser attachment (folder-contract shape) to a file node. The browser
 * attachment is a structural superset of IPageAttachment for our reads, so we
 * bridge through `toFileNode` after a safe cast.
 */
export function browserFileToNode(
  file: IFileManagerAttachment,
  parentId: string | null,
): FileNode {
  const node = toFileNode(file as unknown as IPageAttachment, parentId);
  // Preserve folder placement so move/optimistic logic can read it back.
  node.attachment = {
    ...(node.attachment as object),
    folderId: file.folderId ?? null,
    folderPath: file.folderPath ?? null,
  } as unknown as IPageAttachment;
  return node;
}

/**
 * REAL BROWSER SEAM — turn one `/files/browser` level into render nodes.
 * Pages and folders are navigable containers; files are leaves. This replaces
 * the client-synthesised virtual folders below for the live, route-mounted
 * browser (which reads the server's unified page/folder/file model).
 */
export function buildNodesFromBrowser(
  response: IFileBrowserResponse | undefined,
): FileManagerNode[] {
  if (!response?.nodes?.length) return [];
  return response.nodes.map((n: FileBrowserNode): FileManagerNode => {
    if (n.kind === "page") {
      const page: PageNode = {
        id: n.id,
        kind: "page",
        name: n.name,
        parentId: n.parentId,
        pageId: n.pageId,
        icon: n.icon ?? null,
        hasChildren: n.hasChildren,
      };
      return page;
    }
    if (n.kind === "folder") {
      const folder: FolderNode = {
        id: n.id,
        kind: "folder",
        name: n.name,
        parentId: n.parentId,
        createdAt: n.folder.createdAt,
        updatedAt: n.folder.updatedAt,
        folderCount: n.folder.childCount,
        fileCount: n.folder.fileCount,
        isVirtual: false,
        folder: n.folder,
      };
      return folder;
    }
    return browserFileToNode(n.file, n.parentId);
  });
}

/**
 * VIRTUAL-FOLDER SEAM (legacy — kept for the page-embed fallback path).
 *
 * Docmost has no folders, but `toAttachmentResponse` on the server sets a
 * coarse `directory` ("Attached-Images" | "Files"). We surface those as
 * read-only virtual folders so the browser demonstrates hierarchy/navigation.
 *
 * `folderId === null` (root) returns the virtual folders plus any loose files.
 * Descending into a virtual folder id returns just that group's files.
 *
 * TODO(eng-2026-134): replace with real server folder nodes + arbitrary depth.
 */
const VIRTUAL_FOLDER_PREFIX = "vfolder:";

function virtualFolderIdFor(directory: string): string {
  return `${VIRTUAL_FOLDER_PREFIX}${directory}`;
}

export function isVirtualFolderId(id: string | null | undefined): boolean {
  return typeof id === "string" && id.startsWith(VIRTUAL_FOLDER_PREFIX);
}

export function virtualFolderName(id: string): string {
  return id.startsWith(VIRTUAL_FOLDER_PREFIX)
    ? id.slice(VIRTUAL_FOLDER_PREFIX.length)
    : id;
}

/**
 * Build the node list for the current folder from a flat attachment array.
 * When `enableVirtualFolders` is false the browser is flat (all files at root).
 */
export function buildNodes(
  attachments: IPageAttachment[],
  currentFolderId: string | null,
  enableVirtualFolders = true,
): FileManagerNode[] {
  if (!enableVirtualFolders) {
    return attachments.map((f) => toFileNode(f, null));
  }

  const directoryOf = (f: IPageAttachment) => f.directory || "Files";

  // Inside a virtual folder: return only its files.
  if (isVirtualFolderId(currentFolderId)) {
    const dir = virtualFolderName(currentFolderId as string);
    return attachments
      .filter((f) => directoryOf(f) === dir)
      .map((f) => toFileNode(f, currentFolderId));
  }

  // Root: one FolderNode per distinct directory, sorted for stable display.
  const byDir = new Map<string, IPageAttachment[]>();
  for (const f of attachments) {
    const dir = directoryOf(f);
    (byDir.get(dir) ?? byDir.set(dir, []).get(dir)!).push(f);
  }

  const folders: FolderNode[] = Array.from(byDir.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dir, items]) => ({
      id: virtualFolderIdFor(dir),
      kind: "folder",
      name: dir,
      parentId: null,
      folderCount: 0,
      fileCount: items.length,
      isVirtual: true,
    }));

  return folders;
}
