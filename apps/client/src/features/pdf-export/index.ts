/**
 * pdf-export — public API.
 *
 * A self-contained module for producing a PDF of a wiki page. It covers both
 * mechanisms from the spec:
 *   1. Client-side, always-available "Print to PDF", upgraded with curated
 *      theme presets + optional footer stamp (our differentiation).
 *   2. The entitlement-gated, server-rendered async export, plus the isolated
 *      render route a headless browser captures.
 *
 * Integration (registering the render route, adding the menu item, and wiring
 * the `export:pdf` capability flag) is intentionally left to the caller — this
 * module deliberately does NOT reach into shared routes/menus or the licensed
 * feature layer, so it stays clean-room and portable. The one input it needs
 * from that layer is the `entitled` boolean.
 */

/* Types & constants */
export type {
  IPdfRenderRequest,
  IPdfRenderContent,
  IPdfRenderResponse,
  IPdfThemePreset,
  IPdfExportOptions,
  IPdfExportRequest,
  IPdfExportTask,
  PdfExportTheme,
  PdfPageSize,
  PdfExportScope,
} from "@/features/pdf-export/types.ts";
export {
  PDF_RENDER_ROUTE,
  PDF_RENDER_TOKEN_PARAM,
  PDF_RENDER_THEME_PARAM,
  PDF_RENDER_SIZE_PARAM,
  DEFAULT_PDF_EXPORT_OPTIONS,
  PDF_EXPORT_SUCCESS,
  PDF_EXPORT_FAILED,
  PDF_EXPORT_KEYS,
  isPdfExportSettled,
} from "@/features/pdf-export/types.ts";

/* Print themes + client print pipeline */
export {
  PDF_THEME_PRESETS,
  PDF_THEME_LIST,
  getPdfThemePreset,
} from "@/features/pdf-export/print/pdf-print-themes.ts";
export { useThemedPrint } from "@/features/pdf-export/print/use-themed-print.ts";

/* Service functions */
export {
  fetchPdfRenderContent,
  requestPdfExport,
  getPdfExportTask,
  buildPdfDownloadUrl,
  downloadPdfExport,
} from "@/features/pdf-export/api/pdf-export-service.ts";

/* Query hooks */
export {
  usePdfRenderQuery,
  useRequestPdfExportMutation,
  usePdfExportTaskQuery,
} from "@/features/pdf-export/queries/pdf-export-queries.ts";

/* Components */
export { default as PdfRenderView } from "@/features/pdf-export/components/pdf-render-view.tsx";
export { default as PdfExportModal } from "@/features/pdf-export/components/pdf-export-modal.tsx";
export type { PdfExportModalProps } from "@/features/pdf-export/components/pdf-export-modal.tsx";
export {
  PdfExportMenuItem,
  PdfExportMenuAction,
} from "@/features/pdf-export/components/pdf-export-menu-item.tsx";
export type {
  PdfExportMenuItemProps,
  PdfExportMenuActionProps,
} from "@/features/pdf-export/components/pdf-export-menu-item.tsx";
