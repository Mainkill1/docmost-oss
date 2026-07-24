import React, { type ComponentType } from "react";
import type {
  BaseViewType,
  IBase,
  IBaseView,
} from "@/features/base/types/base.types";

/**
 * ============================================================================
 * FROZEN INTERFACE — View-renderer registry (Unit K)
 * ----------------------------------------------------------------------------
 * Unit D (table) and Unit E (kanban) each register a `ViewRenderer` for their
 * `BaseViewType`. The base-page shell resolves the body via `getViewRenderer`
 * and never imports D/E directly, so views can land independently.
 *
 * FREEZE POLICY: additive only. `BaseViewProps` / `ViewToolbarProps` may gain
 * OPTIONAL fields; required-shape changes are breaking and coordinated with D/E.
 *
 * A view component OWNS its own data fetching (it calls `useBaseRows` etc.
 * keyed by `base.pageId` + the current view/draft). The shell passes it the
 * resolved base + view and the embedded flag only.
 * ============================================================================
 */

export interface BaseViewProps {
  base: IBase;
  view: IBaseView;
  /** compact rendering inside another page (base-embed node). */
  embedded?: boolean;
}

/** Extra toolbar controls a view contributes to the shell's toolbar slot. */
export interface ViewToolbarProps {
  base: IBase;
  view: IBaseView;
  embedded?: boolean;
}

export interface ViewRenderer {
  type: BaseViewType;
  ViewComponent: ComponentType<BaseViewProps>;
  /** optional per-view toolbar controls (e.g. kanban group-by picker). */
  ToolbarExtras?: ComponentType<ViewToolbarProps>;
}

const registry = new Map<BaseViewType, ViewRenderer>();

/** Units D/E call this to register their renderer. */
export function registerView(renderer: ViewRenderer): void {
  registry.set(renderer.type, renderer);
}

/**
 * Resolve a renderer for `type`. Never returns undefined: unregistered types
 * (including `calendar`, and `table`/`kanban` before D/E land) fall back to a
 * "View coming soon" placeholder so the shell always renders.
 */
export function getViewRenderer(type: BaseViewType): ViewRenderer {
  return registry.get(type) ?? makePlaceholderRenderer(type);
}

export function getAllViewRenderers(): ViewRenderer[] {
  return Array.from(registry.values());
}

export function hasViewRenderer(type: BaseViewType): boolean {
  return registry.has(type);
}

// ---------------------------------------------------------------------------
// Placeholder renderer for unregistered view types
// ---------------------------------------------------------------------------

const PlaceholderView: ComponentType<BaseViewProps> = (props) =>
  React.createElement(
    "div",
    {
      className: "base-view-placeholder",
      style: {
        padding: "2rem",
        textAlign: "center",
        color: "var(--mantine-color-dimmed)",
      },
    },
    // Not translated here to keep the registry hook-free / React-import-only;
    // the real views (D/E) own their i18n. This is a dev-visible stopgap.
    `"${props.view.name}" (${props.view.type}) — view coming soon`,
  );

function makePlaceholderRenderer(type: BaseViewType): ViewRenderer {
  return { type, ViewComponent: PlaceholderView };
}
