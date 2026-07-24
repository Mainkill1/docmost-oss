/**
 * Main pane — switches between list/grid renderers and feeds them one shared
 * selection model (owned by the shell) so navigation stays consistent across
 * view modes. Clicks and keys route through the same model.
 *
 * DnD SEAM: `pragmatic-drag-and-drop` wiring (drag files onto folders to move,
 * marquee drag-select) mounts here later — the selection model + node geometry
 * it needs are already in place; the handlers are documented TODOs.
 */

import { useCallback } from "react";
import type { KeyboardEvent } from "react";
import { Center, Loader, Stack, Text } from "@mantine/core";
import { IconFolderOpen } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { FileListView } from "./file-list-view";
import { FileGridView } from "./file-grid-view";
import type { SelectionModel } from "../hooks/use-selection-model";
import {
  isFolder,
  type FileManagerNode,
  type FileManagerViewMode,
} from "../types/file-manager.types";

export interface FileManagerPaneProps {
  nodes: FileManagerNode[];
  viewMode: FileManagerViewMode;
  isLoading: boolean;
  isError: boolean;
  selection: SelectionModel;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  onColumnsChange: (columns: number) => void;
  /** Descend into a folder / open a file for preview. */
  onOpenFolder: (folderId: string) => void;
  onOpenFile: (node: FileManagerNode) => void;
}

export function FileManagerPane(props: FileManagerPaneProps) {
  const { t } = useTranslation();
  const { selection } = props;

  const openNode = useCallback(
    (node: FileManagerNode) => {
      if (isFolder(node)) props.onOpenFolder(node.id);
      else props.onOpenFile(node);
    },
    [props],
  );

  const handleNodeClick = useCallback(
    (
      node: FileManagerNode,
      modifiers: { ctrl?: boolean; shift?: boolean; meta?: boolean },
    ) => {
      selection.select(node.id, modifiers);
      // plain single-click on a file also targets the details panel
      if (!modifiers.ctrl && !modifiers.shift && !modifiers.meta && !isFolder(node)) {
        props.onOpenFile(node);
      }
    },
    [props, selection],
  );

  if (props.isLoading) {
    return (
      <Center h="100%">
        <Loader size="sm" />
      </Center>
    );
  }
  if (props.isError) {
    return (
      <Center h="100%">
        <Text c="red" size="sm">
          {t("Failed to load files")}
        </Text>
      </Center>
    );
  }
  if (props.nodes.length === 0) {
    return (
      <Center h="100%">
        <Stack align="center" gap="xs">
          <IconFolderOpen size={40} color="var(--mantine-color-dimmed)" />
          <Text size="sm" c="dimmed">
            {t("No files here yet")}
          </Text>
        </Stack>
      </Center>
    );
  }

  const viewProps = {
    nodes: props.nodes,
    selection,
    onOpen: openNode,
    onNodeClick: handleNodeClick,
    onKeyDown: props.onKeyDown,
  };

  return props.viewMode === "grid" ? (
    <FileGridView {...viewProps} onColumnsChange={props.onColumnsChange} />
  ) : (
    <FileListView {...viewProps} />
  );
}
