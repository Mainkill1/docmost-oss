import { IFileTask } from "@/features/file-task/types/file-task.types.ts";

/**
 * Public data model for the PDF-export feature.
 *
 * Clean-room note: this module deliberately keeps a single flat `types.ts`
 * instead of scattering per-shape files. Everything a consumer needs to talk
 * to the render endpoint, drive the themed print pipeline, and track an async
 * server export lives here.
 */

/* ------------------------------------------------------------------ */
/* Render route (spec §2a / §3.1 — the concrete, guaranteed contract) */
/* ------------------------------------------------------------------ */

/** Route pattern for the isolated, headless-capture render view. */
export const PDF_RENDER_ROUTE = "/pdf-render/:pageId" as const;

/** Query-string key carrying the short-lived render token (spec §2a). */
export const PDF_RENDER_TOKEN_PARAM = "token" as const;

/**
 * Optional query-string keys our render view understands so the *same* headless
 * capture can honour the caller's chosen theme/paper without a second endpoint.
 * These are our differentiation (theme-preset-first styling), layered on top of
 * the spec's minimal `{pageId, token}` contract.
 */
export const PDF_RENDER_THEME_PARAM = "theme" as const;
export const PDF_RENDER_SIZE_PARAM = "size" as const;

/** Body sent to `POST /api/pdf-export/render` (spec §3.1). */
export interface IPdfRenderRequest {
  pageId: string;
  token: string;
}

/** The `data` payload the render endpoint returns (spec §4). */
export interface IPdfRenderContent {
  pageId: string;
  /** Page title; also used as the browser document title for a sensible filename. */
  title: string;
  /** Page body in the viewer's rich-content document form (not HTML/Markdown). */
  content: unknown;
}

/** Full JSON envelope from the render endpoint. */
export interface IPdfRenderResponse {
  data: IPdfRenderContent;
}

/* ------------------------------------------------------------------ */
/* Print themes (our differentiation — synthesis §3.b.2)               */
/* ------------------------------------------------------------------ */

/**
 * Curated export themes surfaced as a dropdown instead of Confluence's raw
 * editable stylesheet. A raw-CSS escape hatch is intentionally deferred (see
 * README/TODO) so the 90% case stays a single choice.
 */
export type PdfExportTheme = "compact" | "report" | "handbook";

export type PdfPageSize = "a4" | "letter";

/** A theme preset: label + the print CSS it contributes. */
export interface IPdfThemePreset {
  id: PdfExportTheme;
  /** i18n key for the human label. */
  labelKey: string;
  /** i18n key for the one-line description. */
  descriptionKey: string;
  /** Whether this theme leads with a cover page by default. */
  coverPageByDefault: boolean;
  /**
   * Produces the print stylesheet for this theme at the given paper size.
   * Pure — no DOM access — so it is equally usable for the client print path
   * and (once the server honours it) forwarded to the render route.
   */
  buildCss(size: PdfPageSize): string;
}

/* ------------------------------------------------------------------ */
/* Export options + async server job (spec §2, §3.2, §7)              */
/* ------------------------------------------------------------------ */

/**
 * Scope of a PDF export. Only `page` is guaranteed by the current server spec;
 * `subtree` and `space` are modelled here so the UI and request shape are ready
 * when server support lands (see TODO(cleanroom) in the service).
 */
export type PdfExportScope = "page" | "subtree" | "space";

/**
 * Everything the user can tune. `theme`, `pageSize`, `coverPage`, and
 * `footerStamp` drive the client-side print path today and are forwarded as
 * hints to the server render path.
 */
export interface IPdfExportOptions {
  scope: PdfExportScope;
  theme: PdfExportTheme;
  pageSize: PdfPageSize;
  coverPage: boolean;
  /** Stamp source URL + export timestamp into the printed footer (synthesis §3.b.4). */
  footerStamp: boolean;
}

/** Sensible defaults so callers can spread-and-override. */
export const DEFAULT_PDF_EXPORT_OPTIONS: IPdfExportOptions = {
  scope: "page",
  theme: "report",
  pageSize: "a4",
  coverPage: true,
  footerStamp: true,
};

/** Request to trigger an async server-rendered export (spec §3.2). */
export interface IPdfExportRequest {
  pageId: string;
  options: IPdfExportOptions;
}

/**
 * The async export is bookkept by the shared file-task record (spec §2, §4);
 * we reuse the existing `IFileTask` rather than inventing a parallel shape.
 *
 * `downloadToken` is the separate, longer-lived, single-purpose token that
 * authorizes downloading the finished file (spec §3.2 / §5), distinct from the
 * render token. It is present only once the task reaches `success`.
 *
 * TODO(cleanroom): exactly how the download token reaches the client (on the
 * task record vs. a dedicated "issue download token" call) is part of the
 * enterprise-gated §3.2 contract the spec leaves to the reimplementation. We
 * model it as an optional field so the UI can consume it the moment it exists.
 */
export interface IPdfExportTask extends IFileTask {
  downloadToken?: string | null;
}

/** Terminal file-task states (spec §2 / §4: queued/processing → success/failed). */
export const PDF_EXPORT_SUCCESS = "success" as const;
export const PDF_EXPORT_FAILED = "failed" as const;

export function isPdfExportSettled(task?: IPdfExportTask | null): boolean {
  return (
    task?.status === PDF_EXPORT_SUCCESS || task?.status === PDF_EXPORT_FAILED
  );
}

/* ------------------------------------------------------------------ */
/* react-query cache keys                                              */
/* ------------------------------------------------------------------ */

export const PDF_EXPORT_KEYS = {
  render: (pageId?: string) => ["pdf-export", "render", pageId] as const,
  task: (fileTaskId?: string) => ["pdf-export", "task", fileTaskId] as const,
};
