/**
 * ============================================================================
 * Keyboard navigation  (framework — implemented; grid geometry partial)
 * ----------------------------------------------------------------------------
 * Turns key events on the pane into selection-model + navigation intents.
 * Attach the returned `onKeyDown` to the scrollable pane (tabIndex=0).
 *
 *   ArrowUp/Down      move active by one row
 *   ArrowLeft/Right   move active by one column (grid) / collapse-open (list)
 *   Shift + arrows    extend range selection
 *   Home / End        jump to first / last
 *   Enter             open the active node (folder descend / file preview)
 *   Space             toggle active selection
 *   Ctrl/Cmd + A      select all
 *   Delete/Backspace  request delete of the selection
 *   Escape            clear selection
 *
 * `columns` lets grid views map up/down to a full row hop. For lists pass 1.
 * ============================================================================
 */

import { useCallback } from "react";
import type { KeyboardEvent } from "react";
import type { SelectionModel } from "./use-selection-model";

export interface KeyboardNavOptions {
  orderedIds: string[];
  selection: SelectionModel;
  /** Grid column count for row math; 1 for list view. */
  columns: number;
  onOpen?: (id: string) => void;
  onDeleteRequest?: (ids: string[]) => void;
}

export function useFileManagerKeyboard(options: KeyboardNavOptions) {
  const { orderedIds, selection, columns, onOpen, onDeleteRequest } = options;

  const move = useCallback(
    (delta: number, extend: boolean) => {
      if (!orderedIds.length) return;
      const curIdx = selection.activeId
        ? orderedIds.indexOf(selection.activeId)
        : -1;
      const nextIdx = Math.max(
        0,
        Math.min(orderedIds.length - 1, curIdx < 0 ? 0 : curIdx + delta),
      );
      const nextId = orderedIds[nextIdx];
      if (!nextId) return;
      if (extend) selection.select(nextId, { shift: true });
      else selection.selectOnly(nextId);
    },
    [orderedIds, selection],
  );

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLElement>) => {
      const meta = e.ctrlKey || e.metaKey;

      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          move(columns, e.shiftKey);
          break;
        case "ArrowUp":
          e.preventDefault();
          move(-columns, e.shiftKey);
          break;
        case "ArrowRight":
          e.preventDefault();
          move(1, e.shiftKey);
          break;
        case "ArrowLeft":
          e.preventDefault();
          move(-1, e.shiftKey);
          break;
        case "Home":
          e.preventDefault();
          if (orderedIds[0]) selection.selectOnly(orderedIds[0]);
          break;
        case "End":
          e.preventDefault();
          if (orderedIds.length)
            selection.selectOnly(orderedIds[orderedIds.length - 1]);
          break;
        case "Enter":
          if (selection.activeId) {
            e.preventDefault();
            onOpen?.(selection.activeId);
          }
          break;
        case " ":
          if (selection.activeId) {
            e.preventDefault();
            selection.toggle(selection.activeId);
          }
          break;
        case "a":
        case "A":
          if (meta) {
            e.preventDefault();
            selection.selectAll();
          }
          break;
        case "Delete":
        case "Backspace":
          if (selection.count > 0) {
            e.preventDefault();
            onDeleteRequest?.(Array.from(selection.selected));
          }
          break;
        case "Escape":
          e.preventDefault();
          selection.clear();
          break;
        default:
          break;
      }
    },
    [columns, move, onDeleteRequest, onOpen, orderedIds, selection],
  );

  return { onKeyDown };
}
