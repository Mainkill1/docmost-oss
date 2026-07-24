/**
 * Reference-store access for person/page/lastEditedBy cells (Unit F2).
 *
 * Person/page cells store only ids; the rows response ships a `references`
 * side-table which `useBaseRows` merges into `referenceStoreAtomFamily`. These
 * hooks resolve `id -> {name, avatarUrl}` / page preview without an N+1 fetch.
 */

import { useAtomValue } from "jotai";
import {
  referenceStoreAtomFamily,
  type ReferenceStore,
} from "@/features/base/atoms/base-atoms";

/** The whole (merged) reference store for a base page. */
export function useReferenceStore(pageId: string): ReferenceStore {
  return useAtomValue(referenceStoreAtomFamily(pageId));
}

export interface ResolvedUser {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

export interface ResolvedPage {
  id: string;
  title: string | null;
  slugId?: string;
  icon?: string | null;
}

/** Resolve a user id via the store, falling back to a stub with the raw id. */
export function resolveUser(
  store: ReferenceStore,
  id: string,
): ResolvedUser {
  const u = store.users[id];
  return u ? { id, name: u.name, avatarUrl: u.avatarUrl } : { id, name: id };
}

/** Resolve a page id via the store, falling back to a stub with the raw id. */
export function resolvePage(
  store: ReferenceStore,
  id: string,
): ResolvedPage {
  const p = store.pages[id];
  return p ? p : { id, title: null };
}
