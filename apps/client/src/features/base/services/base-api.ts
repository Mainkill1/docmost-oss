import api from "@/lib/api-client";
import { saveAs } from "file-saver";
import {
  IBase,
  IBaseProperty,
  IBaseRow,
  IBaseView,
  ListBasesReq,
  CreateBaseReq,
  BaseInfoReq,
  UpdateBaseReq,
  DeleteBaseReq,
  ConvertBaseReq,
  ExportCsvReq,
  CreatePropertyReq,
  UpdatePropertyReq,
  UpdatePropertyRes,
  DeletePropertyReq,
  ReorderPropertyReq,
  ListRowsReq,
  ListRowsRes,
  CreateRowReq,
  RowInfoReq,
  UpdateRowReq,
  DeleteRowReq,
  DeleteManyRowsReq,
  ReorderRowReq,
  ListViewsReq,
  CreateViewReq,
  UpdateViewReq,
  DeleteViewReq,
  Paginated,
} from "@/features/base/types/base.types";

/**
 * Bases — thin typed API layer (Unit K).
 *
 * Every endpoint is POST under `/bases/*` (POST is used for reads too, per the
 * frozen contract). Responses are unwrapped from the Docmost envelope exactly
 * like the other feature services: `const req = await api.post<T>(); return req.data;`
 * (the interceptor returns the `{ data }` envelope, `req.data` is the payload).
 *
 * These functions return contract types verbatim — no client-side reshaping —
 * so the query hooks stay the single place that owns caching/merge behaviour.
 */

// ---------------------------------------------------------------------------
// Base
// ---------------------------------------------------------------------------

export async function listBases(
  data: ListBasesReq,
): Promise<Paginated<IBase>> {
  const req = await api.post<Paginated<IBase>>("/bases", data);
  return req.data;
}

/**
 * AGPL `base-embed` hard contract: create takes `{ parentPageId, template? }`
 * and returns `{ id }` (the new base's page id). Full base info is then loaded
 * via `getBaseInfo({ pageId: id })`.
 */
export async function createBase(
  data: CreateBaseReq,
): Promise<{ id: string }> {
  const req = await api.post<{ id: string }>("/bases/create", data);
  return req.data;
}

export async function getBaseInfo(data: BaseInfoReq): Promise<IBase> {
  const req = await api.post<IBase>("/bases/info", data);
  return req.data;
}

export async function updateBase(data: UpdateBaseReq): Promise<IBase> {
  const req = await api.post<IBase>("/bases/update", data);
  return req.data;
}

export async function deleteBase(data: DeleteBaseReq): Promise<void> {
  await api.post<void>("/bases/delete", data);
}

export async function convertBase(data: ConvertBaseReq): Promise<IBase> {
  const req = await api.post<IBase>("/bases/convert", data);
  return req.data;
}

export async function exportBaseCsv(data: ExportCsvReq): Promise<void> {
  const req = await api.post("/bases/export-csv", data, {
    responseType: "blob",
  });

  const raw = req?.headers["content-disposition"]
    ?.split("filename=")[1]
    ?.replace(/"/g, "");
  let fileName = raw || "base.csv";
  try {
    fileName = raw ? decodeURIComponent(raw) : fileName;
  } catch {
    // fall back to raw filename
  }
  saveAs(req.data, fileName);
}

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

export async function createProperty(
  data: CreatePropertyReq,
): Promise<IBaseProperty> {
  const req = await api.post<IBaseProperty>("/bases/properties/create", data);
  return req.data;
}

export async function updateProperty(
  data: UpdatePropertyReq,
): Promise<UpdatePropertyRes> {
  const req = await api.post<UpdatePropertyRes>(
    "/bases/properties/update",
    data,
  );
  return req.data;
}

export async function deleteProperty(data: DeletePropertyReq): Promise<void> {
  await api.post<void>("/bases/properties/delete", data);
}

export async function reorderProperty(
  data: ReorderPropertyReq,
): Promise<IBaseProperty> {
  const req = await api.post<IBaseProperty>("/bases/properties/reorder", data);
  return req.data;
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

export async function listRows(data: ListRowsReq): Promise<ListRowsRes> {
  const req = await api.post<ListRowsRes>("/bases/rows", data);
  return req.data;
}

export async function createRow(data: CreateRowReq): Promise<IBaseRow> {
  const req = await api.post<IBaseRow>("/bases/rows/create", data);
  return req.data;
}

export async function getRowInfo(data: RowInfoReq): Promise<IBaseRow> {
  const req = await api.post<IBaseRow>("/bases/rows/info", data);
  return req.data;
}

export async function updateRow(data: UpdateRowReq): Promise<IBaseRow> {
  const req = await api.post<IBaseRow>("/bases/rows/update", data);
  return req.data;
}

export async function deleteRow(data: DeleteRowReq): Promise<void> {
  await api.post<void>("/bases/rows/delete", data);
}

export async function deleteManyRows(
  data: DeleteManyRowsReq,
): Promise<void> {
  await api.post<void>("/bases/rows/delete-many", data);
}

export async function reorderRow(data: ReorderRowReq): Promise<IBaseRow> {
  const req = await api.post<IBaseRow>("/bases/rows/reorder", data);
  return req.data;
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

export async function listViews(data: ListViewsReq): Promise<IBaseView[]> {
  const req = await api.post<IBaseView[]>("/bases/views", data);
  return req.data;
}

export async function createView(data: CreateViewReq): Promise<IBaseView> {
  const req = await api.post<IBaseView>("/bases/views/create", data);
  return req.data;
}

export async function updateView(data: UpdateViewReq): Promise<IBaseView> {
  const req = await api.post<IBaseView>("/bases/views/update", data);
  return req.data;
}

export async function deleteView(data: DeleteViewReq): Promise<void> {
  await api.post<void>("/bases/views/delete", data);
}
