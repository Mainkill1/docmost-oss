/**
 * ============================================================================
 * Selection model  (framework — fully implemented)
 * ----------------------------------------------------------------------------
 * A reusable multi-select model with anchor/range semantics, decoupled from
 * rendering. Both the list and grid views drive it identically, so keyboard,
 * click, and (future) marquee drag-select all agree on state.
 *
 *   - single click            -> replace selection, set anchor + active
 *   - ctrl/cmd click          -> toggle one, move anchor + active
 *   - shift click             -> range from anchor to target
 *   - keyboard arrows         -> move `active`; with shift, extend range
 *
 * The model is order-aware: it takes the *current ordered ids* so range
 * selection follows what the user actually sees (after sort/filter).
 * ============================================================================
 */

import { useCallback, useMemo, useRef, useState } from "react";

export interface SelectionModel {
  selected: ReadonlySet<string>;
  /** The focused id (keyboard cursor). May be selected or not. */
  activeId: string | null;
  isSelected: (id: string) => boolean;
  /** Primary interaction entrypoint; `modifiers` come from the DOM event. */
  select: (
    id: string,
    modifiers?: { ctrl?: boolean; shift?: boolean; meta?: boolean },
  ) => void;
  selectOnly: (id: string | null) => void;
  toggle: (id: string) => void;
  selectAll: () => void;
  clear: () => void;
  setActive: (id: string | null) => void;
  count: number;
}

export function useSelectionModel(orderedIds: string[]): SelectionModel {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const anchorRef = useRef<string | null>(null);

  // Keep a stable index lookup for range math.
  const indexOf = useMemo(() => {
    const m = new Map<string, number>();
    orderedIds.forEach((id, i) => m.set(id, i));
    return m;
  }, [orderedIds]);

  const rangeBetween = useCallback(
    (a: string, b: string): string[] => {
      const ia = indexOf.get(a);
      const ib = indexOf.get(b);
      if (ia == null || ib == null) return [b];
      const [lo, hi] = ia <= ib ? [ia, ib] : [ib, ia];
      return orderedIds.slice(lo, hi + 1);
    },
    [indexOf, orderedIds],
  );

  const selectOnly = useCallback((id: string | null) => {
    setSelected(id ? new Set([id]) : new Set());
    setActiveId(id);
    anchorRef.current = id;
  }, []);

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setActiveId(id);
    anchorRef.current = id;
  }, []);

  const select = useCallback(
    (
      id: string,
      modifiers?: { ctrl?: boolean; shift?: boolean; meta?: boolean },
    ) => {
      const additive = modifiers?.ctrl || modifiers?.meta;
      if (modifiers?.shift && anchorRef.current) {
        const range = rangeBetween(anchorRef.current, id);
        setSelected((prev) => {
          // shift+ctrl extends the existing selection; shift alone replaces.
          const base = additive ? new Set(prev) : new Set<string>();
          range.forEach((r) => base.add(r));
          return base;
        });
        setActiveId(id);
        return;
      }
      if (additive) {
        toggle(id);
        return;
      }
      selectOnly(id);
    },
    [rangeBetween, selectOnly, toggle],
  );

  const selectAll = useCallback(() => {
    setSelected(new Set(orderedIds));
    if (orderedIds.length) {
      setActiveId((cur) => cur ?? orderedIds[0]);
      anchorRef.current = orderedIds[0];
    }
  }, [orderedIds]);

  const clear = useCallback(() => {
    setSelected(new Set());
    setActiveId(null);
    anchorRef.current = null;
  }, []);

  const setActive = useCallback((id: string | null) => {
    setActiveId(id);
    if (id) anchorRef.current = id;
  }, []);

  const isSelected = useCallback((id: string) => selected.has(id), [selected]);

  return {
    selected,
    activeId,
    isSelected,
    select,
    selectOnly,
    toggle,
    selectAll,
    clear,
    setActive,
    count: selected.size,
  };
}
