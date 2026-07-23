import api from "@/lib/api-client";
import { getBackendUrl } from "@/lib/config.ts";
import { getFileTaskById } from "@/features/file-task/services/file-task-service.ts";
import {
  IPdfExportRequest,
  IPdfExportTask,
  IPdfRenderContent,
  IPdfRenderRequest,
} from "@/features/pdf-export/types.ts";

/**
 * Fetches one page's title + body for the isolated render route.
 *
 * Spec §3.1 — the one endpoint that is a firm, observable contract:
 *   POST /api/pdf-export/render  body { pageId, token }
 *   -> { data: { pageId, title, content } }
 *
 * Authenticated by the short-lived render token in the body (not the session).
 * The shared response interceptor unwraps the JSON envelope, so `req` here is
 * already `{ data: ... }` and `req.data` is the render content.
 */
export async function fetchPdfRenderContent(
  input: IPdfRenderRequest,
): Promise<IPdfRenderContent> {
  const req = await api.post<IPdfRenderContent>("/pdf-export/render", input);
  return req.data;
}

/**
 * Triggers an async, server-rendered PDF export and returns the file-task that
 * tracks it (spec §2 / §3.2). Completion is then discovered by polling the
 * task's status via {@link getPdfExportTask}.
 *
 * TODO(cleanroom): the trigger endpoint is entitlement-gated behind the
 * enterprise module and its exact path/shape is defined by the reimplementation
 * (spec §3.2 — "not observable in the open code"). The observable *contract*
 * that must hold is encoded here: it creates/uses a file-task and enqueues the
 * export job keyed by that task id. Confirm the final route with the server
 * implementation before wiring integration; `/pdf-export/create` is our
 * placeholder for that contract, not an invented public endpoint.
 */
export async function requestPdfExport(
  input: IPdfExportRequest,
): Promise<IPdfExportTask> {
  const req = await api.post<IPdfExportTask>("/pdf-export/create", input);
  return req.data;
}

/**
 * Reads the current state of an export's file-task. Reuses the existing,
 * already-present `/file-tasks/info` endpoint rather than a bespoke one — the
 * async export runs on the shared file-task queue (spec §6).
 */
export async function getPdfExportTask(
  fileTaskId: string,
): Promise<IPdfExportTask> {
  return getFileTaskById(fileTaskId);
}

/**
 * Builds the single-purpose, token-authorized download URL for a finished
 * export (spec §3.2 / §5 — a separate, longer-lived download token distinct
 * from the render token).
 *
 * We return a URL (rather than fetching a blob in JS) deliberately: the server
 * sets `Content-Disposition: attachment` with a title-derived, URL-encoded
 * filename (spec §3.2, §7), so a plain browser navigation downloads the file
 * with the correct name — no dependence on reading response headers in JS and
 * no edit to the shared api-client's blob-exempt list.
 *
 * TODO(cleanroom): like the trigger, the download route is enterprise-gated and
 * its exact path is the reimplementation's server contract; `/pdf-export/download`
 * is our placeholder for that contract.
 */
export function buildPdfDownloadUrl(downloadToken: string): string {
  const params = new URLSearchParams({ token: downloadToken });
  return `${getBackendUrl()}/pdf-export/download?${params.toString()}`;
}

/**
 * Triggers the browser download of a finished export via the token URL.
 * Uses a transient anchor so the attachment disposition + server filename win.
 */
export function downloadPdfExport(downloadToken: string): void {
  if (typeof document === "undefined") return;
  const a = document.createElement("a");
  a.href = buildPdfDownloadUrl(downloadToken);
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
