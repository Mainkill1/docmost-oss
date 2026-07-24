import { useMemo } from "react";
import { getFieldDescriptor } from "@/features/base/registry/field-registry";
import type {
  BaseCellValue,
  IBase,
  IBaseProperty,
  IBaseRow,
  IBaseView,
} from "@/features/base/types/base.types";

/** Column geometry defaults (px). */
export const GUTTER_WIDTH = 72;
export const DEFAULT_COL_WIDTH = 180;
export const PRIMARY_COL_WIDTH = 240;
export const MIN_COL_WIDTH = 80;
export const ROW_HEIGHT = 36;
export const HEADER_HEIGHT = 36;

/** Fractional-index string comparator (positions are order-preserving strings). */
export function byPosition(a: IBaseProperty, b: IBaseProperty): number {
  return a.position < b.position ? -1 : a.position > b.position ? 1 : 0;
}

/**
 * Resolve the visible, ordered property list for a table view.
 *
 * Order precedence: `config.propertyOrder` (explicit column order) first, then
 * any not-listed properties by their fractional `position`. Visibility: if
 * `visiblePropertyIds` is set it acts as an allow-list; `hiddenPropertyIds` is a
 * deny-list. The **primary** property is always kept (it is the row title
 * column and cannot be hidden from the grid).
 */
export function useVisibleColumns(
  base: IBase,
  view: IBaseView,
): IBaseProperty[] {
  const properties = base.properties;
  const config = view.config;

  return useMemo(() => {
    const byId = new Map(properties.map((p) => [p.id, p]));

    let ordered: IBaseProperty[];
    const order = config?.propertyOrder;
    if (order && order.length) {
      const seen = new Set<string>();
      ordered = [];
      for (const id of order) {
        const p = byId.get(id);
        if (p) {
          ordered.push(p);
          seen.add(id);
        }
      }
      const rest = properties.filter((p) => !seen.has(p.id)).sort(byPosition);
      ordered.push(...rest);
    } else {
      ordered = [...properties].sort(byPosition);
    }

    const allow = config?.visiblePropertyIds;
    const deny = new Set(config?.hiddenPropertyIds ?? []);
    return ordered.filter((p) => {
      if (p.isPrimary) return true;
      if (allow && allow.length && !allow.includes(p.id)) return false;
      return !deny.has(p.id);
    });
  }, [properties, config]);
}

/**
 * The full property-id order (pre-visibility): `config.propertyOrder` first,
 * then any not-listed properties by fractional `position`. Used to keep the
 * persisted `propertyOrder` complete when reordering a single column.
 */
export function orderedPropertyIds(base: IBase, view: IBaseView): string[] {
  const properties = base.properties;
  const order = view.config?.propertyOrder;
  if (!order || !order.length) {
    return [...properties].sort(byPosition).map((p) => p.id);
  }
  const ids = new Set(properties.map((p) => p.id));
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of order) {
    if (ids.has(id) && !seen.has(id)) {
      result.push(id);
      seen.add(id);
    }
  }
  const rest = properties
    .filter((p) => !seen.has(p.id))
    .sort(byPosition)
    .map((p) => p.id);
  return [...result, ...rest];
}

/** Initial width for a column, honouring the view's saved per-column widths. */
export function widthFor(
  property: IBaseProperty,
  widths: Record<string, number> | undefined,
): number {
  const saved = widths?.[property.id];
  if (typeof saved === "number" && saved >= MIN_COL_WIDTH) return saved;
  return property.isPrimary ? PRIMARY_COL_WIDTH : DEFAULT_COL_WIDTH;
}

/**
 * Resolve a cell's display value: system types (createdAt/lastEditedAt/
 * lastEditedBy/formula) derive from the row via the descriptor's
 * `systemAccessor`; everything else reads the JSONB `cells` map by property id.
 */
export function resolveCellValue(
  property: IBaseProperty,
  row: IBaseRow,
): BaseCellValue {
  const descriptor = getFieldDescriptor(property.type);
  if (descriptor.systemAccessor) return descriptor.systemAccessor(row);
  const v = row.cells[property.id];
  return v === undefined ? null : v;
}

/** A property is editable inline when it is not a system/computed type. */
export function isEditableProperty(property: IBaseProperty): boolean {
  return !getFieldDescriptor(property.type).isSystem;
}
