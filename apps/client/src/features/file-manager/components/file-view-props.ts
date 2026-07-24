/**
 * Shared prop contract for pane renderers (list, grid, and future views).
 * Views OWN their virtualization; the pane feeds them the resolved node list,
 * the selection model, interaction callbacks, per-node actions, and DnD wiring.
 * Additive-only.
 */

import type { KeyboardEvent } from "react";
import type { SelectionModel } from "../hooks/use-selection-model";
import type { FileManagerNode, FileNode } from "../types/file-manager.types";

/** Per-node actions surfaced via the ⋯ / right-click menu. */
export interface FileNodeActions {
  onDownload?: (node: FileNode) => void;
  onCopyLink?: (node: FileNode) => void;
  onRename?: (node: FileManagerNode) => void;
  onMove?: (node: FileManagerNode) => void;
  onDelete?: (node: FileManagerNode) => void;
  /** Management affordances (rename/move/delete) are shown only when true. */
  canManage: boolean;
}

/** Drag-and-drop wiring passed down to the item renderers. */
export interface FileNodeDndProps {
  enabled: boolean;
  onDropMove: (draggedNodeId: string, targetFolderId: string) => void;
}

export interface FileViewProps {
  nodes: FileManagerNode[];
  selection: SelectionModel;
  /** Activate a node: descend page/folder / open file preview. */
  onOpen: (node: FileManagerNode) => void;
  /** Row/cell click with modifier keys already extracted. */
  onNodeClick: (
    node: FileManagerNode,
    modifiers: { ctrl?: boolean; shift?: boolean; meta?: boolean },
  ) => void;
  /** Keyboard handler from useFileManagerKeyboard, bound to the scroll parent. */
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  /** Report the effective grid column count back up (grid only). */
  onColumnsChange?: (columns: number) => void;
  /** Per-node menu actions. */
  actions: FileNodeActions;
  /** Drag-and-drop move wiring. */
  dnd: FileNodeDndProps;
}
