/**
 * List view — virtualized rows (@tanstack/react-virtual).
 * Handles thousands of files without rendering them all. Columns: icon+name,
 * size, modified. Selection/active styling is driven by the shared model.
 */

import { useRef } from "react";
import { Box, Group, Text } from "@mantine/core";
import { useVirtualizer } from "@tanstack/react-virtual";
import { formatBytes } from "@/lib";
import { FileIcon } from "./file-icon";
import type { FileViewProps } from "./file-view-props";
import { isFile } from "../types/file-manager.types";

const ROW_HEIGHT = 44;

export function FileListView({
  nodes,
  selection,
  onOpen,
  onNodeClick,
  onKeyDown,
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
          const active = selection.activeId === node.id;
          const selected = selection.isSelected(node.id);
          return (
            <div
              key={node.id}
              data-index={vItem.index}
              onClick={(e) =>
                onNodeClick(node, {
                  ctrl: e.ctrlKey,
                  shift: e.shiftKey,
                  meta: e.metaKey,
                })
              }
              onDoubleClick={() => onOpen(node)}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: vItem.size,
                transform: `translateY(${vItem.start}px)`,
                display: "flex",
                alignItems: "center",
                paddingInline: 12,
                cursor: "pointer",
                userSelect: "none",
                borderRadius: 6,
                backgroundColor: selected
                  ? "var(--mantine-color-blue-light)"
                  : active
                    ? "var(--mantine-color-default-hover)"
                    : "transparent",
                boxShadow: active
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
                <Text size="xs" c="dimmed" w={150} ta="right" truncate>
                  {node.updatedAt
                    ? new Date(node.updatedAt).toLocaleDateString()
                    : ""}
                </Text>
              </Group>
            </div>
          );
        })}
      </div>
    </Box>
  );
}
