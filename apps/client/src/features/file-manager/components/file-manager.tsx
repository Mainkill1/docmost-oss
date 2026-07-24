/**
 * ============================================================================
 * FileManager shell — the composition root
 * ----------------------------------------------------------------------------
 * Breadcrumb path nav + toolbar + main pane + details panel, driven by
 * `useFileManager`. Owns the shared selection model and the keyboard controller
 * (so grid column count can hop full rows) and wires open / delete / rename /
 * move / preview intents between the pane, the controller, the action menus,
 * and drag-and-drop. Mount with `<FileManager scope={{ spaceId }} />`.
 * ============================================================================
 */

import { useCallback, useMemo, useState } from "react";
import {
  Box,
  Button,
  Group,
  Modal,
  Paper,
  Radio,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { FileManagerBreadcrumbs } from "./file-manager-breadcrumbs";
import { FileManagerToolbar } from "./file-manager-toolbar";
import { FileManagerPane } from "./file-manager-pane";
import { FileDetailsPanel } from "./file-details-panel";
import { MoveModal } from "./move-modal";
import type { FileNodeActions } from "./file-view-props";
import { useSelectionModel } from "../hooks/use-selection-model";
import { useFileManagerKeyboard } from "../hooks/use-file-manager-keyboard";
import { useFileManager } from "../hooks/use-file-manager";
import {
  isContainer,
  isFile,
  isFolder,
  type FileManagerNode,
  type FileManagerScope,
} from "../types/file-manager.types";

export interface FileManagerProps {
  scope: FileManagerScope;
  /** Root crumb label (e.g. the space name). */
  rootName?: string;
  readOnly?: boolean;
  /** Show the right-hand details/preview panel. Default true. */
  showDetails?: boolean;
  /** Fixed height for the shell; defaults to filling its parent. */
  height?: number | string;
}

export function FileManager({
  scope,
  rootName,
  readOnly = false,
  showDetails = true,
  height = "100%",
}: FileManagerProps) {
  const { t } = useTranslation();
  const fm = useFileManager({ scope, rootName, readOnly });
  const [columns, setColumns] = useState(1);
  const selection = useSelectionModel(fm.orderedIds);

  // modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [renameTarget, setRenameTarget] = useState<FileManagerNode | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [moveTargets, setMoveTargets] = useState<FileManagerNode[] | null>(null);

  const nodeById = useMemo(() => {
    const m = new Map<string, FileManagerNode>();
    fm.nodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [fm.nodes]);

  /** Targets for an action on `node`: the whole selection if it's part of a
   *  multi-selection, otherwise just the node. */
  const resolveTargets = useCallback(
    (node: FileManagerNode): FileManagerNode[] => {
      if (selection.isSelected(node.id) && selection.count > 1) {
        return Array.from(selection.selected)
          .map((id) => nodeById.get(id))
          .filter((n): n is FileManagerNode => !!n);
      }
      return [node];
    },
    [nodeById, selection],
  );

  const openContainer = useCallback(
    (node: FileManagerNode) => {
      selection.clear();
      fm.setDetailNode(null);
      fm.openFolder(node.id);
    },
    [fm, selection],
  );

  const openById = useCallback(
    (id: string) => {
      const node = nodeById.get(id);
      if (!node) return;
      if (isContainer(node)) openContainer(node);
      else fm.setDetailNode(node);
    },
    [fm, nodeById, openContainer],
  );

  // -- delete -----------------------------------------------------------------

  const performDelete = useCallback(
    (targets: FileManagerNode[], strategy: "reparent" | "cascade") => {
      fm.deleteNodes(targets, strategy)
        .then(() => notifications.show({ message: t("Deleted") }))
        .catch(() =>
          notifications.show({ color: "red", message: t("Delete failed") }),
        );
    },
    [fm, t],
  );

  const requestDelete = useCallback(
    (targets: FileManagerNode[]) => {
      const removable = targets.filter((n) => !isContainer(n) || isFolder(n));
      if (!removable.length) return;
      const hasFolder = removable.some(isFolder);
      if (hasFolder) {
        // Folder deletion needs a reparent/cascade choice.
        openFolderDeleteModal(removable, performDelete, t);
      } else {
        modals.openConfirmModal({
          title: t("Delete {{count}} file(s)", { count: removable.length }),
          children: (
            <Text size="sm">
              {t("This removes the selected files. This cannot be undone.")}
            </Text>
          ),
          labels: { confirm: t("Delete"), cancel: t("Cancel") },
          confirmProps: { color: "red" },
          onConfirm: () => performDelete(removable, "reparent"),
        });
      }
    },
    [performDelete, t],
  );

  const requestDeleteIds = useCallback(
    (ids: string[]) => {
      const targets = ids
        .map((id) => nodeById.get(id))
        .filter((n): n is FileManagerNode => !!n);
      requestDelete(targets);
    },
    [nodeById, requestDelete],
  );

  // -- move -------------------------------------------------------------------

  const doMove = useCallback(
    (targets: FileManagerNode[], targetFolderId: string | null) => {
      fm.moveNodes(targets, targetFolderId)
        .then(() => notifications.show({ message: t("Moved") }))
        .catch(() =>
          notifications.show({ color: "red", message: t("Move failed") }),
        );
    },
    [fm, t],
  );

  const handleDropMove = useCallback(
    (draggedNodeId: string, targetFolderId: string | null) => {
      const dragged = nodeById.get(draggedNodeId);
      if (!dragged) return;
      doMove(resolveTargets(dragged), targetFolderId);
    },
    [doMove, nodeById, resolveTargets],
  );

  // -- rename -----------------------------------------------------------------

  const openRename = useCallback((node: FileManagerNode) => {
    setRenameTarget(node);
    setRenameValue(node.name);
  }, []);

  const submitRename = useCallback(() => {
    if (!renameTarget) return;
    fm.renameNode(renameTarget, renameValue)
      .then(() => notifications.show({ message: t("Renamed") }))
      .catch(() =>
        notifications.show({ color: "red", message: t("Rename failed") }),
      );
    setRenameTarget(null);
  }, [fm, renameTarget, renameValue, t]);

  // -- create folder ----------------------------------------------------------

  const submitCreate = useCallback(() => {
    const name = createName.trim();
    if (!name) return;
    fm.createFolder(name)
      .then(() => notifications.show({ message: t("Folder created") }))
      .catch(() =>
        notifications.show({ color: "red", message: t("Could not create folder") }),
      );
    setCreateName("");
    setCreateOpen(false);
  }, [createName, fm, t]);

  // -- keyboard ---------------------------------------------------------------

  const { onKeyDown } = useFileManagerKeyboard({
    orderedIds: fm.orderedIds,
    selection,
    columns: fm.viewMode === "grid" ? columns : 1,
    onOpen: openById,
    onDeleteRequest: requestDeleteIds,
  });

  // -- per-node action menu ---------------------------------------------------

  const actions: FileNodeActions = useMemo(
    () => ({
      canManage: !readOnly,
      onDownload: (n) => fm.downloadFile(n),
      onCopyLink: (n) =>
        void fm.copyLink(n).then((url) =>
          notifications.show({
            message: url ? t("Link copied") : t("Could not copy link"),
            color: url ? undefined : "red",
          }),
        ),
      onRename: openRename,
      onMove: (n) => setMoveTargets(resolveTargets(n)),
      onDelete: (n) => requestDelete(resolveTargets(n)),
    }),
    [fm, openRename, readOnly, requestDelete, resolveTargets, t],
  );

  return (
    <Stack gap="xs" h={height} style={{ minHeight: 0 }}>
      <Group justify="space-between" px="xs" pt="xs">
        <FileManagerBreadcrumbs
          crumbs={fm.crumbs}
          onNavigate={fm.goToCrumb}
          onDropMove={readOnly ? undefined : handleDropMove}
        />
      </Group>

      <Box px="xs">
        <FileManagerToolbar
          viewMode={fm.viewMode}
          onViewModeChange={fm.setViewMode}
          sort={fm.sort}
          onSortChange={fm.setSort}
          filter={fm.filter}
          onFilterChange={fm.setFilter}
          onUpload={(files) => void fm.uploadFiles(files)}
          onCreateFolder={() => setCreateOpen(true)}
          uploadEnabled={fm.uploadEnabled}
          readOnly={readOnly}
          busy={fm.isBusy}
        />
      </Box>

      <Group gap={0} align="stretch" style={{ flex: 1, minHeight: 0 }} wrap="nowrap">
        <Box style={{ flex: 1, minWidth: 0 }}>
          <FileManagerPane
            nodes={fm.nodes}
            viewMode={fm.viewMode}
            isLoading={fm.isLoading}
            isError={fm.isError}
            selection={selection}
            onKeyDown={onKeyDown}
            onColumnsChange={setColumns}
            onOpenContainer={openContainer}
            onOpenFile={(node) => {
              selection.selectOnly(node.id);
              fm.setDetailNode(node);
            }}
            actions={actions}
            dnd={{ enabled: !readOnly, onDropMove: handleDropMove }}
          />
        </Box>

        {showDetails && fm.detailNode && (
          <Paper
            withBorder
            radius={0}
            style={{ width: 300, flexShrink: 0, borderRight: 0, borderTop: 0, borderBottom: 0 }}
          >
            <FileDetailsPanel
              node={fm.detailNode}
              onClose={() => fm.setDetailNode(null)}
              onDownload={(n) => isFile(n) && fm.downloadFile(n)}
              onCopyLink={(n) => isFile(n) && void fm.copyLink(n)}
            />
          </Paper>
        )}
      </Group>

      {/* Create folder */}
      <Modal
        opened={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t("New folder")}
      >
        <Stack>
          <TextInput
            label={t("Folder name")}
            value={createName}
            data-autofocus
            onChange={(e) => setCreateName(e.currentTarget.value)}
            onKeyDown={(e) => e.key === "Enter" && submitCreate()}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setCreateOpen(false)}>
              {t("Cancel")}
            </Button>
            <Button onClick={submitCreate} disabled={!createName.trim()}>
              {t("Create")}
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Rename */}
      <Modal
        opened={!!renameTarget}
        onClose={() => setRenameTarget(null)}
        title={t("Rename")}
      >
        <Stack>
          <TextInput
            label={t("Name")}
            value={renameValue}
            data-autofocus
            onChange={(e) => setRenameValue(e.currentTarget.value)}
            onKeyDown={(e) => e.key === "Enter" && submitRename()}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setRenameTarget(null)}>
              {t("Cancel")}
            </Button>
            <Button onClick={submitRename}>{t("Save")}</Button>
          </Group>
        </Stack>
      </Modal>

      {/* Move */}
      <MoveModal
        opened={!!moveTargets}
        onClose={() => setMoveTargets(null)}
        spaceId={fm.spaceId}
        pageId={fm.currentLocation.pageId}
        excludeFolderId={
          moveTargets && moveTargets.length === 1 && isFolder(moveTargets[0])
            ? moveTargets[0].folder?.id
            : null
        }
        count={moveTargets?.length ?? 0}
        onConfirm={(targetFolderId) => {
          if (moveTargets) doMove(moveTargets, targetFolderId);
          setMoveTargets(null);
        }}
      />
    </Stack>
  );
}

/** Folder-delete modal: reparent (lift children up) vs cascade (delete all). */
function openFolderDeleteModal(
  targets: FileManagerNode[],
  perform: (targets: FileManagerNode[], strategy: "reparent" | "cascade") => void,
  t: (k: string, o?: Record<string, unknown>) => string,
) {
  const modalId = "file-folder-delete";
  let strategy: "reparent" | "cascade" = "reparent";
  modals.open({
    modalId,
    title: t("Delete folder(s)"),
    children: (
      <Stack>
        <Text size="sm">
          {t("Choose what happens to files and sub-folders inside.")}
        </Text>
        <Radio.Group
          defaultValue="reparent"
          onChange={(v) => (strategy = v as "reparent" | "cascade")}
        >
          <Stack gap="xs" mt="xs">
            <Radio value="reparent" label={t("Move contents up to the parent")} />
            <Radio value="cascade" label={t("Delete the folder and all its contents")} />
          </Stack>
        </Radio.Group>
        <Group justify="flex-end" mt="sm">
          <Button variant="default" onClick={() => modals.close(modalId)}>
            {t("Cancel")}
          </Button>
          <Button
            color="red"
            onClick={() => {
              perform(targets, strategy);
              modals.close(modalId);
            }}
          >
            {t("Delete")}
          </Button>
        </Group>
      </Stack>
    ),
  });
}
