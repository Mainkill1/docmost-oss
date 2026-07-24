/**
 * Main pane — switches between list/grid renderers and feeds them one shared
 * selection model (owned by the shell) so navigation stays consistent across
 * view modes. Clicks, keys, per-node menus and drag-and-drop all route through
 * the same model + action callbacks.
 */

import { useCallback } from "react";
import type { KeyboardEvent } from "react";
import { Center, Loader, Stack, Text } from "@mantine/core";
import { IconFolderOpen } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { FileListView } from "./file-list-view";
import { FileGridView } from "./file-grid-view";
import type { FileNodeActions, FileNodeDndProps } from "./file-view-props";
import type { SelectionModel } from "../hooks/use-selection-model";
import {
  isContainer,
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
  /** Descend into a page/folder container. */
  onOpenContainer: (node: FileManagerNode) => void;
  /** Open a file for preview. */
  onOpenFile: (node: FileManagerNode) => void;
  actions: FileNodeActions;
  dnd: FileNodeDndProps;
}

export function FileManagerPane(props: FileManagerPaneProps) {
  const { t } = useTranslation();
  const { selection } = props;

  const openNode = useCallback(
    (node: FileManagerNode) => {
      if (isContainer(node)) props.onOpenContainer(node);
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
      if (!modifiers.ctrl && !modifiers.shift && !modifiers.meta && !isContainer(node)) {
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
            {t("Nothing here yet")}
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
    actions: props.actions,
    dnd: props.dnd,
  };

  return props.viewMode === "grid" ? (
    <FileGridView {...viewProps} onColumnsChange={props.onColumnsChange} />
  ) : (
    <FileListView {...viewProps} />
  );
}
