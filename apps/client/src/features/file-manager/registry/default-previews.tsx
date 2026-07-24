/**
 * ============================================================================
 * Default preview providers  (PARTIAL / FRAMEWORK)
 * ----------------------------------------------------------------------------
 * Registers image / pdf / text providers through the preview registry. These
 * are intentionally minimal reference implementations that prove the seam —
 * richer providers (zoom/pan lightbox, paginated pdf, syntax-highlighted code,
 * office viewers) can be registered later without changing the shell.
 *
 * Call `registerDefaultPreviews()` once (idempotent) before mounting a
 * FileManager, or import for side effects. `useFileManager` calls it lazily.
 * ============================================================================
 */

import { useEffect, useState } from "react";
import { Image, Loader, ScrollArea, Text } from "@mantine/core";
import {
  registerPreviewProvider,
  type PreviewProps,
} from "./preview-registry";

function ImagePreview({ file, dense }: PreviewProps) {
  return (
    <Image
      src={file.url}
      alt={file.name}
      fit="contain"
      radius="sm"
      mah={dense ? 260 : "70vh"}
    />
  );
}

function PdfPreview({ file, dense }: PreviewProps) {
  // Browser-native PDF rendering; a paginated pdf.js provider can supersede
  // this by registering with a higher `priority`.
  return (
    <iframe
      title={file.name}
      src={file.url}
      style={{
        width: "100%",
        height: dense ? 320 : "70vh",
        border: "none",
        borderRadius: 4,
        background: "var(--mantine-color-body)",
      }}
    />
  );
}

const TEXT_PREVIEW_MAX_BYTES = 256 * 1024; // guardrail: don't slurp huge files

function TextPreview({ file, dense }: PreviewProps) {
  const [state, setState] = useState<{
    loading: boolean;
    content?: string;
    error?: boolean;
  }>({ loading: true });

  useEffect(() => {
    let cancelled = false;
    if (file.sizeBytes > TEXT_PREVIEW_MAX_BYTES) {
      setState({ loading: false, error: true });
      return;
    }
    setState({ loading: true });
    fetch(file.url, { credentials: "include" })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error("fetch failed"))))
      .then((text) => {
        if (!cancelled) setState({ loading: false, content: text });
      })
      .catch(() => {
        if (!cancelled) setState({ loading: false, error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [file.url, file.sizeBytes]);

  if (state.loading) return <Loader size="sm" />;
  if (state.error || state.content == null) {
    return (
      <Text size="sm" c="dimmed">
        Preview unavailable
      </Text>
    );
  }
  return (
    <ScrollArea.Autosize mah={dense ? 320 : "70vh"} type="auto">
      <Text
        component="pre"
        size="xs"
        style={{
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          fontFamily: "var(--mantine-font-family-monospace)",
          margin: 0,
        }}
      >
        {state.content}
      </Text>
    </ScrollArea.Autosize>
  );
}

let registered = false;

/** Idempotently register the built-in previews. */
export function registerDefaultPreviews(): void {
  if (registered) return;
  registered = true;

  registerPreviewProvider({
    id: "default-image",
    typeGroups: ["image"],
    Component: ImagePreview,
  });
  registerPreviewProvider({
    id: "default-pdf",
    typeGroups: ["pdf"],
    Component: PdfPreview,
  });
  registerPreviewProvider({
    id: "default-text",
    typeGroups: ["text"],
    Component: TextPreview,
  });
}
