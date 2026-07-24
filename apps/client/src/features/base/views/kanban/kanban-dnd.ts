import type { Edge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge";

/**
 * Drag-and-drop payload shapes for the kanban board (Unit E).
 *
 * Two independent drag flavours share the pragmatic-drag-and-drop element
 * adapter, disambiguated by `kind`:
 *  - `card`  — a row card dragged between lanes; dropping WRITES the group
 *              property cell to the destination lane's choice.
 *  - `lane`  — a lane header dragged to reorder columns; dropping patches the
 *              view's `config.choiceOrder`.
 *
 * A per-board `contextId` symbol scopes drops so two kanban boards mounted on
 * one screen (embedded bases) never accept each other's drags.
 */

export const KANBAN_CARD = "kanban-card" as const;
export const KANBAN_LANE = "kanban-lane" as const;

/** Sentinel `laneChoiceId` for the synthetic "No value" lane (no choice). */
export const NO_VALUE_LANE = "__no_value__" as const;

/** Base index signatures so payloads satisfy pragmatic-dnd's
 *  `Record<string | symbol, unknown>` (a union index needs two signatures). */
interface DndRecord {
  [key: string]: unknown;
  [key: symbol]: unknown;
}

export interface CardDragData extends DndRecord {
  kind: typeof KANBAN_CARD;
  contextId: symbol;
  rowId: string;
  /** the lane the card started in (choice id, or NO_VALUE_LANE). */
  fromLane: string;
}

export interface LaneDragData extends DndRecord {
  kind: typeof KANBAN_LANE;
  contextId: symbol;
  /** choice id of the lane being dragged (never NO_VALUE_LANE — it is fixed). */
  choiceId: string;
}

export interface CardDropTargetData extends DndRecord {
  kind: typeof KANBAN_CARD;
  contextId: symbol;
  /** destination lane: a choice id, or NO_VALUE_LANE for the synthetic lane. */
  laneChoiceId: string;
}

export interface LaneDropTargetData extends DndRecord {
  kind: typeof KANBAN_LANE;
  contextId: symbol;
  choiceId: string;
}

export function isCardDragData(
  data: Record<string, unknown>,
): data is CardDragData {
  return data.kind === KANBAN_CARD && typeof data.rowId === "string";
}

export function isLaneDragData(
  data: Record<string, unknown>,
): data is LaneDragData {
  return data.kind === KANBAN_LANE && typeof data.choiceId === "string";
}

export type { Edge };
