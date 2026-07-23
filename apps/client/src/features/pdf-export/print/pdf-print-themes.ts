import {
  IPdfThemePreset,
  PdfExportTheme,
  PdfPageSize,
} from "@/features/pdf-export/types.ts";

/**
 * Print-theme registry.
 *
 * Differentiation (synthesis §3): styling is theme-preset-first. Rather than
 * exposing a fully editable stylesheet (the Confluence power-user trap), we ship
 * a handful of curated looks that map to a single dropdown choice. Each preset
 * is a pure `size -> css` function so the identical CSS drives both the
 * always-available client print path and (when honoured server-side) the
 * headless render route — "one renderer, identical output" from the synthesis.
 */

function pageDimensions(size: PdfPageSize): string {
  // `@page { size }` accepts named sizes directly.
  return size === "letter" ? "letter" : "A4";
}

/**
 * Shared base rules every theme builds on: constrain the print container to a
 * fixed, centred width with zero outer padding (spec §2a) and neutralise screen
 * chrome so nothing interactive leaks into paper.
 */
function baseCss(size: PdfPageSize, margin: string): string {
  return `
@page { size: ${pageDimensions(size)}; margin: ${margin}; }
.pdf-render-surface {
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
  padding: 0;
  box-sizing: border-box;
}
@media print {
  .pdf-render-surface { max-width: none; }
  /* Suppress any residual interactive affordances in captured output. */
  button, [role="button"], .table-cell-controls, .table-header-pin { display: none !important; }
  a { text-decoration: none; color: inherit; }
}
`;
}

const COMPACT: IPdfThemePreset = {
  id: "compact",
  labelKey: "Compact internal",
  descriptionKey: "Tight margins and type for quick internal circulation.",
  coverPageByDefault: false,
  buildCss(size) {
    return `${baseCss(size, "12mm")}
.pdf-render-surface { font-size: 13px; line-height: 1.4; }
.pdf-render-surface h1 { font-size: 20px; margin: 0.6em 0 0.3em; }
.pdf-render-surface h2 { font-size: 16px; }
.pdf-render-surface p { margin: 0.35em 0; }
.pdf-render-surface pre, .pdf-render-surface table { page-break-inside: avoid; }
`;
  },
};

const REPORT: IPdfThemePreset = {
  id: "report",
  labelKey: "Formal report",
  descriptionKey: "Generous margins, serif headings, cover page — for sharing out.",
  coverPageByDefault: true,
  buildCss(size) {
    return `${baseCss(size, "22mm")}
.pdf-render-surface { font-size: 15px; line-height: 1.6; }
.pdf-render-surface h1, .pdf-render-surface h2, .pdf-render-surface h3 {
  font-family: Georgia, "Times New Roman", serif;
}
.pdf-render-surface h1 { font-size: 26px; margin: 0.8em 0 0.4em; }
.pdf-render-surface h2 { font-size: 20px; border-bottom: 1px solid #ddd; padding-bottom: 0.2em; }
.pdf-render-surface p { margin: 0.6em 0; }
.pdf-render-surface h1, .pdf-render-surface h2 { page-break-after: avoid; }
`;
  },
};

const HANDBOOK: IPdfThemePreset = {
  id: "handbook",
  labelKey: "Handbook",
  descriptionKey: "Roomy, readable layout tuned for long-lived reference docs.",
  coverPageByDefault: true,
  buildCss(size) {
    return `${baseCss(size, "20mm")}
.pdf-render-surface { font-size: 15px; line-height: 1.7; }
.pdf-render-surface h1 { font-size: 24px; }
.pdf-render-surface h2 { font-size: 19px; margin-top: 1.4em; }
.pdf-render-surface blockquote {
  border-left: 3px solid #cbd5e1; margin: 0.8em 0; padding: 0.2em 1em; color: #475569;
}
.pdf-render-surface pre { background: #f8fafc; padding: 0.8em; border-radius: 4px; }
`;
  },
};

export const PDF_THEME_PRESETS: Record<PdfExportTheme, IPdfThemePreset> = {
  compact: COMPACT,
  report: REPORT,
  handbook: HANDBOOK,
};

export const PDF_THEME_LIST: IPdfThemePreset[] = [COMPACT, REPORT, HANDBOOK];

export function getPdfThemePreset(theme: PdfExportTheme): IPdfThemePreset {
  return PDF_THEME_PRESETS[theme] ?? REPORT;
}

// TODO(cleanroom): a raw-CSS "escape hatch" override (synthesis §3.b.2) and
// structure-aware multi-page assembly — auto cover/TOC with intra-wiki links
// rewritten to internal PDF anchors (synthesis §3.b.3) — both need the server
// renderer to accept and apply custom CSS / assemble multiple pages. The spec
// exposes neither, so they are deferred rather than half-built here.
