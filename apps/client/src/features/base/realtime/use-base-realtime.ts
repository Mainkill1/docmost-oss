import { useEffect } from "react";
import { useAtom, useSetAtom } from "jotai";
import {
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import { socketAtom } from "@/features/websocket/atoms/socket-atom.ts";
import { baseKeys } from "@/features/base/queries/base-query-keys";
import { formulaRecomputeAtomFamily } from "@/features/base/atoms/base-atoms";
import { isLocalRequest } from "@/features/base/realtime/request-echo";
import {
  BASE_WS_EVENTS,
  type IBase,
  type IBaseProperty,
  type IBaseRow,
  type IBaseView,
  type ListRowsRes,
} from "@/features/base/types/base.types";

/**
 * Bases realtime sync (Work Unit I) — client reconciler.
 *
 * Mounted by the base page shell (the orchestrator wires it in; this file does
 * not touch `base-page.tsx`). On mount it `base:subscribe`s the socket to the
 * base room and registers a listener per granular event; on unmount it tears the
 * listeners down and `base:unsubscribe`s.
 *
 * Each inbound event is reconciled directly into the TanStack Query caches
 * (`info` / `views` / `rows`) and jotai atoms (`activeBase` schema version,
 * `formulaRecompute` status) — no refetch except where server-side data changed
 * in a way the event can't carry (formula recompute rewrote cells -> refetch
 * rows). Events whose `requestId` matches a locally-originated mutation are
 * skipped: the mutating client already applied them optimistically and will
 * reconcile authoritative truth on its own settle-invalidation.
 *
 * All cache writes are idempotent (insert dedupes by id; update/remove key off
 * id) so a missed echo-suppression or a duplicate delivery can never corrupt the
 * cache.
 */

// --- inbound payload shapes (mirror server BaseRealtimeService emit methods) ---

interface PropertyPayload {
  pageId: string;
  requestId?: string;
  property: IBaseProperty;
}
interface PropertyDeletedPayload {
  pageId: string;
  requestId?: string;
  propertyId: string;
}
interface PropertyReorderedPayload {
  pageId: string;
  requestId?: string;
  propertyId: string;
  position: string;
}
interface RowPayload {
  pageId: string;
  requestId?: string;
  row: IBaseRow;
}
interface RowDeletedPayload {
  pageId: string;
  requestId?: string;
  rowId: string;
}
interface RowReorderedPayload {
  pageId: string;
  requestId?: string;
  rowId: string;
  position: string;
}
interface RowsDeletedPayload {
  pageId: string;
  requestId?: string;
  rowIds: string[];
}
interface RowsUpdatedPayload {
  pageId: string;
  rowIds: string[];
}
interface ViewPayload {
  pageId: string;
  view: IBaseView;
}
interface ViewDeletedPayload {
  pageId: string;
  viewId: string;
}
interface SchemaBumpedPayload {
  pageId: string;
  schemaVersion: number;
}
interface RecomputeStartedPayload {
  pageId: string;
  propertyIds: string[];
}
interface RecomputeCompletedPayload {
  pageId: string;
  propertyIds: string[];
  rowsUpdated: number;
}

type RowsCache = InfiniteData<ListRowsRes, string | undefined>;

// ---------------------------------------------------------------------------
// Cache helpers (kept local; mirror the shapes used by use-base-mutations.ts)
// ---------------------------------------------------------------------------

function patchInfo(
  qc: QueryClient,
  pageId: string,
  updater: (b: IBase) => IBase,
): void {
  qc.setQueryData<IBase>(baseKeys.info(pageId), (old) =>
    old ? updater(old) : old,
  );
}

/** Apply `updater` to every rows keyset stream of a base (all filter/sort shapes). */
function patchRows(
  qc: QueryClient,
  pageId: string,
  updater: (data: RowsCache) => RowsCache,
): void {
  qc.setQueriesData<RowsCache>(
    {
      predicate: (q) =>
        q.queryKey[0] === "base" &&
        q.queryKey[1] === "rows" &&
        q.queryKey[2] === pageId,
    },
    (old) => (old ? updater(old) : old),
  );
}

function mapRows(
  data: RowsCache,
  fn: (rows: IBaseRow[]) => IBaseRow[],
): RowsCache {
  return {
    ...data,
    pages: data.pages.map((p) => ({ ...p, items: fn(p.items) })),
  };
}

/** Views live both in their own key and embedded in the base-info cache. */
function patchViews(
  qc: QueryClient,
  pageId: string,
  updater: (views: IBaseView[]) => IBaseView[],
): void {
  qc.setQueryData<IBaseView[]>(baseKeys.views(pageId), (old) =>
    old ? updater(old) : old,
  );
  patchInfo(qc, pageId, (b) => ({ ...b, views: updater(b.views) }));
}

function byPosition<T extends { position: string; id: string }>(
  a: T,
  b: T,
): number {
  if (a.position === b.position) return a.id < b.id ? -1 : 1;
  return a.position < b.position ? -1 : 1;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useBaseRealtime(pageId: string | undefined): void {
  const [socket] = useAtom(socketAtom);
  const queryClient = useQueryClient();
  const setRecompute = useSetAtom(formulaRecomputeAtomFamily(pageId ?? ""));

  useEffect(() => {
    if (!socket || !pageId) return;
    const qc = queryClient;

    // Only reconcile events addressed to this base (room delivery already scopes
    // this, but multiple embedded bases share one socket, so guard anyway).
    const forThisBase = (p: { pageId: string }): boolean => p.pageId === pageId;

    // --- properties (schema lives in the info cache) ---

    const onPropertyCreated = (p: PropertyPayload) => {
      if (!forThisBase(p) || isLocalRequest(p.requestId)) return;
      patchInfo(qc, pageId, (b) =>
        b.properties.some((x) => x.id === p.property.id)
          ? b
          : { ...b, properties: [...b.properties, p.property] },
      );
    };

    const onPropertyUpdated = (p: PropertyPayload) => {
      if (!forThisBase(p) || isLocalRequest(p.requestId)) return;
      patchInfo(qc, pageId, (b) => ({
        ...b,
        properties: b.properties.map((x) =>
          x.id === p.property.id ? p.property : x,
        ),
      }));
    };

    const onPropertyDeleted = (p: PropertyDeletedPayload) => {
      if (!forThisBase(p) || isLocalRequest(p.requestId)) return;
      patchInfo(qc, pageId, (b) => ({
        ...b,
        properties: b.properties.filter((x) => x.id !== p.propertyId),
      }));
    };

    const onPropertyReordered = (p: PropertyReorderedPayload) => {
      if (!forThisBase(p) || isLocalRequest(p.requestId)) return;
      patchInfo(qc, pageId, (b) => ({
        ...b,
        properties: b.properties
          .map((x) =>
            x.id === p.propertyId ? { ...x, position: p.position } : x,
          )
          .sort(byPosition),
      }));
    };

    // --- rows ---

    const onRowCreated = (p: RowPayload) => {
      if (!forThisBase(p) || isLocalRequest(p.requestId)) return;
      patchRows(qc, pageId, (data) => {
        const exists = data.pages.some((pg) =>
          pg.items.some((r) => r.id === p.row.id),
        );
        if (exists) return data;
        const last = data.pages.length - 1;
        return {
          ...data,
          pages: data.pages.map((pg, i) =>
            i === last ? { ...pg, items: [...pg.items, p.row] } : pg,
          ),
        };
      });
    };

    const onRowUpdated = (p: RowPayload) => {
      if (!forThisBase(p) || isLocalRequest(p.requestId)) return;
      patchRows(qc, pageId, (data) =>
        mapRows(data, (rows) =>
          rows.map((r) => (r.id === p.row.id ? p.row : r)),
        ),
      );
    };

    const onRowReordered = (p: RowReorderedPayload) => {
      if (!forThisBase(p) || isLocalRequest(p.requestId)) return;
      patchRows(qc, pageId, (data) =>
        mapRows(data, (rows) =>
          rows
            .map((r) =>
              r.id === p.rowId ? { ...r, position: p.position } : r,
            )
            .sort(byPosition),
        ),
      );
    };

    const onRowDeleted = (p: RowDeletedPayload) => {
      if (!forThisBase(p) || isLocalRequest(p.requestId)) return;
      patchRows(qc, pageId, (data) =>
        mapRows(data, (rows) => rows.filter((r) => r.id !== p.rowId)),
      );
    };

    const onRowsDeleted = (p: RowsDeletedPayload) => {
      if (!forThisBase(p) || isLocalRequest(p.requestId)) return;
      const ids = new Set(p.rowIds);
      patchRows(qc, pageId, (data) =>
        mapRows(data, (rows) => rows.filter((r) => !ids.has(r.id))),
      );
    };

    const onRowsUpdated = (p: RowsUpdatedPayload) => {
      if (!forThisBase(p)) return;
      // Bulk server-side cell writes (formula recompute) the granular events did
      // not carry: refetch the rows streams so the grid reflects new values.
      qc.invalidateQueries({ queryKey: baseKeys.rowsForPage(pageId) });
    };

    // --- views (no requestId in the view contract; reconcile idempotently) ---

    const onViewCreated = (p: ViewPayload) => {
      if (!forThisBase(p)) return;
      patchViews(qc, pageId, (views) =>
        views.some((v) => v.id === p.view.id) ? views : [...views, p.view],
      );
    };

    const onViewUpdated = (p: ViewPayload) => {
      if (!forThisBase(p)) return;
      patchViews(qc, pageId, (views) =>
        views.map((v) => (v.id === p.view.id ? p.view : v)),
      );
    };

    const onViewDeleted = (p: ViewDeletedPayload) => {
      if (!forThisBase(p)) return;
      patchViews(qc, pageId, (views) =>
        views.filter((v) => v.id !== p.viewId),
      );
    };

    // --- schema / formula recompute ---

    const onSchemaBumped = (p: SchemaBumpedPayload) => {
      if (!forThisBase(p)) return;
      // Patch the authoritative info cache; the orchestrator mirrors it into the
      // `activeBase` atom, so no direct atom write is needed here.
      patchInfo(qc, pageId, (b) =>
        b.schemaVersion === p.schemaVersion
          ? b
          : { ...b, schemaVersion: p.schemaVersion },
      );
    };

    const onRecomputeStarted = (p: RecomputeStartedPayload) => {
      if (!forThisBase(p)) return;
      setRecompute({
        state: "running",
        propertyIds: p.propertyIds,
        startedAt: Date.now(),
      });
    };

    const onRecomputeCompleted = (p: RecomputeCompletedPayload) => {
      if (!forThisBase(p)) return;
      setRecompute({ state: "idle" });
      // rows:updated (emitted alongside when rowsUpdated > 0) drives the refetch.
    };

    // --- subscribe + wire listeners ---

    socket.emit("message", {
      operation: BASE_WS_EVENTS.subscribe,
      pageId,
    });

    const E = BASE_WS_EVENTS;
    socket.on(E.propertyCreated, onPropertyCreated);
    socket.on(E.propertyUpdated, onPropertyUpdated);
    socket.on(E.propertyDeleted, onPropertyDeleted);
    socket.on(E.propertyReordered, onPropertyReordered);
    socket.on(E.rowCreated, onRowCreated);
    socket.on(E.rowUpdated, onRowUpdated);
    socket.on(E.rowReordered, onRowReordered);
    socket.on(E.rowDeleted, onRowDeleted);
    socket.on(E.rowsDeleted, onRowsDeleted);
    socket.on(E.rowsUpdated, onRowsUpdated);
    socket.on(E.viewCreated, onViewCreated);
    socket.on(E.viewUpdated, onViewUpdated);
    socket.on(E.viewDeleted, onViewDeleted);
    socket.on(E.schemaBumped, onSchemaBumped);
    socket.on(E.formulaRecomputeStarted, onRecomputeStarted);
    socket.on(E.formulaRecomputeCompleted, onRecomputeCompleted);

    return () => {
      socket.emit("message", {
        operation: BASE_WS_EVENTS.unsubscribe,
        pageId,
      });
      socket.off(E.propertyCreated, onPropertyCreated);
      socket.off(E.propertyUpdated, onPropertyUpdated);
      socket.off(E.propertyDeleted, onPropertyDeleted);
      socket.off(E.propertyReordered, onPropertyReordered);
      socket.off(E.rowCreated, onRowCreated);
      socket.off(E.rowUpdated, onRowUpdated);
      socket.off(E.rowReordered, onRowReordered);
      socket.off(E.rowDeleted, onRowDeleted);
      socket.off(E.rowsDeleted, onRowsDeleted);
      socket.off(E.rowsUpdated, onRowsUpdated);
      socket.off(E.viewCreated, onViewCreated);
      socket.off(E.viewUpdated, onViewUpdated);
      socket.off(E.viewDeleted, onViewDeleted);
      socket.off(E.schemaBumped, onSchemaBumped);
      socket.off(E.formulaRecomputeStarted, onRecomputeStarted);
      socket.off(E.formulaRecomputeCompleted, onRecomputeCompleted);
    };
  }, [socket, pageId, queryClient, setRecompute]);
}
