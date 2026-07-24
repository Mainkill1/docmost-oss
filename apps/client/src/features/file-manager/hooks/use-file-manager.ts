/**
 * ============================================================================
 * useFileManager — the stateful brain (Docmost-native, real hierarchy)
 * ----------------------------------------------------------------------------
 * Drives the unified page/folder/file browser:
 *   - resolves the current LEVEL from a navigation stack of crumbs, each
 *     carrying a (pageId, folderId) location the server's /files/browser needs,
 *   - fetches that level (pages + folders + files) and adapts it to nodes,
 *   - owns view mode / sort / filter / breadcrumb navigation + selection target,
 *   - exposes every operation as a TanStack mutation with optimistic cache
 *     patches + invalidation: upload, rename (file & folder), delete (files bulk,
 *     folder reparent/cascade), move (files & folders), create folder.
 *
 * Pages are navigable containers (open re-roots the browser at that page) but
 * are not rename/delete/move targets here — the file browser organizes a page's
 * attachments, it does not restructure the wiki tree.
 * ============================================================================
 */

import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/main.tsx";
import { buildNodesFromBrowser } from "../adapters/attachment-adapter";
import { registerDefaultPreviews } from "../registry/default-previews";
import {
  browseLevel,
  createFolder as createFolderReq,
  deleteFile,
  deleteFolder as deleteFolderReq,
  logFileAction,
  moveFile,
  renameFile,
  updateFolder,
  uploadBrowserFiles,
} from "../services/file-manager-service";
import type { IFileBrowserResponse } from "../folder-contract";
import {
  DEFAULT_FILTER,
  DEFAULT_SORT,
  DEFAULT_VIEW_MODE,
  isFile,
  isFolder,
  isPage,
  type FileManagerCrumb,
  type FileManagerFilter,
  type FileManagerLocation,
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
  /** Label for the root crumb (e.g. the space name). Defaults to "Files". */
  rootName?: string;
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
  currentLocation: FileManagerLocation;
  openFolder: (nodeId: string) => void;
  goToCrumb: (id: string) => void;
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
  // capabilities
  readOnly: boolean;
  isBusy: boolean;
  /** Attachments belong to a page — upload is possible only inside one. */
  uploadEnabled: boolean;
  spaceId: string | undefined;
  // actions
  uploadFiles: (files: FileList | File[]) => Promise<void>;
  renameNode: (node: FileManagerNode, nextName: string) => Promise<void>;
  deleteNodes: (
    nodes: FileManagerNode[],
    folderStrategy?: "reparent" | "cascade",
  ) => Promise<void>;
  downloadFile: (node: FileNode) => void;
  copyLink: (node: FileNode) => Promise<string | null>;
  createFolder: (name: string) => Promise<void>;
  moveNodes: (
    nodes: FileManagerNode[],
    targetFolderId: string | null,
  ) => Promise<void>;
}

const KIND_ORDER: Record<FileManagerNode["kind"], number> = {
  page: 0,
  folder: 1,
  file: 2,
};

function sortNodes(
  nodes: FileManagerNode[],
  sort: FileManagerSort,
): FileManagerNode[] {
  const dir = sort.direction === "asc" ? 1 : -1;
  // Containers (pages, then folders) always float above files.
  return [...nodes].sort((a, b) => {
    if (a.kind !== b.kind) return KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    let cmp = 0;
    switch (sort.key) {
      case "name":
        cmp = a.name.localeCompare(b.name);
        break;
      case "size":
        cmp = (isFile(a) ? a.sizeBytes : 0) - (isFile(b) ? b.sizeBytes : 0);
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
    rootName = "Files",
    initialViewMode = DEFAULT_VIEW_MODE,
    initialSort = DEFAULT_SORT,
    readOnly = false,
  } = options;

  const spaceId = scope.spaceId;

  // The navigation stack always begins with the scope root.
  const [stack, setStack] = useState<FileManagerCrumb[]>(() => [
    {
      id: "root",
      name: rootName,
      kind: scope.pageId && !scope.spaceId ? "page" : "root",
      location: { pageId: scope.pageId ?? null, folderId: scope.folderId ?? null },
    },
  ]);

  const [viewMode, setViewMode] = useState<FileManagerViewMode>(initialViewMode);
  const [sort, setSort] = useState<FileManagerSort>(initialSort);
  const [filter, setFilterState] = useState<FileManagerFilter>(DEFAULT_FILTER);
  const [detailNode, setDetailNode] = useState<FileManagerNode | null>(null);

  const current = stack[stack.length - 1];
  const currentLocation = current.location;

  const browserQueryKey = useMemo(
    () =>
      [
        "file-manager",
        "browser",
        spaceId ?? null,
        currentLocation.pageId,
        currentLocation.folderId,
      ] as const,
    [spaceId, currentLocation.pageId, currentLocation.folderId],
  );

  const query = useQuery({
    queryKey: browserQueryKey,
    queryFn: () =>
      browseLevel({
        spaceId: spaceId as string,
        pageId: currentLocation.pageId ?? undefined,
        folderId: currentLocation.folderId,
      }),
    enabled: !!spaceId || !!currentLocation.pageId,
  });

  const nodes = useMemo(() => {
    const built = buildNodesFromBrowser(query.data);
    const q = filter.query.trim().toLowerCase();
    const filtered = built.filter((n) => {
      if (q && !n.name.toLowerCase().includes(q)) return false;
      // type filter only narrows files; containers always show.
      if (filter.typeGroup !== "all" && isFile(n) && n.typeGroup !== filter.typeGroup)
        return false;
      return true;
    });
    return sortNodes(filtered, sort);
  }, [query.data, filter, sort]);

  const orderedIds = useMemo(() => nodes.map((n) => n.id), [nodes]);
  const crumbs = stack;

  // -- navigation -------------------------------------------------------------

  const openFolder = useCallback(
    (nodeId: string) => {
      const node = nodes.find((n) => n.id === nodeId);
      if (!node) return;
      if (isPage(node)) {
        setStack((s) => [
          ...s,
          {
            id: `page:${node.pageId}`,
            name: node.name,
            kind: "page",
            location: { pageId: node.pageId, folderId: null },
          },
        ]);
      } else if (isFolder(node) && node.folder) {
        setStack((s) => [
          ...s,
          {
            id: `folder:${node.folder!.id}`,
            name: node.name,
            kind: "folder",
            location: {
              pageId: currentLocation.pageId,
              folderId: node.folder!.id,
            },
            folderId: node.folder!.id,
          },
        ]);
      }
    },
    [nodes, currentLocation.pageId],
  );

  const goToCrumb = useCallback((id: string) => {
    setStack((s) => {
      const idx = s.findIndex((c) => c.id === id);
      return idx >= 0 ? s.slice(0, idx + 1) : s;
    });
  }, []);

  const setFilter = useCallback((patch: Partial<FileManagerFilter>) => {
    setFilterState((f) => ({ ...f, ...patch }));
  }, []);

  const refetch = useCallback(() => {
    void query.refetch();
  }, [query]);

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({
      predicate: (q) =>
        Array.isArray(q.queryKey) &&
        q.queryKey[0] === "file-manager" &&
        q.queryKey[1] === "browser",
    });
    if (currentLocation.pageId) {
      queryClient.invalidateQueries({
        queryKey: ["page-attachments", currentLocation.pageId],
      });
    }
  }, [currentLocation.pageId]);

  /** Optimistically edit just the current level's cached nodes. */
  const patchLevel = useCallback(
    (mutator: (nodes: IFileBrowserResponse["nodes"]) => IFileBrowserResponse["nodes"]) => {
      queryClient.setQueryData<IFileBrowserResponse>(browserQueryKey, (old) =>
        old ? { ...old, nodes: mutator(old.nodes) } : old,
      );
    },
    [browserQueryKey],
  );

  // -- mutations --------------------------------------------------------------

  const uploadMut = useMutation({
    mutationFn: (files: FileList | File[]) =>
      uploadBrowserFiles(files, {
        spaceId,
        pageId: currentLocation.pageId,
        folderId: currentLocation.folderId,
      }),
    onSuccess: () => invalidate(),
  });

  const createFolderMut = useMutation({
    mutationFn: (name: string) =>
      createFolderReq({
        spaceId: spaceId as string,
        pageId: currentLocation.pageId ?? undefined,
        parentId: currentLocation.folderId,
        name,
        scope: currentLocation.pageId ? "page" : "space",
      }),
    onSuccess: () => invalidate(),
  });

  const renameMut = useMutation({
    mutationFn: async (vars: { node: FileManagerNode; name: string }) => {
      const { node, name } = vars;
      if (isFile(node)) {
        await renameFile(node.id, name);
      } else if (isFolder(node) && node.folder) {
        await updateFolder({ folderId: node.folder.id, name });
      } else {
        throw new Error("This item cannot be renamed here");
      }
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: browserQueryKey });
      const prev = queryClient.getQueryData(browserQueryKey);
      patchLevel((ns) =>
        ns.map((n) =>
          n.id === vars.node.id
            ? ({ ...n, name: vars.name } as (typeof ns)[number])
            : n,
        ),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(browserQueryKey, ctx.prev);
    },
    onSettled: () => invalidate(),
  });

  const deleteMut = useMutation({
    mutationFn: async (vars: {
      nodes: FileManagerNode[];
      folderStrategy: "reparent" | "cascade";
    }) => {
      for (const node of vars.nodes) {
        if (isFile(node)) {
          await deleteFile(node.id);
        } else if (isFolder(node) && node.folder) {
          await deleteFolderReq({
            folderId: node.folder.id,
            strategy: vars.folderStrategy,
          });
        }
        // pages are never deleted from the file browser.
      }
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: browserQueryKey });
      const prev = queryClient.getQueryData(browserQueryKey);
      const ids = new Set(
        vars.nodes.filter((n) => !isPage(n)).map((n) => n.id),
      );
      patchLevel((ns) => ns.filter((n) => !ids.has(n.id)));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(browserQueryKey, ctx.prev);
    },
    onSettled: () => invalidate(),
  });

  const moveMut = useMutation({
    mutationFn: async (vars: {
      nodes: FileManagerNode[];
      targetFolderId: string | null;
    }) => {
      for (const node of vars.nodes) {
        if (isFile(node)) {
          await moveFile({ attachmentId: node.id, folderId: vars.targetFolderId });
        } else if (isFolder(node) && node.folder) {
          await updateFolder({
            folderId: node.folder.id,
            parentId: vars.targetFolderId,
          });
        }
        // pages can't be moved (no page semantics in the move contract).
      }
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: browserQueryKey });
      const prev = queryClient.getQueryData(browserQueryKey);
      // Moving into a child target removes the node from the current level.
      const movable = new Set(
        vars.nodes.filter((n) => !isPage(n)).map((n) => n.id),
      );
      if (vars.targetFolderId !== currentLocation.folderId) {
        patchLevel((ns) => ns.filter((n) => !movable.has(n.id)));
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(browserQueryKey, ctx.prev);
    },
    onSettled: () => invalidate(),
  });

  // -- action wrappers --------------------------------------------------------

  const uploadEnabled = !readOnly && !!currentLocation.pageId;

  const uploadFiles = useCallback(
    async (files: FileList | File[]) => {
      if (!uploadEnabled) return;
      await uploadMut.mutateAsync(files);
    },
    [uploadEnabled, uploadMut],
  );

  const renameNode = useCallback(
    async (node: FileManagerNode, nextName: string) => {
      if (readOnly || isPage(node)) return;
      const name = nextName.trim();
      if (!name || name === node.name) return;
      await renameMut.mutateAsync({ node, name });
    },
    [readOnly, renameMut],
  );

  const deleteNodes = useCallback(
    async (
      targets: FileManagerNode[],
      folderStrategy: "reparent" | "cascade" = "reparent",
    ) => {
      if (readOnly) return;
      const removable = targets.filter((n) => !isPage(n));
      if (!removable.length) return;
      await deleteMut.mutateAsync({ nodes: removable, folderStrategy });
    },
    [readOnly, deleteMut],
  );

  const moveNodes = useCallback(
    async (targets: FileManagerNode[], targetFolderId: string | null) => {
      if (readOnly) return;
      const movable = targets.filter(
        (n) => !isPage(n) && n.id !== targetFolderId,
      );
      if (!movable.length) return;
      await moveMut.mutateAsync({ nodes: movable, targetFolderId });
    },
    [readOnly, moveMut],
  );

  const createFolder = useCallback(
    async (name: string) => {
      if (readOnly) return;
      const trimmed = name.trim();
      if (!trimmed || !spaceId) return;
      await createFolderMut.mutateAsync(trimmed);
    },
    [readOnly, spaceId, createFolderMut],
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

  const isBusy =
    uploadMut.isPending ||
    createFolderMut.isPending ||
    renameMut.isPending ||
    deleteMut.isPending ||
    moveMut.isPending;

  return {
    nodes,
    orderedIds,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch,
    crumbs,
    currentLocation,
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
    uploadEnabled,
    spaceId,
    uploadFiles,
    renameNode,
    deleteNodes,
    downloadFile,
    copyLink,
    createFolder,
    moveNodes,
  };
}
