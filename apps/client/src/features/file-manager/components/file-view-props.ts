/**
 * Shared prop contract for pane renderers (list, grid, and future views).
 * Views OWN their virtualization; the pane feeds them the resolved node list,
 * the selection model, and interaction callbacks only. Additive-only.
 */

import type { KeyboardEvent } from "react";
import type { SelectionModel } from "../hooks/use-selection-model";
import type { FileManagerNode } from "../types/file-manager.types";

export interface FileViewProps {
  nodes: FileManagerNode[];
  selection: SelectionModel;
  /** Activate a node: descend folder / open file preview. */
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
}
