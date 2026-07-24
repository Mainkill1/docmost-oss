import type { TFunction } from "i18next";
import type {
  DateFilterValue,
  DateRangeDir,
  DateRangeUnit,
  FilterCondition,
  FilterGroup,
  FilterNode,
  FilterOperator,
  IBaseProperty,
  RelativeDateAnchor,
} from "@/features/base/types/base.types";
import { getFieldDescriptor } from "@/features/base/registry/field-registry";

/**
 * Bases — pure helpers for the filter builder (Work Unit G).
 *
 * No React / no i18n side-effects: label maps expose i18n *keys* that callers
 * translate with their own `t`. Tree editing is done by immutable subtree
 * replacement (the builder composes recursively and bubbles new subtrees up),
 * so no path-index arithmetic is needed here.
 */

// ---------------------------------------------------------------------------
// Node type guards + constructors
// ---------------------------------------------------------------------------

export function isFilterGroup(node: FilterNode): node is FilterGroup {
  return (
    typeof node === "object" &&
    node !== null &&
    "children" in node &&
    Array.isArray((node as FilterGroup).children)
  );
}

export function isFilterCondition(node: FilterNode): node is FilterCondition {
  return !isFilterGroup(node);
}

/** A fresh, empty root group (semantically "no filter" — matches all rows). */
export function emptyRootGroup(): FilterGroup {
  return { op: "and", children: [] };
}

/** Coerce any incoming filter node into a root *group* the builder can edit. */
export function toRootGroup(node: FilterNode | undefined | null): FilterGroup {
  if (!node) return emptyRootGroup();
  if (isFilterGroup(node)) return node;
  return { op: "and", children: [node] };
}

/** First operator a property advertises (fallback to `eq`). */
export function defaultOperator(property: IBaseProperty): FilterOperator {
  const ops = getFieldDescriptor(property.type).supportedOperators;
  return ops[0] ?? "eq";
}

/** A new leaf condition seeded on `property` with its default operator. */
export function newCondition(property: IBaseProperty): FilterCondition {
  return { propertyId: property.id, op: defaultOperator(property), value: undefined };
}

// ---------------------------------------------------------------------------
// Operator value-arity
// ---------------------------------------------------------------------------

const NO_VALUE_OPS: ReadonlySet<FilterOperator> = new Set<FilterOperator>([
  "isEmpty",
  "isNotEmpty",
]);

const ARRAY_VALUE_OPS: ReadonlySet<FilterOperator> = new Set<FilterOperator>([
  "any",
  "none",
  "all",
]);

/** Operators that take no value input at all (emptiness checks). */
export function opTakesNoValue(op: FilterOperator): boolean {
  return NO_VALUE_OPS.has(op);
}

/** Operators whose value is a set/array (multi-select membership). */
export function opTakesArrayValue(op: FilterOperator): boolean {
  return ARRAY_VALUE_OPS.has(op);
}

// ---------------------------------------------------------------------------
// Counting (badge affordances)
// ---------------------------------------------------------------------------

/** Number of leaf conditions anywhere in the tree. */
export function countConditions(node: FilterNode | undefined | null): number {
  if (!node) return 0;
  if (isFilterCondition(node)) return 1;
  return node.children.reduce((n, c) => n + countConditions(c), 0);
}

// ---------------------------------------------------------------------------
// Date filter value defaults
// ---------------------------------------------------------------------------

export const RELATIVE_ANCHORS: RelativeDateAnchor[] = [
  "today",
  "tomorrow",
  "yesterday",
  "oneWeekAgo",
  "oneWeekFromNow",
  "oneMonthAgo",
  "oneMonthFromNow",
];

export const RANGE_DIRS: DateRangeDir[] = ["past", "this", "next"];
export const RANGE_UNITS: DateRangeUnit[] = ["week", "month", "year"];

export type DateFilterMode = DateFilterValue["mode"];

/** A sensible default `DateFilterValue` when switching into `mode`. */
export function defaultDateValue(mode: DateFilterMode): DateFilterValue {
  switch (mode) {
    case "exact":
      return { mode: "exact", date: new Date().toISOString().slice(0, 10) };
    case "relative":
      return { mode: "relative", anchor: "today" };
    case "range":
      return { mode: "range", dir: "this", unit: "week" };
  }
}

/** Narrow an unknown condition value to a `DateFilterValue` (or undefined). */
export function asDateFilterValue(value: unknown): DateFilterValue | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const mode = (value as { mode?: unknown }).mode;
  if (mode === "exact" || mode === "relative" || mode === "range") {
    return value as DateFilterValue;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// i18n key maps (translate at call site)
// ---------------------------------------------------------------------------

export const OPERATOR_LABEL_KEY: Record<FilterOperator, string> = {
  eq: "is",
  neq: "is not",
  gt: "greater than",
  gte: "greater than or equal",
  lt: "less than",
  lte: "less than or equal",
  contains: "contains",
  ncontains: "does not contain",
  startsWith: "starts with",
  endsWith: "ends with",
  isEmpty: "is empty",
  isNotEmpty: "is not empty",
  before: "before",
  after: "after",
  onOrBefore: "on or before",
  onOrAfter: "on or after",
  any: "is any of",
  none: "is none of",
  all: "is all of",
  isWithin: "is within",
};

export const ANCHOR_LABEL_KEY: Record<RelativeDateAnchor, string> = {
  today: "Today",
  tomorrow: "Tomorrow",
  yesterday: "Yesterday",
  oneWeekAgo: "One week ago",
  oneWeekFromNow: "One week from now",
  oneMonthAgo: "One month ago",
  oneMonthFromNow: "One month from now",
};

export const RANGE_DIR_LABEL_KEY: Record<DateRangeDir, string> = {
  past: "Past",
  this: "This",
  next: "Next",
};

export const RANGE_UNIT_LABEL_KEY: Record<DateRangeUnit, string> = {
  week: "week",
  month: "month",
  year: "year",
};

export function operatorLabel(op: FilterOperator, t: TFunction): string {
  return t(OPERATOR_LABEL_KEY[op] ?? op);
}
