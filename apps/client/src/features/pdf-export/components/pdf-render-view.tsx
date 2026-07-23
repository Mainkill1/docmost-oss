import React, { useEffect, useMemo } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import ReadonlyPageEditor from "@/features/editor/readonly-page-editor.tsx";
import { usePdfRenderQuery } from "@/features/pdf-export/queries/pdf-export-queries.ts";
import {
  PdfExportTheme,
  PdfPageSize,
  PDF_RENDER_SIZE_PARAM,
  PDF_RENDER_THEME_PARAM,
  PDF_RENDER_TOKEN_PARAM,
} from "@/features/pdf-export/types.ts";
import { getPdfThemePreset } from "@/features/pdf-export/print/pdf-print-themes.ts";
import { getApiErrorMessage } from "@/lib/api-error.ts";

/**
 * The isolated render view a headless browser loads to capture one page as PDF
 * (spec §2a). It is authenticated by the `token` query param — not a session —
 * and renders ONLY the title + body in a centred, fixed-width, zero-padding
 * surface sized for print. It is intentionally kept out of normal navigation.
 *
 * Behaviour contract (spec §2a, §7):
 *  - Missing page id or token -> plain "Missing page ID or token" text.
 *  - While loading -> render nothing (blank) so the capture waits for content.
 *  - On fetch/HTTP failure -> plain error text.
 *  - On success -> set document.title to the page title (so the captured file
 *    gets a sensible name) and render the read-only viewer in printMode, which
 *    strips interactive table helpers.
 *
 * Differentiation: the view honours our optional `theme`/`size` query params to
 * apply the same curated print stylesheet the client print path uses, so a
 * server capture and a browser print of the same page look identical.
 */
export default function PdfRenderView() {
  const { pageId } = useParams<{ pageId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get(PDF_RENDER_TOKEN_PARAM) ?? undefined;

  const theme = (searchParams.get(PDF_RENDER_THEME_PARAM) ??
    "report") as PdfExportTheme;
  const size = (searchParams.get(PDF_RENDER_SIZE_PARAM) ?? "a4") as PdfPageSize;

  const themeCss = useMemo(
    () => getPdfThemePreset(theme).buildCss(size),
    [theme, size],
  );

  const hasInputs = Boolean(pageId && token);
  const { data, isLoading, isError, error } = usePdfRenderQuery(pageId, token);

  // Set the document title so the headless capture names the PDF sensibly.
  useEffect(() => {
    if (data?.title) {
      document.title = data.title;
    }
  }, [data?.title]);

  if (!hasInputs) {
    return <PlainMessage>Missing page ID or token</PlainMessage>;
  }

  if (isError) {
    return <PlainMessage>{getApiErrorMessage(error)}</PlainMessage>;
  }

  // Blank until content arrives — the capture must wait (spec §7).
  if (isLoading || !data) {
    return null;
  }

  return (
    <>
      <style>{themeCss}</style>
      <div className="pdf-render-surface" data-pdf-theme={theme}>
        <ReadonlyPageEditor
          title={data.title}
          content={data.content}
          pageId={data.pageId}
          printMode
        />
      </div>
    </>
  );
}

function PlainMessage({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ padding: 16, fontFamily: "system-ui, sans-serif" }}>
      {children}
    </div>
  );
}
