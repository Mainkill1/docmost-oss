import { getSpaceUrl } from "@/lib/config.ts";
import { IAuditChanges, IAuditLog } from "@/features/audit/types.ts";

export interface AuditChangeEntry {
  key: string;
  before: unknown;
  after: unknown;
  hasBefore: boolean;
  hasAfter: boolean;
}

/**
 * Flatten a changes object into per-key before/after entries, keyed by the union
 * of keys present in either side (spec §2.8). `hasBefore`/`hasAfter` let the UI
 * omit whichever side is absent.
 */
export function computeChangeEntries(
  changes?: IAuditChanges,
): AuditChangeEntry[] {
  const before = changes?.before ?? {};
  const after = changes?.after ?? {};
  const keys = Array.from(
    new Set([...Object.keys(before), ...Object.keys(after)]),
  );

  return keys.map((key) => ({
    key,
    before: before[key],
    after: after[key],
    hasBefore: Object.prototype.hasOwnProperty.call(before, key),
    hasAfter: Object.prototype.hasOwnProperty.call(after, key),
  }));
}

export function hasMetadata(entry: IAuditLog): boolean {
  return !!entry.metadata && Object.keys(entry.metadata).length > 0;
}

/**
 * An entry is expandable when it carries field changes or metadata (spec §2.7).
 * Entries with neither are not clickable and show no chevron.
 */
export function isAuditEntryExpandable(entry: IAuditLog): boolean {
  return computeChangeEntries(entry.changes).length > 0 || hasMetadata(entry);
}

/**
 * Resolve the Resource cell link target, or null for plain text (spec §2.10):
 *   group           → /settings/groups/<id>
 *   space | space_member → /s/<slug>   (only when a slug is present)
 *   everything else → not linked
 */
export function getAuditResourceLink(entry: IAuditLog): string | null {
  const { resourceType, resource } = entry;
  if (!resource) return null;

  if (resourceType === "group") {
    return `/settings/groups/${resource.id}`;
  }
  if (resourceType === "space" || resourceType === "space_member") {
    return resource.slug ? getSpaceUrl(resource.slug) : null;
  }
  return null;
}
