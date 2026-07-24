/**
 * Grid view — row-virtualized tile grid. Each virtual row packs `columns`
 * tiles; column count derives from container width so it stays responsive and
 * cheap for large collections. Reports its column count up so keyboard up/down
 * hops a full row.
 */

import { useEffect, useRef } from "react";
import { Box, Stack, Text } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { useVirtualizer } from "@tanstack/react-virtual";
import { formatBytes } from "@/lib";
import { FileIcon } from "./file-icon";
import type { FileViewProps } from "./file-view-props";
import { isFile } from "../types/file-manager.types";

const TILE_MIN_WIDTH = 150;
const TILE_HEIGHT = 132;
const GAP = 12;

export function FileGridView({
  nodes,
  selection,
  onOpen,
  onNodeClick,
  onKeyDown,
  onColumnsChange,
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
      ref={(el: HTMLDivElement | null) => {
        parentRef.current = el;
        sizeRef(el);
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
              {rowNodes.map((node) => {
                const active = selection.activeId === node.id;
                const selected = selection.isSelected(node.id);
                return (
                  <div
                    key={node.id}
                    onClick={(e) =>
                      onNodeClick(node, {
                        ctrl: e.ctrlKey,
                        shift: e.shiftKey,
                        meta: e.metaKey,
                      })
                    }
                    onDoubleClick={() => onOpen(node)}
                    style={{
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
                      backgroundColor: selected
                        ? "var(--mantine-color-blue-light)"
                        : active
                          ? "var(--mantine-color-default-hover)"
                          : "var(--mantine-color-body)",
                      boxShadow: active
                        ? "inset 0 0 0 1px var(--mantine-color-blue-4)"
                        : "inset 0 0 0 1px var(--mantine-color-default-border)",
                    }}
                  >
                    <FileIcon node={node} size={40} />
                    <Stack gap={2} align="center" style={{ minWidth: 0, width: "100%" }}>
                      <Text size="xs" ta="center" lineClamp={2} style={{ width: "100%" }}>
                        {node.name}
                      </Text>
                      <Text size="10px" c="dimmed">
                        {isFile(node) ? formatBytes(node.sizeBytes) : `${node.fileCount} items`}
                      </Text>
                    </Stack>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </Box>
  );
}
