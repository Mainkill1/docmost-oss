import type { TFunction } from "i18next";
import { ISpace } from "@/features/space/types/space.types.ts";
import {
  ITemplate,
  TemplateTier,
} from "@/features/template/types/template.types.ts";

/**
 * Number of days without an update after which a template is treated as
 * "stale" and surfaced for garbage-collection. Client-side heuristic — the
 * real fix (a server-tracked usage count / last-used timestamp) is deferred;
 * see the TODO(cleanroom) in template-query.ts.
 */
export const TEMPLATE_STALE_AFTER_DAYS = 90;

/** Display title for a template, with the shared "Untitled" fallback. */
export function templateTitle(
  title: string | null | undefined,
  t: TFunction,
): string {
  return title?.trim() || t("Untitled");
}

/**
 * Our three-tier framing (personal → space → global). The server model is
 * binary (spaceId null vs. set); we refine a space-scoped template to
 * "personal" when its space is a personal space, so the gallery can present a
 * legible promotion ladder rather than a flat global/space split.
 *
 * `isPersonalSpace` is a resolver so callers can back it by whatever space
 * data they already hold (a lookup map, the spaces list, etc.) without this
 * util fetching anything itself.
 */
export function deriveTemplateTier(
  template: Pick<ITemplate, "spaceId">,
  isPersonalSpace?: (spaceId: string) => boolean,
): TemplateTier {
  if (!template.spaceId) return "global";
  if (isPersonalSpace?.(template.spaceId)) return "personal";
  return "space";
}

/** Rank used to order tiers on the promotion ladder (personal is "lowest"). */
export function templateTierRank(tier: TemplateTier): number {
  switch (tier) {
    case "personal":
      return 0;
    case "space":
      return 1;
    case "global":
      return 2;
  }
}

/**
 * Human label for a template's scope. Prefers the concrete space name when we
 * can resolve it; falls back to the tier's generic label otherwise.
 */
export function templateScopeLabel(
  template: Pick<ITemplate, "spaceId">,
  t: TFunction,
  opts?: { spaceName?: string; isPersonalSpace?: (id: string) => boolean },
): string {
  const tier = deriveTemplateTier(template, opts?.isPersonalSpace);
  if (tier === "global") return t("Global");
  if (tier === "personal") return opts?.spaceName ?? t("Personal");
  return opts?.spaceName ?? t("Space");
}

/**
 * Whether a template looks abandoned (no update in {@link
 * TEMPLATE_STALE_AFTER_DAYS} days). Powers the gallery's garbage-collection
 * affordance so admins can retire dead blueprints — a gap none of the studied
 * leaders help with. Purely derived from `updatedAt`; no server support needed.
 */
export function isTemplateStale(
  template: Pick<ITemplate, "updatedAt">,
  now: Date = new Date(),
): boolean {
  const updated = new Date(template.updatedAt).getTime();
  if (Number.isNaN(updated)) return false;
  const ageMs = now.getTime() - updated;
  return ageMs > TEMPLATE_STALE_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

/**
 * Client-side title filter used by the in-context picker (§2.5), matching the
 * server's case/accent-insensitive substring behaviour closely enough for the
 * already-loaded set. Accent folding via NFD + combining-mark strip.
 */
export function templateMatchesQuery(
  template: Pick<ITemplate, "title" | "description">,
  query: string,
): boolean {
  const needle = foldText(query);
  if (!needle) return true;
  const haystack = `${template.title ?? ""} ${template.description ?? ""}`;
  return foldText(haystack).includes(needle);
}

function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Build a fast personal-space resolver from a spaces list. */
export function personalSpaceResolver(
  spaces: ISpace[] | undefined,
): (spaceId: string) => boolean {
  const ids = new Set(
    (spaces ?? []).filter((s) => s.isPersonal).map((s) => s.id),
  );
  return (spaceId: string) => ids.has(spaceId);
}
