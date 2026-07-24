import { useMutation, type InfiniteData } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { v7 as uuid7 } from "uuid";
import { queryClient } from "@/main.tsx";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  createProperty,
  updateProperty,
  deleteProperty,
  reorderProperty,
  createRow,
  updateRow,
  deleteRow,
  deleteManyRows,
  reorderRow,
  createView,
  updateView,
  deleteView,
} from "@/features/base/services/base-api";
import { baseKeys } from "@/features/base/queries/base-query-keys";
import { markLocalRequest } from "@/features/base/realtime/request-echo";
import type {
  BaseCellValue,
  BasePropertyType,
  IBase,
  IBaseProperty,
  IBaseRow,
  IBaseTypeOptions,
  IBaseView,
  IBaseViewConfig,
  ListRowsRes,
  UpdatePropertyRes,
  BaseViewType,
} from "@/features/base/types/base.types";

/**
 * Bases — mutation hooks (Unit K).
 *
 * Every mutation:
 *  - generates a fresh `requestId` (uuid v7) sent to the server for idempotency
 *    and later realtime echo-suppression (the mutating client ignores its own
 *    WS echo by matching this id — Unit I);
 *  - applies an optimistic cache update with snapshot/rollback;
 *  - invalidates the authoritative keys on settle so server truth wins
 *    (positions/ids/formula recompute are reconciled by refetch).
 */

export const newRequestId = (): string => {
  const id = uuid7();
  // Record it so the realtime reconciler (Unit I) can suppress this client's own
  // echo of the mutation it is about to send.
  markLocalRequest(id);
  return id;
};

type RowsCache = InfiniteData<ListRowsRes, string | undefined> | undefined;

// ---------------------------------------------------------------------------
// Cache helpers
// ---------------------------------------------------------------------------

function patchBaseInfo(pageId: string, updater: (b: IBase) => IBase) {
  queryClient.setQueryData<IBase>(baseKeys.info(pageId), (old) =>
    old ? updater(old) : old,
  );
}

function snapshotBaseInfo(pageId: string): IBase | undefined {
  return queryClient.getQueryData<IBase>(baseKeys.info(pageId));
}

function restoreBaseInfo(pageId: string, snapshot: IBase | undefined) {
  if (snapshot) queryClient.setQueryData(baseKeys.info(pageId), snapshot);
}

/** Apply `updater` to every rows keyset stream of a base (all filter/sort shapes). */
function patchRowsCaches(
  pageId: string,
  updater: (
    data: InfiniteData<ListRowsRes, string | undefined>,
  ) => InfiniteData<ListRowsRes, string | undefined>,
) {
  queryClient.setQueriesData<InfiniteData<ListRowsRes, string | undefined>>(
    {
      predicate: (q) =>
        q.queryKey[0] === "base" &&
        q.queryKey[1] === "rows" &&
        q.queryKey[2] === pageId,
    },
    (old) => (old ? updater(old) : old),
  );
}

function snapshotRowsCaches(pageId: string): [readonly unknown[], RowsCache][] {
  return queryClient.getQueriesData<
    InfiniteData<ListRowsRes, string | undefined>
  >({
    predicate: (q) =>
      q.queryKey[0] === "base" &&
      q.queryKey[1] === "rows" &&
      q.queryKey[2] === pageId,
  }) as [readonly unknown[], RowsCache][];
}

function restoreRowsCaches(snapshots: [readonly unknown[], RowsCache][]) {
  for (const [key, data] of snapshots) {
    queryClient.setQueryData(key, data);
  }
}

function invalidateRows(pageId: string) {
  queryClient.invalidateQueries({ queryKey: baseKeys.rowsForPage(pageId) });
}

function invalidateInfo(pageId: string) {
  queryClient.invalidateQueries({ queryKey: baseKeys.info(pageId) });
}

function invalidateViews(pageId: string) {
  queryClient.invalidateQueries({ queryKey: baseKeys.views(pageId) });
}

function mapRowsCache(
  data: InfiniteData<ListRowsRes, string | undefined>,
  fn: (rows: IBaseRow[]) => IBaseRow[],
): InfiniteData<ListRowsRes, string | undefined> {
  return {
    ...data,
    pages: data.pages.map((p) => ({ ...p, items: fn(p.items) })),
  };
}

// ---------------------------------------------------------------------------
// Property mutations
// ---------------------------------------------------------------------------

export interface CreatePropertyVars {
  name: string;
  type: BasePropertyType;
  typeOptions?: IBaseTypeOptions;
}

export function useCreatePropertyMutation(pageId: string) {
  const { t } = useTranslation();
  return useMutation<IBaseProperty, Error, CreatePropertyVars>({
    mutationFn: (vars) =>
      createProperty({ pageId, requestId: newRequestId(), ...vars }),
    onSuccess: (property) => {
      patchBaseInfo(pageId, (b) => ({
        ...b,
        properties: [...b.properties, property],
      }));
    },
    onError: (err) =>
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to add field")),
        color: "red",
      }),
    onSettled: () => invalidateInfo(pageId),
  });
}

export interface UpdatePropertyVars {
  propertyId: string;
  name?: string;
  type?: BasePropertyType;
  typeOptions?: IBaseTypeOptions;
}

export function useUpdatePropertyMutation(pageId: string) {
  const { t } = useTranslation();
  return useMutation<
    UpdatePropertyRes,
    Error,
    UpdatePropertyVars,
    { snapshot: IBase | undefined }
  >({
    mutationFn: (vars) =>
      updateProperty({ pageId, requestId: newRequestId(), ...vars }),
    onMutate: (vars) => {
      const snapshot = snapshotBaseInfo(pageId);
      patchBaseInfo(pageId, (b) => ({
        ...b,
        properties: b.properties.map((p) =>
          p.id === vars.propertyId
            ? {
                ...p,
                ...(vars.name !== undefined ? { name: vars.name } : {}),
                ...(vars.type !== undefined ? { type: vars.type } : {}),
                ...(vars.typeOptions !== undefined
                  ? { typeOptions: vars.typeOptions }
                  : {}),
              }
            : p,
        ),
      }));
      return { snapshot };
    },
    onError: (err, _vars, ctx) => {
      restoreBaseInfo(pageId, ctx?.snapshot);
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to update field")),
        color: "red",
      });
    },
    onSettled: (res) => {
      invalidateInfo(pageId);
      // a type-conversion job rewrites cells server-side; refetch rows so the
      // grid reflects converted values once the job completes (Unit H/I).
      if (res?.jobId) invalidateRows(pageId);
    },
  });
}

export function useDeletePropertyMutation(pageId: string) {
  const { t } = useTranslation();
  return useMutation<
    void,
    Error,
    { propertyId: string },
    { snapshot: IBase | undefined }
  >({
    mutationFn: ({ propertyId }) =>
      deleteProperty({ pageId, propertyId, requestId: newRequestId() }),
    onMutate: ({ propertyId }) => {
      const snapshot = snapshotBaseInfo(pageId);
      patchBaseInfo(pageId, (b) => ({
        ...b,
        properties: b.properties.filter((p) => p.id !== propertyId),
      }));
      return { snapshot };
    },
    onError: (err, _vars, ctx) => {
      restoreBaseInfo(pageId, ctx?.snapshot);
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to delete field")),
        color: "red",
      });
    },
    onSettled: () => {
      invalidateInfo(pageId);
      invalidateRows(pageId);
    },
  });
}

export function useReorderPropertyMutation(pageId: string) {
  const { t } = useTranslation();
  return useMutation<
    IBaseProperty,
    Error,
    { propertyId: string; position: string },
    { snapshot: IBase | undefined }
  >({
    mutationFn: ({ propertyId, position }) =>
      reorderProperty({ pageId, propertyId, position, requestId: newRequestId() }),
    onMutate: ({ propertyId, position }) => {
      const snapshot = snapshotBaseInfo(pageId);
      patchBaseInfo(pageId, (b) => ({
        ...b,
        properties: b.properties
          .map((p) => (p.id === propertyId ? { ...p, position } : p))
          .sort((a, c) => (a.position < c.position ? -1 : 1)),
      }));
      return { snapshot };
    },
    onError: (err, _vars, ctx) => {
      restoreBaseInfo(pageId, ctx?.snapshot);
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to reorder field")),
        color: "red",
      });
    },
    onSettled: () => invalidateInfo(pageId),
  });
}

// ---------------------------------------------------------------------------
// Row mutations
// ---------------------------------------------------------------------------

export interface CreateRowVars {
  cells?: Record<string, BaseCellValue>;
  afterRowId?: string;
  position?: string;
}

export function useCreateRowMutation(pageId: string) {
  const { t } = useTranslation();
  return useMutation<IBaseRow, Error, CreateRowVars>({
    mutationFn: (vars) =>
      createRow({ pageId, requestId: newRequestId(), ...vars }),
    onSuccess: (row) => {
      // Append the server row to the last page of each stream. Filter/sort
      // correctness is reconciled by the settle invalidation below.
      patchRowsCaches(pageId, (data) => ({
        ...data,
        pages: data.pages.map((p, i) =>
          i === data.pages.length - 1
            ? { ...p, items: [...p.items, row] }
            : p,
        ),
      }));
    },
    onError: (err) =>
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to add row")),
        color: "red",
      }),
    onSettled: () => invalidateRows(pageId),
  });
}

export interface UpdateRowVars {
  rowId: string;
  /** cell patch; a null value deletes the key (jsonb_set_many semantics). */
  cells: Record<string, BaseCellValue>;
  position?: string;
}

export function useUpdateRowMutation(pageId: string) {
  const { t } = useTranslation();
  return useMutation<
    IBaseRow,
    Error,
    UpdateRowVars,
    { snapshots: [readonly unknown[], RowsCache][] }
  >({
    mutationFn: (vars) =>
      updateRow({ pageId, requestId: newRequestId(), ...vars }),
    onMutate: (vars) => {
      const snapshots = snapshotRowsCaches(pageId);
      patchRowsCaches(pageId, (data) =>
        mapRowsCache(data, (rows) =>
          rows.map((r) =>
            r.id === vars.rowId
              ? mergeCellPatch(r, vars.cells, vars.position)
              : r,
          ),
        ),
      );
      return { snapshots };
    },
    onError: (err, _vars, ctx) => {
      if (ctx) restoreRowsCaches(ctx.snapshots);
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to update row")),
        color: "red",
      });
    },
    onSettled: () => invalidateRows(pageId),
  });
}

/** Apply a cell patch locally with jsonb_set_many semantics (null deletes key). */
function mergeCellPatch(
  row: IBaseRow,
  patch: Record<string, BaseCellValue>,
  position?: string,
): IBaseRow {
  const cells: Record<string, BaseCellValue> = { ...row.cells };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete cells[key];
    else cells[key] = value;
  }
  return { ...row, cells, ...(position !== undefined ? { position } : {}) };
}

export function useDeleteRowMutation(pageId: string) {
  const { t } = useTranslation();
  return useMutation<
    void,
    Error,
    { rowId: string },
    { snapshots: [readonly unknown[], RowsCache][] }
  >({
    mutationFn: ({ rowId }) =>
      deleteRow({ pageId, rowId, requestId: newRequestId() }),
    onMutate: ({ rowId }) => {
      const snapshots = snapshotRowsCaches(pageId);
      patchRowsCaches(pageId, (data) =>
        mapRowsCache(data, (rows) => rows.filter((r) => r.id !== rowId)),
      );
      return { snapshots };
    },
    onError: (err, _vars, ctx) => {
      if (ctx) restoreRowsCaches(ctx.snapshots);
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to delete row")),
        color: "red",
      });
    },
    onSettled: () => invalidateRows(pageId),
  });
}

export function useDeleteManyRowsMutation(pageId: string) {
  const { t } = useTranslation();
  return useMutation<
    void,
    Error,
    { rowIds: string[] },
    { snapshots: [readonly unknown[], RowsCache][] }
  >({
    mutationFn: ({ rowIds }) =>
      deleteManyRows({ pageId, rowIds, requestId: newRequestId() }),
    onMutate: ({ rowIds }) => {
      const ids = new Set(rowIds);
      const snapshots = snapshotRowsCaches(pageId);
      patchRowsCaches(pageId, (data) =>
        mapRowsCache(data, (rows) => rows.filter((r) => !ids.has(r.id))),
      );
      return { snapshots };
    },
    onError: (err, _vars, ctx) => {
      if (ctx) restoreRowsCaches(ctx.snapshots);
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to delete rows")),
        color: "red",
      });
    },
    onSettled: () => invalidateRows(pageId),
  });
}

export function useReorderRowMutation(pageId: string) {
  const { t } = useTranslation();
  return useMutation<
    IBaseRow,
    Error,
    { rowId: string; position: string },
    { snapshots: [readonly unknown[], RowsCache][] }
  >({
    mutationFn: ({ rowId, position }) =>
      reorderRow({ pageId, rowId, position, requestId: newRequestId() }),
    onMutate: ({ rowId, position }) => {
      const snapshots = snapshotRowsCaches(pageId);
      patchRowsCaches(pageId, (data) =>
        mapRowsCache(data, (rows) =>
          rows
            .map((r) => (r.id === rowId ? { ...r, position } : r))
            .sort((a, c) => (a.position < c.position ? -1 : 1)),
        ),
      );
      return { snapshots };
    },
    onError: (err, _vars, ctx) => {
      if (ctx) restoreRowsCaches(ctx.snapshots);
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to reorder row")),
        color: "red",
      });
    },
    onSettled: () => invalidateRows(pageId),
  });
}

// ---------------------------------------------------------------------------
// View mutations (view list lives both in the base-info cache and its own key)
// ---------------------------------------------------------------------------

function patchViewsCaches(
  pageId: string,
  updater: (views: IBaseView[]) => IBaseView[],
) {
  queryClient.setQueryData<IBaseView[]>(baseKeys.views(pageId), (old) =>
    old ? updater(old) : old,
  );
  patchBaseInfo(pageId, (b) => ({ ...b, views: updater(b.views) }));
}

export interface CreateViewVars {
  name: string;
  type?: BaseViewType;
  config?: IBaseViewConfig;
}

export function useCreateViewMutation(pageId: string) {
  const { t } = useTranslation();
  return useMutation<IBaseView, Error, CreateViewVars>({
    mutationFn: (vars) => createView({ pageId, ...vars }),
    onSuccess: (view) => {
      patchViewsCaches(pageId, (views) => [...views, view]);
    },
    onError: (err) =>
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to create view")),
        color: "red",
      }),
    onSettled: () => {
      invalidateViews(pageId);
      invalidateInfo(pageId);
    },
  });
}

export interface UpdateViewVars {
  viewId: string;
  name?: string;
  type?: BaseViewType;
  /** shallow patch merged over the stored config. */
  config?: Partial<IBaseViewConfig>;
  position?: string;
}

export function useUpdateViewMutation(pageId: string) {
  const { t } = useTranslation();
  return useMutation<
    IBaseView,
    Error,
    UpdateViewVars,
    { snapshot: IBase | undefined; views: IBaseView[] | undefined }
  >({
    mutationFn: (vars) => updateView({ pageId, ...vars }),
    onMutate: (vars) => {
      const snapshot = snapshotBaseInfo(pageId);
      const views = queryClient.getQueryData<IBaseView[]>(
        baseKeys.views(pageId),
      );
      patchViewsCaches(pageId, (list) =>
        list.map((v) =>
          v.id === vars.viewId
            ? {
                ...v,
                ...(vars.name !== undefined ? { name: vars.name } : {}),
                ...(vars.type !== undefined ? { type: vars.type } : {}),
                ...(vars.position !== undefined
                  ? { position: vars.position }
                  : {}),
                ...(vars.config !== undefined
                  ? { config: { ...v.config, ...vars.config } }
                  : {}),
              }
            : v,
        ),
      );
      return { snapshot, views };
    },
    onError: (err, _vars, ctx) => {
      restoreBaseInfo(pageId, ctx?.snapshot);
      if (ctx?.views)
        queryClient.setQueryData(baseKeys.views(pageId), ctx.views);
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to update view")),
        color: "red",
      });
    },
    onSettled: () => {
      invalidateViews(pageId);
      invalidateInfo(pageId);
    },
  });
}

export function useDeleteViewMutation(pageId: string) {
  const { t } = useTranslation();
  return useMutation<
    void,
    Error,
    { viewId: string },
    { snapshot: IBase | undefined; views: IBaseView[] | undefined }
  >({
    mutationFn: ({ viewId }) => deleteView({ pageId, viewId }),
    onMutate: ({ viewId }) => {
      const snapshot = snapshotBaseInfo(pageId);
      const views = queryClient.getQueryData<IBaseView[]>(
        baseKeys.views(pageId),
      );
      patchViewsCaches(pageId, (list) => list.filter((v) => v.id !== viewId));
      return { snapshot, views };
    },
    onError: (err, _vars, ctx) => {
      restoreBaseInfo(pageId, ctx?.snapshot);
      if (ctx?.views)
        queryClient.setQueryData(baseKeys.views(pageId), ctx.views);
      notifications.show({
        message: getApiErrorMessage(err, t("Failed to delete view")),
        color: "red",
      });
    },
    onSettled: () => {
      invalidateViews(pageId);
      invalidateInfo(pageId);
    },
  });
}
