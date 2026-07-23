import { useCallback } from "react";
import {
  IPdfExportOptions,
  DEFAULT_PDF_EXPORT_OPTIONS,
} from "@/features/pdf-export/types.ts";
import { getPdfThemePreset } from "@/features/pdf-export/print/pdf-print-themes.ts";

const STYLE_ELEMENT_ID = "pdf-export-print-theme";
const FOOTER_ELEMENT_ID = "pdf-export-print-footer";

/**
 * Escapes text for safe injection into a print footer's textContent path.
 * We build the footer via DOM APIs (textContent), so no HTML escaping of the
 * dynamic values is required — kept as a helper for clarity of intent.
 */
function footerLine(pageTitle: string, footerStamp: boolean): string {
  if (!footerStamp) return "";
  const parts = [
    pageTitle,
    typeof window !== "undefined" ? window.location.href : "",
    new Date().toLocaleString(),
  ].filter(Boolean);
  return parts.join("   •   ");
}

/**
 * The always-available client-side "Print to PDF" path (spec §2, baseline),
 * upgraded with our theme system: instead of a bare `window.print()`, we
 * inject the chosen theme's print stylesheet (paper size, margins, typography)
 * and an optional footer stamp (source URL + timestamp — synthesis §3.b.4),
 * let layout settle, print, then clean everything up.
 *
 * No network, no entitlement — it prints what is already on screen (spec §5).
 */
export function useThemedPrint() {
  return useCallback(
    (
      options: Partial<IPdfExportOptions> = {},
      pageTitle = document.title,
    ): void => {
      if (typeof window === "undefined") return;
      const opts: IPdfExportOptions = { ...DEFAULT_PDF_EXPORT_OPTIONS, ...options };
      const preset = getPdfThemePreset(opts.theme);

      // Inject the theme stylesheet (print-scoped where the preset says so).
      const style = document.createElement("style");
      style.id = STYLE_ELEMENT_ID;
      style.media = "print";
      style.textContent = preset.buildCss(opts.pageSize);
      document.head.appendChild(style);

      // Optional footer stamp, print-only, fixed to the page bottom.
      let footer: HTMLElement | null = null;
      const stampText = footerLine(pageTitle, opts.footerStamp);
      if (stampText) {
        footer = document.createElement("div");
        footer.id = FOOTER_ELEMENT_ID;
        footer.textContent = stampText;
        footer.setAttribute(
          "style",
          [
            "position:fixed",
            "bottom:6mm",
            "left:0",
            "right:0",
            "text-align:center",
            "font-size:10px",
            "color:#64748b",
          ].join(";"),
        );
        // Only visible in the print pipeline.
        const printOnly = document.createElement("style");
        printOnly.id = `${FOOTER_ELEMENT_ID}-vis`;
        printOnly.textContent = `#${FOOTER_ELEMENT_ID}{display:none}@media print{#${FOOTER_ELEMENT_ID}{display:block}}`;
        document.head.appendChild(printOnly);
        document.body.appendChild(footer);
      }

      const cleanup = () => {
        document.getElementById(STYLE_ELEMENT_ID)?.remove();
        document.getElementById(FOOTER_ELEMENT_ID)?.remove();
        document.getElementById(`${FOOTER_ELEMENT_ID}-vis`)?.remove();
        window.removeEventListener("afterprint", cleanup);
      };
      window.addEventListener("afterprint", cleanup);

      // Wait a beat so injected styles/layout settle before the print dialog
      // opens (spec §2: "waits a brief moment ... long enough for layout to settle").
      window.setTimeout(() => {
        window.print();
        // Fallback cleanup for browsers that don't fire `afterprint`.
        window.setTimeout(cleanup, 1000);
      }, 250);
    },
    [],
  );
}
