import type { FilterNode, IBaseSort } from "@/features/base/types/base.types";

/**
 * Centralised TanStack Query key factory for the base feature so cache
 * reads/writes across hooks (and later the realtime socket reconciler in
 * Unit I) agree on key shape.
 *
 * Row keys deliberately include the serialised filter+sorts so switching a
 * view's draft filter fetches (and caches) an independent keyset stream.
 */
export const baseKeys = {
  all: ["base"] as const,

  info: (pageId: string) => ["base", "info", pageId] as const,
  views: (pageId: string) => ["base", "views", pageId] as const,
  row: (pageId: string, rowId: string) =>
    ["base", "row", pageId, rowId] as const,

  /** Infinite/keyset rows stream, keyed by page + query shape. */
  rows: (
    pageId: string,
    query?: { filter?: FilterNode; sorts?: IBaseSort[] },
  ) =>
    [
      "base",
      "rows",
      pageId,
      { filter: query?.filter ?? null, sorts: query?.sorts ?? null },
    ] as const,

  /** Matches every rows stream of a base regardless of filter/sort shape. */
  rowsForPage: (pageId: string) => ["base", "rows", pageId] as const,
};
