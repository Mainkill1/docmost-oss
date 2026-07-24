/**
 * ============================================================================
 * useFileNodeDnd — pragmatic-drag-and-drop wiring for one browser node.
 * ----------------------------------------------------------------------------
 * Every node is draggable; folder nodes are also drop targets (drop a file or
 * folder onto a folder to move it in). The drag payload carries only the
 * dragged node id — the shell expands it to the whole selection if the dragged
 * node is selected. Registration keys on the resolved element (state, not a raw
 * ref) so it re-binds correctly as virtualized rows mount/unmount.
 * ============================================================================
 */

import { useEffect, useState } from "react";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import {
  draggable,
  dropTargetForElements,
} from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { isFolder, type FileManagerNode } from "../types/file-manager.types";

export const FILE_NODE_DRAG_TYPE = "file-manager-node";

export interface UseFileNodeDndParams {
  element: HTMLElement | null;
  node: FileManagerNode;
  enabled: boolean;
  /** Move `draggedNodeId` into this folder node. */
  onDropMove: (draggedNodeId: string, targetFolderId: string) => void;
}

export function useFileNodeDnd({
  element,
  node,
  enabled,
  onDropMove,
}: UseFileNodeDndParams) {
  const [isDragging, setIsDragging] = useState(false);
  const [isOver, setIsOver] = useState(false);

  useEffect(() => {
    if (!element || !enabled) return;
    const folderTarget = isFolder(node) && !!node.folder ? node.folder.id : null;

    const cleanups = [
      draggable({
        element,
        getInitialData: () => ({ type: FILE_NODE_DRAG_TYPE, nodeId: node.id }),
        onDragStart: () => setIsDragging(true),
        onDrop: () => setIsDragging(false),
      }),
    ];

    if (folderTarget) {
      cleanups.push(
        dropTargetForElements({
          element,
          canDrop: ({ source }) =>
            source.data.type === FILE_NODE_DRAG_TYPE &&
            source.data.nodeId !== node.id,
          onDragEnter: () => setIsOver(true),
          onDragLeave: () => setIsOver(false),
          onDrop: ({ source }) => {
            setIsOver(false);
            const draggedId = source.data.nodeId;
            if (typeof draggedId === "string") onDropMove(draggedId, folderTarget);
          },
        }),
      );
    }

    return combine(...cleanups);
  }, [element, enabled, node, onDropMove]);

  return { isDragging, isOver };
}
