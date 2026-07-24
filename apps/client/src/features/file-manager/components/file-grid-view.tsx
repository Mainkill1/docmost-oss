/**
 * Grid view — row-virtualized tile grid. Each virtual row packs `columns`
 * tiles; column count derives from container width so it stays responsive and
 * cheap for large collections. Tiles are draggable (move); folder tiles are
 * drop targets and carry a right-click / ⋯ action menu. Reports its column
 * count up so keyboard up/down hops a full row.
 */

import { useEffect, useRef, useState } from "react";
import { ActionIcon, Box, Menu, Stack, Text } from "@mantine/core";
import { IconDots } from "@tabler/icons-react";
import { useElementSize } from "@mantine/hooks";
import { useVirtualizer } from "@tanstack/react-virtual";
import { formatBytes } from "@/lib";
import { FileIcon } from "./file-icon";
import { FileNodeMenuItems } from "./file-node-menu";
import type { FileNodeActions, FileNodeDndProps, FileViewProps } from "./file-view-props";
import { useFileNodeDnd } from "../hooks/use-file-node-dnd";
import type { SelectionModel } from "../hooks/use-selection-model";
import { isFile, isFolder, type FileManagerNode } from "../types/file-manager.types";

const TILE_MIN_WIDTH = 150;
const TILE_HEIGHT = 132;
const GAP = 12;

interface TileProps {
  node: FileManagerNode;
  selection: SelectionModel;
  actions: FileNodeActions;
  dnd: FileNodeDndProps;
  onOpen: (node: FileManagerNode) => void;
  onNodeClick: FileViewProps["onNodeClick"];
}

function FileGridTile({ node, selection, actions, dnd, onOpen, onNodeClick }: TileProps) {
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

  const subLabel = isFile(node)
    ? formatBytes(node.sizeBytes)
    : isFolder(node)
      ? `${node.fileCount} files`
      : "";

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
        onClick={(e) =>
          onNodeClick(node, { ctrl: e.ctrlKey, shift: e.shiftKey, meta: e.metaKey })
        }
        onDoubleClick={() => onOpen(node)}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuOpened(true);
        }}
        style={{
          position: "relative",
          height: TILE_HEIGHT,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          padding: 8,
          cursor: "pointer",
          userSelect: "none",
          borderRadius: 8,
          opacity: isDragging ? 0.5 : 1,
          backgroundColor: isOver
            ? "var(--mantine-color-blue-light)"
            : selected
              ? "var(--mantine-color-blue-light)"
              : active
                ? "var(--mantine-color-default-hover)"
                : "var(--mantine-color-body)",
          boxShadow: isOver
            ? "inset 0 0 0 2px var(--mantine-color-blue-5)"
            : active
              ? "inset 0 0 0 1px var(--mantine-color-blue-4)"
              : "inset 0 0 0 1px var(--mantine-color-default-border)",
        }}
      >
        <Menu.Target>
          <ActionIcon
            variant="subtle"
            color="gray"
            size="sm"
            aria-label="Actions"
            style={{ position: "absolute", top: 4, right: 4 }}
            onClick={(e) => e.stopPropagation()}
          >
            <IconDots size={16} />
          </ActionIcon>
        </Menu.Target>
        <FileIcon node={node} size={40} />
        <Stack gap={2} align="center" style={{ minWidth: 0, width: "100%" }}>
          <Text size="xs" ta="center" lineClamp={2} style={{ width: "100%" }}>
            {node.name}
          </Text>
          <Text size="10px" c="dimmed">
            {subLabel}
          </Text>
        </Stack>
      </div>
      <Menu.Dropdown>
        <FileNodeMenuItems node={node} actions={actions} />
      </Menu.Dropdown>
    </Menu>
  );
}

export function FileGridView({
  nodes,
  selection,
  onOpen,
  onNodeClick,
  onKeyDown,
  onColumnsChange,
  actions,
  dnd,
}: FileViewProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const { ref: sizeRef, width } = useElementSize();

  const columns = Math.max(1, Math.floor((width + GAP) / (TILE_MIN_WIDTH + GAP)));
  const rowCount = Math.ceil(nodes.length / columns);

  useEffect(() => {
    onColumnsChange?.(columns);
  }, [columns, onColumnsChange]);

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => TILE_HEIGHT + GAP,
    overscan: 6,
  });

  return (
    <Box
      ref={(node: HTMLDivElement | null) => {
        parentRef.current = node;
        sizeRef(node);
      }}
      tabIndex={0}
      onKeyDown={onKeyDown}
      style={{ height: "100%", overflow: "auto", outline: "none", padding: GAP }}
    >
      <div
        style={{
          height: virtualizer.getTotalSize(),
          width: "100%",
          position: "relative",
        }}
      >
        {virtualizer.getVirtualItems().map((vRow) => {
          const startIdx = vRow.index * columns;
          const rowNodes = nodes.slice(startIdx, startIdx + columns);
          return (
            <div
              key={vRow.key}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: vRow.size,
                transform: `translateY(${vRow.start}px)`,
                display: "grid",
                gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                gap: GAP,
              }}
            >
              {rowNodes.map((node) => (
                <FileGridTile
                  key={node.id}
                  node={node}
                  selection={selection}
                  actions={actions}
                  dnd={dnd}
                  onOpen={onOpen}
                  onNodeClick={onNodeClick}
                />
              ))}
            </div>
          );
        })}
      </div>
    </Box>
  );
}
