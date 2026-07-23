/**
 * Public API for the Templates feature — reusable page blueprints that spawn
 * new pages from saved content. Everything below is what the rest of the app
 * (routes, sidebar, space context menu) wires against at integration; internal
 * files are not part of the contract.
 *
 * Design note: this is an original, self-contained module. It refines the
 * server's binary scope (global vs. space) into a legible three-tier ladder
 * (personal → space → global) and adds a client-side "stale" garbage-collection
 * signal. Server-dependent ideas (fill-in placeholders, template-drift, real
 * usage analytics) are left as TODO(cleanroom) seams rather than half-built.
 */

// ── Types ──────────────────────────────────────────────────────────────────
export type {
  ITemplate,
  ITemplateCreator,
  ITemplateList,
  TemplateDocument,
  TemplateTier,
  ICreateTemplateInput,
  IUpdateTemplateInput,
  IDeleteTemplateInput,
  IUseTemplateInput,
  IListTemplatesParams,
  ITemplateInfoParams,
} from "@/features/template/types/template.types.ts";

// ── Data hooks (react-query) ─────────────────────────────────────────────────
export {
  useTemplatesQuery,
  useTemplateQuery,
  useCreateTemplateMutation,
  useUpdateTemplateMutation,
  useDeleteTemplateMutation,
  useUseTemplateMutation,
  templateListKey,
  templateInfoKey,
  TEMPLATE_LIST_KEY,
} from "@/features/template/queries/template-query.ts";

// ── Feature hooks ────────────────────────────────────────────────────────────
export {
  useTemplatePermissions,
  type ITemplatePermissions,
} from "@/features/template/hooks/use-template-permissions.ts";
export { useDeleteTemplateModal } from "@/features/template/hooks/use-delete-template-modal.ts";
export {
  useTemplateAutosave,
  type TemplateSaveStatus,
  type ITemplateDraft,
  TEMPLATE_AUTOSAVE_DELAY_MS,
} from "@/features/template/hooks/use-template-autosave.ts";

// ── Utilities ────────────────────────────────────────────────────────────────
export {
  deriveTemplateTier,
  templateTierRank,
  templateScopeLabel,
  templateTitle,
  isTemplateStale,
  templateMatchesQuery,
  personalSpaceResolver,
  TEMPLATE_STALE_AFTER_DAYS,
} from "@/features/template/utils/template.utils.ts";

// ── Components (mountable UI surfaces) ────────────────────────────────────────
export { TemplateGallery } from "@/features/template/components/template-gallery.tsx";
export { TemplateEditor } from "@/features/template/components/template-editor.tsx";
export { TemplatePickerModal } from "@/features/template/components/template-picker-modal.tsx";
export { CreateTemplateModal } from "@/features/template/components/create-template-modal.tsx";
export { TemplatePreviewModal } from "@/features/template/components/template-preview-modal.tsx";
export { UseTemplateModal } from "@/features/template/components/use-template-modal.tsx";
export { TemplateCard } from "@/features/template/components/template-card.tsx";
export { TemplateScopeBadge } from "@/features/template/components/template-scope-badge.tsx";
export { TemplateScopeSelect } from "@/features/template/components/template-scope-select.tsx";
