/**
 * ============================================================================
 * useFileManager  (framework — data/nav/selection wired; folder mutations TODO)
 * ----------------------------------------------------------------------------
 * The single stateful brain of the feature. It:
 *   - loads attachments for the scope (page today) via the existing query,
 *   - adapts them to nodes + synthesises virtual folders,
 *   - owns view mode / sort / filter / folder-stack (breadcrumb) navigation,
 *   - derives the ordered, filtered, sorted node list the views render,
 *   - owns the selection model, and
 *   - exposes actions: upload/rename/delete/download/copyLink are WIRED;
 *     createFolder/move are TODO stubs (need server hierarchy).
 *
 * Views are dumb: they receive `nodes`, `selection`, and callbacks. Swapping
 * the data source (space scope, real folders) touches only this hook + adapter.
 * ============================================================================
 */

import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryClient } from "@/main.tsx";
import {
  buildNodes,
  isVirtualFolderId,
  virtualFolderName,
} from "../adapters/attachment-adapter";
import { registerDefaultPreviews } from "../registry/default-previews";
import {
  deleteFiles,
  listPageFiles,
  logFileAction,
  renameFile,
  uploadPageFiles,
} from "../services/file-manager-service";
import {
  DEFAULT_FILTER,
  DEFAULT_SORT,
  DEFAULT_VIEW_MODE,
  isFile,
  isFolder,
  type FileManagerCrumb,
  type FileManagerFilter,
  type FileManagerNode,
  type FileManagerScope,
  type FileManagerSort,
  type FileManagerViewMode,
  type FileNode,
} from "../types/file-manager.types";

// Ensure built-in previews exist before any details panel renders.
registerDefaultPreviews();

export interface UseFileManagerOptions {
  scope: FileManagerScope;
  /** Client-side virtual folders on/off (until server hierarchy lands). */
  enableVirtualFolders?: boolean;
  initialViewMode?: FileManagerViewMode;
  initialSort?: FileManagerSort;
  readOnly?: boolean;
}

export interface FileManagerController {
  // data
  nodes: FileManagerNode[];
  orderedIds: string[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
  // navigation
  crumbs: FileManagerCrumb[];
  currentFolderId: string | null;
  openFolder: (folderId: string | null) => void;
  goToCrumb: (id: string | null) => void;
  // view state
  viewMode: FileManagerViewMode;
  setViewMode: (m: FileManagerViewMode) => void;
  sort: FileManagerSort;
  setSort: (s: FileManagerSort) => void;
  filter: FileManagerFilter;
  setFilter: (f: Partial<FileManagerFilter>) => void;
  // details/preview target
  detailNode: FileManagerNode | null;
  setDetailNode: (n: FileManagerNode | null) => void;
  // actions (see module note for WIRED vs TODO)
  readOnly: boolean;
  isBusy: boolean;
  uploadFiles: (files: FileList | File[]) => Promise<void>;
  renameNode: (node: FileManagerNode, nextName: string) => Promise<void>;
  deleteNodes: (nodes: FileManagerNode[]) => Promise<void>;
  downloadFile: (node: FileNode) => void;
  copyLink: (node: FileNode) => Promise<string | null>;
  createFolder: (name: string) => Promise<void>;
  moveNodes: (nodes: FileManagerNode[], targetFolderId: string | null) => Promise<void>;
}

function sortNodes(
  nodes: FileManagerNode[],
  sort: FileManagerSort,
): FileManagerNode[] {
  const dir = sort.direction === "asc" ? 1 : -1;
  // Folders always float above files, then the chosen key applies.
  return [...nodes].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
    let cmp = 0;
    switch (sort.key) {
      case "name":
        cmp = a.name.localeCompare(b.name);
        break;
      case "size":
        cmp =
          (isFile(a) ? a.sizeBytes : 0) - (isFile(b) ? b.sizeBytes : 0);
        break;
      case "type":
        cmp = (isFile(a) ? a.typeGroup : "").localeCompare(
          isFile(b) ? b.typeGroup : "",
        );
        break;
      case "updatedAt":
      default:
        cmp = (a.updatedAt ?? "").localeCompare(b.updatedAt ?? "");
        break;
    }
    return cmp * dir;
  });
}

export function useFileManager(
  options: UseFileManagerOptions,
): FileManagerController {
  const {
    scope,
    enableVirtualFolders = true,
    initialViewMode = DEFAULT_VIEW_MODE,
    initialSort = DEFAULT_SORT,
    readOnly = false,
  } = options;

  const [folderStack, setFolderStack] = useState<FileManagerCrumb[]>([]);
  const [viewMode, setViewMode] = useState<FileManagerViewMode>(initialViewMode);
  const [sort, setSort] = useState<FileManagerSort>(initialSort);
  const [filter, setFilterState] = useState<FileManagerFilter>(DEFAULT_FILTER);
  const [detailNode, setDetailNode] = useState<FileManagerNode | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const pageId = scope.pageId;
  const currentFolderId = folderStack[folderStack.length - 1]?.id ?? null;

  const queryKey = ["file-manager", "page", pageId] as const;
  const query = useQuery({
    queryKey,
    queryFn: () => listPageFiles(pageId as string),
    enabled: !!pageId,
  });

  const attachments = query.data ?? [];

  const nodes = useMemo(() => {
    const built = buildNodes(attachments, currentFolderId, enableVirtualFolders);
    // client-side filter (server glob/search is TODO)
    const q = filter.query.trim().toLowerCase();
    const filtered = built.filter((n) => {
      if (q && !n.name.toLowerCase().includes(q)) return false;
      if (filter.typeGroup !== "all" && isFile(n) && n.typeGroup !== filter.typeGroup)
        return false;
      // folders are always shown regardless of type filter
      return true;
    });
    return sortNodes(filtered, sort);
  }, [attachments, currentFolderId, enableVirtualFolders, filter, sort]);

  const orderedIds = useMemo(() => nodes.map((n) => n.id), [nodes]);

  const crumbs = useMemo<FileManagerCrumb[]>(
    () => [{ id: null, name: "Files" }, ...folderStack],
    [folderStack],
  );

  const openFolder = useCallback(
    (folderId: string | null) => {
      if (folderId == null) {
        setFolderStack([]);
        return;
      }
      const name = isVirtualFolderId(folderId)
        ? virtualFolderName(folderId)
        : (nodes.find((n) => n.id === folderId)?.name ?? "Folder");
      setFolderStack((s) => [...s, { id: folderId, name }]);
    },
    [nodes],
  );

  const goToCrumb = useCallback((id: string | null) => {
    if (id == null) {
      setFolderStack([]);
      return;
    }
    setFolderStack((s) => {
      const idx = s.findIndex((c) => c.id === id);
      return idx >= 0 ? s.slice(0, idx + 1) : s;
    });
  }, []);

  const setFilter = useCallback((patch: Partial<FileManagerFilter>) => {
    setFilterState((f) => ({ ...f, ...patch }));
  }, []);

  const refetch = useCallback(() => {
    query.refetch();
  }, [query]);

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["file-manager", "page", pageId] });
    // keep the legacy page-files list in sync too
    queryClient.invalidateQueries({ queryKey: ["page-attachments", pageId] });
  }, [pageId]);

  // -- actions ----------------------------------------------------------------

  const uploadFiles = useCallback(
    async (files: FileList | File[]) => {
      if (readOnly || !pageId) return;
      setIsBusy(true);
      try {
        await uploadPageFiles(files, pageId);
        invalidate();
      } finally {
        setIsBusy(false);
      }
    },
    [invalidate, pageId, readOnly],
  );

  const renameNode = useCallback(
    async (node: FileManagerNode, nextName: string) => {
      if (readOnly) return;
      if (isFolder(node)) {
        // TODO(server): folder rename. Virtual folders are not renamable.
        throw new Error("Folder rename requires server folder support");
      }
      setIsBusy(true);
      try {
        await renameFile(node.id, nextName);
        invalidate();
      } finally {
        setIsBusy(false);
      }
    },
    [invalidate, readOnly],
  );

  const deleteNodes = useCallback(
    async (targets: FileManagerNode[]) => {
      if (readOnly) return;
      const fileIds = targets.filter(isFile).map((n) => n.id);
      // NOTE: folder deletion silently skipped (no server support yet).
      if (!fileIds.length) return;
      setIsBusy(true);
      try {
        await deleteFiles(fileIds);
        invalidate();
      } finally {
        setIsBusy(false);
      }
    },
    [invalidate, readOnly],
  );

  const downloadFile = useCallback((node: FileNode) => {
    logFileAction(node.id, "download").catch(() => undefined);
    window.open(node.url, "_blank", "noopener,noreferrer");
  }, []);

  const copyLink = useCallback(async (node: FileNode) => {
    try {
      await navigator.clipboard.writeText(node.url);
      logFileAction(node.id, "copy-link").catch(() => undefined);
      return node.url;
    } catch {
      return null;
    }
  }, []);

  const createFolder = useCallback(async (_name: string) => {
    // TODO(server): needs POST /files/folder. Surface to the user as disabled.
    throw new Error("Create folder requires server folder support");
  }, []);

  const moveNodes = useCallback(
    async (_nodes: FileManagerNode[], _targetFolderId: string | null) => {
      // TODO(server): needs POST /files/move + a folderId column.
      throw new Error("Move requires server folder support");
    },
    [],
  );

  return {
    nodes,
    orderedIds,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch,
    crumbs,
    currentFolderId,
    openFolder,
    goToCrumb,
    viewMode,
    setViewMode,
    sort,
    setSort,
    filter,
    setFilter,
    detailNode,
    setDetailNode,
    readOnly,
    isBusy,
    uploadFiles,
    renameNode,
    deleteNodes,
    downloadFile,
    copyLink,
    createFolder,
    moveNodes,
  };
}
