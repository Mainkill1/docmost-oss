import { IPagination, QueryParams } from "@/lib/types.ts";

/**
 * The rich document behind a template — the same node/mark tree the page
 * editor produces (ProseMirror/TipTap JSON). Kept structurally loose on
 * purpose so this module stays decoupled from the editor's internal schema;
 * the server is the authority that validates well-formedness.
 */
export type TemplateDocument = {
  type: string;
  content?: unknown[];
  [key: string]: unknown;
};

/** Embedded author summary returned alongside a template. */
export interface ITemplateCreator {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

/**
 * A reusable page blueprint. `content` is only populated by the endpoints that
 * return the full record (`/info`, `/create`, `/update`); the list endpoint
 * omits it to keep the gallery payload small.
 */
export interface ITemplate {
  id: string;
  title: string;
  description?: string | null;
  content?: TemplateDocument | null;
  icon?: string | null;
  /** Null ⇒ Global (workspace-wide). A UUID ⇒ bound to that space. */
  spaceId?: string | null;
  workspaceId: string;
  creatorId: string;
  lastUpdatedById?: string;
  creator?: ITemplateCreator;
  createdAt: string;
  updatedAt: string;
}

/**
 * Our own three-tier framing of a template's reach. The server data model is
 * binary (spaceId null vs. set); the "personal" tier is a purely client-side
 * refinement — a space-scoped template whose space is the viewer's personal
 * space. See {@link deriveTemplateTier}.
 */
export type TemplateTier = "personal" | "space" | "global";

/** POST /templates — cursor-paginated list, ordered by title then id. */
export interface IListTemplatesParams extends QueryParams {
  /** Restrict to one space; omit for the caller's full accessible set. */
  spaceId?: string;
}

/** POST /templates/info — fetch one full record (includes `content`). */
export interface ITemplateInfoParams {
  templateId: string;
}

/**
 * POST /templates/create.
 * Omit/empty `spaceId` to author a Global template (admins only, per §5).
 */
export interface ICreateTemplateInput {
  title: string;
  description?: string | null;
  content?: TemplateDocument | null;
  icon?: string | null;
  spaceId?: string | null;
}

/**
 * POST /templates/update. All fields but `templateId` are optional patches.
 * Note the scope semantics from the spec: omitting `spaceId` leaves scope
 * unchanged, whereas sending `null` moves the template to Global.
 */
export interface IUpdateTemplateInput {
  templateId: string;
  title?: string;
  description?: string | null;
  content?: TemplateDocument | null;
  icon?: string | null;
  spaceId?: string | null;
}

/** POST /templates/delete. */
export interface IDeleteTemplateInput {
  templateId: string;
}

/**
 * POST /templates/use — spawn a brand-new page from a template.
 * `parentPageId` (optional) nests the new page under an existing page that
 * must live in `spaceId`.
 */
export interface IUseTemplateInput {
  templateId: string;
  spaceId: string;
  parentPageId?: string;
}

/** Convenience alias for the paginated list envelope. */
export type ITemplateList = IPagination<ITemplate>;
