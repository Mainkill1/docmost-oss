import {
  getFieldDescriptor,
} from "@/features/base/registry/field-registry";
import type {
  BaseCellValue,
  IBaseChoice,
  IBaseProperty,
  IBaseRow,
  IBaseView,
} from "@/features/base/types/base.types";
import { NO_VALUE_LANE } from "./kanban-dnd";

/**
 * Pure (React-free) kanban grouping model.
 *
 * Everything here is a plain function of the frozen contract shapes so the view
 * component stays thin and the grouping/ordering rules are unit-testable in
 * isolation. No cell materialisation beyond the group key + the resolved lane
 * buckets — the row objects themselves are shared by reference (low memory: we
 * never clone rows, only partition references into lanes).
 */

/** Property types eligible to be the kanban group-by (lane) property. */
export const GROUPABLE_TYPES = new Set(["select", "status"]);

export function isGroupableProperty(p: IBaseProperty): boolean {
  return GROUPABLE_TYPES.has(p.type);
}

export function groupableProperties(props: IBaseProperty[]): IBaseProperty[] {
  return props.filter(isGroupableProperty);
}

/** Read a cell's raw value, honouring system accessors for completeness. */
export function readCellValue(
  property: IBaseProperty,
  row: IBaseRow,
): BaseCellValue {
  const desc = getFieldDescriptor(property.type);
  if (desc.systemAccessor) return desc.systemAccessor(row);
  return row.cells[property.id] ?? null;
}

/**
 * Coerce a select/status group cell to a single choice id. Choice cells store a
 * choice id string; we defensively unwrap a singleton array and treat empty /
 * absent as "no value".
 */
export function groupKeyOf(
  property: IBaseProperty,
  row: IBaseRow,
): string | null {
  const v = row.cells[property.id];
  if (v == null) return null;
  if (Array.isArray(v)) return typeof v[0] === "string" ? v[0] : null;
  if (typeof v === "string") return v === "" ? null : v;
  return null;
}

export interface OrderedChoice {
  choice: IBaseChoice;
  hidden: boolean;
}

/**
 * Resolve the full ordered choice list for the group property, applying (in
 * priority order): the view's `config.choiceOrder`, then the property's
 * `typeOptions.choiceOrder`, then the declared choice order. Choices missing
 * from the order array are appended (stable) so a newly-added choice always
 * surfaces. `hidden` reflects `config.hiddenChoiceIds`.
 */
export function resolveOrderedChoices(
  property: IBaseProperty,
  view: IBaseView,
): OrderedChoice[] {
  const choices = property.typeOptions?.choices ?? [];
  const byId = new Map(choices.map((c) => [c.id, c]));
  const order =
    view.config.choiceOrder ?? property.typeOptions?.choiceOrder ?? [];
  const hiddenIds = new Set(view.config.hiddenChoiceIds ?? []);

  const seen = new Set<string>();
  const ordered: IBaseChoice[] = [];
  for (const id of order) {
    const c = byId.get(id);
    if (c && !seen.has(id)) {
      ordered.push(c);
      seen.add(id);
    }
  }
  for (const c of choices) {
    if (!seen.has(c.id)) {
      ordered.push(c);
      seen.add(c.id);
    }
  }

  return ordered.map((choice) => ({
    choice,
    hidden: hiddenIds.has(choice.id),
  }));
}

/** The full ordered list of choice ids (visible + hidden), for persistence. */
export function fullChoiceOrder(ordered: OrderedChoice[]): string[] {
  return ordered.map((o) => o.choice.id);
}

export interface Lane {
  /** choice id, or NO_VALUE_LANE for the synthetic ungrouped lane. */
  key: string;
  choice?: IBaseChoice;
  isNoValue: boolean;
  rows: IBaseRow[];
}

/**
 * Partition rows into lanes for the visible choices plus a trailing synthetic
 * "No value" lane. A row whose group value matches a *hidden* choice is dropped
 * from the board (its lane isn't rendered); a row with no value or an unknown /
 * stale choice id falls into the No value lane.
 */
export function buildLanes(
  property: IBaseProperty,
  ordered: OrderedChoice[],
  rows: IBaseRow[],
): { lanes: Lane[]; noValue: Lane } {
  const visible = ordered.filter((o) => !o.hidden);
  const laneByKey = new Map<string, Lane>();

  const lanes: Lane[] = visible.map((o) => {
    const lane: Lane = {
      key: o.choice.id,
      choice: o.choice,
      isNoValue: false,
      rows: [],
    };
    laneByKey.set(o.choice.id, lane);
    return lane;
  });

  // ids that exist as a choice at all (visible or hidden) — used to detect
  // stale/unknown values which belong in No value.
  const knownChoiceIds = new Set(ordered.map((o) => o.choice.id));
  const hiddenChoiceIds = new Set(
    ordered.filter((o) => o.hidden).map((o) => o.choice.id),
  );

  const noValue: Lane = {
    key: NO_VALUE_LANE,
    isNoValue: true,
    rows: [],
  };

  for (const row of rows) {
    const key = groupKeyOf(property, row);
    if (key != null && hiddenChoiceIds.has(key)) continue; // hidden lane
    const lane = key != null && knownChoiceIds.has(key)
      ? laneByKey.get(key)
      : undefined;
    if (lane) lane.rows.push(row);
    else noValue.rows.push(row);
  }

  return { lanes, noValue };
}
