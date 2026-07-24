/**
 * Rich-field shared helpers (Unit F2).
 *
 * Small, dependency-light utilities shared by the choice/date/person/page/file/
 * formula field descriptors. No product source consulted — built against the
 * frozen wire contract (base.types.ts) and registry (field-registry.ts) only.
 */

import type {
  BaseCellValue,
  BasePropertyType,
  IBaseChoice,
} from "@/features/base/types/base.types";
import type { ResultType } from "@docmost/base-formula/client";

// ---------------------------------------------------------------------------
// Ids
// ---------------------------------------------------------------------------

/** Short, stable, collision-resistant id for a new choice (not a UUID). */
export function shortId(prefix = "c"): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const time = Date.now().toString(36).slice(-4);
  return `${prefix}${time}${rand}`;
}

// ---------------------------------------------------------------------------
// Choice colors (Mantine palette names stored on IBaseChoice.color)
// ---------------------------------------------------------------------------

/** Selectable choice colors — Mantine theme color names. */
export const CHOICE_COLORS: readonly string[] = [
  "gray",
  "red",
  "pink",
  "grape",
  "violet",
  "indigo",
  "blue",
  "cyan",
  "teal",
  "green",
  "lime",
  "yellow",
  "orange",
];

/** Deterministically pick a color for a new choice from its position/name. */
export function pickChoiceColor(seed: number): string {
  return CHOICE_COLORS[Math.abs(seed) % CHOICE_COLORS.length];
}

// ---------------------------------------------------------------------------
// Choice ordering (choiceOrder is a stable id list layered over choices[])
// ---------------------------------------------------------------------------

/** Return choices ordered by `choiceOrder`, appending any not listed. */
export function orderedChoices(
  choices: IBaseChoice[] | undefined,
  order: string[] | undefined,
): IBaseChoice[] {
  const list = choices ?? [];
  if (!order || order.length === 0) return list;
  const byId = new Map(list.map((c) => [c.id, c]));
  const out: IBaseChoice[] = [];
  for (const id of order) {
    const c = byId.get(id);
    if (c) {
      out.push(c);
      byId.delete(id);
    }
  }
  // Append any choices missing from the order list (defensive).
  for (const c of byId.values()) out.push(c);
  return out;
}

/** Look up a choice by id within a property's choices. */
export function findChoice(
  choices: IBaseChoice[] | undefined,
  id: string | null | undefined,
): IBaseChoice | undefined {
  if (!id) return undefined;
  return (choices ?? []).find((c) => c.id === id);
}

// ---------------------------------------------------------------------------
// Cell value coercion (defensive — cells are untyped JSONB on the wire)
// ---------------------------------------------------------------------------

/** Coerce a cell value to a single string id (or null). */
export function asId(value: BaseCellValue): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

/** Coerce a cell value to an array of string ids. */
export function asIdArray(value: BaseCellValue): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string");
  if (typeof value === "string" && value.length > 0) return [value];
  return [];
}

/** Is a cell value "empty" for isEmpty/isNotEmpty purposes? */
export function isCellEmpty(value: BaseCellValue): boolean {
  if (value == null) return true;
  if (typeof value === "string") return value.length === 0;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.keys(value).length === 0;
  return false;
}

// ---------------------------------------------------------------------------
// File cell shape (attachment metadata embedded in the cell)
// ---------------------------------------------------------------------------

/**
 * File cells store attachment metadata inline. There is no attachment side-table
 * in `references` (only users + pages), so a file cell carries the minimum needed
 * to render + link a chip without an N+1 fetch. Shape: `{ files: BaseFileRef[] }`.
 */
export interface BaseFileRef {
  id: string;
  name: string;
  /** attachment file path (used to build the download URL). */
  path?: string;
  mime?: string;
  ext?: string;
  size?: number;
}

/** Read a file cell's ref array defensively. */
export function asFileRefs(value: BaseCellValue): BaseFileRef[] {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const files = (value as Record<string, unknown>).files;
    if (Array.isArray(files)) {
      return files.filter(
        (f): f is BaseFileRef =>
          !!f && typeof f === "object" && typeof (f as BaseFileRef).id === "string",
      );
    }
  }
  return [];
}

// ---------------------------------------------------------------------------
// Formula: property-type -> static result type (for typecheck's PropTypeMap)
// ---------------------------------------------------------------------------

/**
 * Map a base property type to the formula engine's static result type. Choice /
 * person / page / file cells hold ids (strings); dates hold ISO strings typed as
 * `date`; checkbox is boolean; number is number. Everything else is string.
 */
export function propertyTypeToResultType(
  type: BasePropertyType,
): ResultType {
  switch (type) {
    case "number":
      return "number";
    case "checkbox":
      return "boolean";
    case "date":
    case "createdAt":
    case "lastEditedAt":
      return "date";
    default:
      // text/longText/url/email/select/status/multiSelect/person/page/file/
      // formula/lastEditedBy — treated as strings for authoring typecheck.
      return "string";
  }
}
