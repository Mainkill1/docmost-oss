/**
 * List view — virtualized rows (@tanstack/react-virtual).
 * Handles thousands of nodes without rendering them all. Each row is draggable
 * (move), a folder row is a drop target, and carries a right-click / ⋯ action
 * menu. Selection/active styling is driven by the shared model.
 */

import { useRef, useState } from "react";
import { ActionIcon, Box, Group, Menu, Text } from "@mantine/core";
import { IconDots } from "@tabler/icons-react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { formatBytes } from "@/lib";
import { FileIcon } from "./file-icon";
import { FileNodeMenuItems } from "./file-node-menu";
import type { FileNodeActions, FileNodeDndProps, FileViewProps } from "./file-view-props";
import { useFileNodeDnd } from "../hooks/use-file-node-dnd";
import type { SelectionModel } from "../hooks/use-selection-model";
import { isFile, type FileManagerNode } from "../types/file-manager.types";

const ROW_HEIGHT = 44;

interface RowProps {
  node: FileManagerNode;
  top: number;
  height: number;
  selection: SelectionModel;
  actions: FileNodeActions;
  dnd: FileNodeDndProps;
  onOpen: (node: FileManagerNode) => void;
  onNodeClick: FileViewProps["onNodeClick"];
}

function FileListRow({
  node,
  top,
  height,
  selection,
  actions,
  dnd,
  onOpen,
  onNodeClick,
}: RowProps) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [menuOpened, setMenuOpened] = useState(false);
  const { isDragging, isOver } = useFileNodeDnd({
    element: el,
    node,
    enabled: dnd.enabled,
    onDropMove: dnd.onDropMove,
  });

  const active = selection.activeId === node.id;
  const selected = selection.isSelected(node.id);

  return (
    <Menu
      opened={menuOpened}
      onChange={setMenuOpened}
      position="bottom-end"
      withinPortal
      shadow="md"
      width={190}
    >
      <div
        ref={setEl}
        data-index={node.id}
        onClick={(e) =>
          onNodeClick(node, { ctrl: e.ctrlKey, shift: e.shiftKey, meta: e.metaKey })
        }
        onDoubleClick={() => onOpen(node)}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuOpened(true);
        }}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height,
          transform: `translateY(${top}px)`,
          display: "flex",
          alignItems: "center",
          paddingInline: 12,
          cursor: "pointer",
          userSelect: "none",
          borderRadius: 6,
          opacity: isDragging ? 0.5 : 1,
          backgroundColor: isOver
            ? "var(--mantine-color-blue-light)"
            : selected
              ? "var(--mantine-color-blue-light)"
              : active
                ? "var(--mantine-color-default-hover)"
                : "transparent",
          boxShadow: isOver
            ? "inset 0 0 0 2px var(--mantine-color-blue-5)"
            : active
              ? "inset 0 0 0 1px var(--mantine-color-blue-4)"
              : "none",
        }}
      >
        <Group gap="sm" wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
          <FileIcon node={node} />
          <Text size="sm" truncate style={{ flex: 1, minWidth: 0 }}>
            {node.name}
          </Text>
          <Text size="xs" c="dimmed" w={90} ta="right">
            {isFile(node) ? formatBytes(node.sizeBytes) : ""}
          </Text>
          <Text size="xs" c="dimmed" w={140} ta="right" truncate>
            {node.updatedAt ? new Date(node.updatedAt).toLocaleDateString() : ""}
          </Text>
          <Menu.Target>
            <ActionIcon
              variant="subtle"
              color="gray"
              size="sm"
              aria-label="Actions"
              onClick={(e) => e.stopPropagation()}
            >
              <IconDots size={16} />
            </ActionIcon>
          </Menu.Target>
        </Group>
      </div>
      <Menu.Dropdown>
        <FileNodeMenuItems node={node} actions={actions} />
      </Menu.Dropdown>
    </Menu>
  );
}

export function FileListView({
  nodes,
  selection,
  onOpen,
  onNodeClick,
  onKeyDown,
  actions,
  dnd,
}: FileViewProps) {
  const parentRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: nodes.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  return (
    <Box
      ref={parentRef}
      tabIndex={0}
      onKeyDown={onKeyDown}
      style={{
        height: "100%",
        overflow: "auto",
        outline: "none",
        position: "relative",
      }}
    >
      <div
        style={{
          height: virtualizer.getTotalSize(),
          width: "100%",
          position: "relative",
        }}
      >
        {virtualizer.getVirtualItems().map((vItem) => {
          const node = nodes[vItem.index];
          if (!node) return null;
          return (
            <FileListRow
              key={node.id}
              node={node}
              top={vItem.start}
              height={vItem.size}
              selection={selection}
              actions={actions}
              dnd={dnd}
              onOpen={onOpen}
              onNodeClick={onNodeClick}
            />
          );
        })}
      </div>
    </Box>
  );
}
