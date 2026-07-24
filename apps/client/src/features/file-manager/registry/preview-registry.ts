import type { ComponentType } from "react";
import type { FileNode, FileTypeGroup } from "../types/file-manager.types";

/**
 * ============================================================================
 * FROZEN INTERFACE — Preview-provider registry
 * ----------------------------------------------------------------------------
 * Mirrors `features/base/registry/view-registry.ts`. The details/preview panel
 * resolves a renderer via `getPreviewProvider(node)` and never imports concrete
 * preview components — so image/pdf/text/… previews register independently and
 * new formats (audio waveform, code, office) drop in without touching the shell.
 *
 * FREEZE POLICY: additive only. `PreviewProps` may gain OPTIONAL fields;
 * required-shape changes are breaking.
 *
 * Resolution order:
 *   1. a provider that `canPreview(node)` (explicit predicate), else
 *   2. a provider registered for the node's `typeGroup`, else
 *   3. the caller's fallback (metadata-only panel).
 * ============================================================================
 */

export interface PreviewProps {
  file: FileNode;
  /** Compact rendering (side panel vs. full-screen lightbox). */
  dense?: boolean;
}

export interface PreviewProvider {
  /** Stable id for de-duping / debugging. */
  id: string;
  /** Type groups this provider claims by default. */
  typeGroups: FileTypeGroup[];
  /**
   * Optional fine-grained predicate (e.g. by extension/mime). When present it
   * takes precedence over `typeGroups` matching and lets several providers
   * share a group.
   */
  canPreview?: (file: FileNode) => boolean;
  Component: ComponentType<PreviewProps>;
  /** Higher wins when multiple providers match. Default 0. */
  priority?: number;
}

const registry: PreviewProvider[] = [];

/** Register a preview provider. Idempotent by `id`. */
export function registerPreviewProvider(provider: PreviewProvider): void {
  const idx = registry.findIndex((p) => p.id === provider.id);
  if (idx >= 0) registry[idx] = provider;
  else registry.push(provider);
}

/** Resolve the best provider for a file, or `undefined` (caller falls back). */
export function getPreviewProvider(file: FileNode): PreviewProvider | undefined {
  const candidates = registry
    .filter((p) =>
      p.canPreview ? p.canPreview(file) : p.typeGroups.includes(file.typeGroup),
    )
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  return candidates[0];
}

export function hasPreviewProvider(file: FileNode): boolean {
  return getPreviewProvider(file) !== undefined;
}

export function getAllPreviewProviders(): PreviewProvider[] {
  return [...registry];
}
