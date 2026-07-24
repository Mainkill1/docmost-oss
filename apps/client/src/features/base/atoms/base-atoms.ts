import { atom } from "jotai";
import { atomFamily } from "jotai/utils";
import type {
  IBase,
  IBaseReferences,
} from "@/features/base/types/base.types";

/**
 * Bases — core jotai state (Unit K).
 *
 * These atoms hold ephemeral, cross-component UI/session state. Server data
 * (base info, rows, views) lives in TanStack Query; atoms here store the
 * *current selection*, a denormalised reference store, and formula-recompute
 * progress — things that are not themselves fetched but are derived/pushed.
 */

// ---------------------------------------------------------------------------
// Active base + current view selection (per base page id)
// ---------------------------------------------------------------------------

/** The base whose page is currently mounted (mirror of the info query for
 *  non-hook consumers such as the socket reconciler). Null when none active. */
export const activeBaseAtom = atom(null as IBase | null);

/**
 * Current-view id per base page. `atomFamily` keyed by base pageId so multiple
 * embedded bases on one screen keep independent view selection. `null` means
 * "not yet chosen" — the resolver defaults it to the first view.
 */
export const currentViewIdAtomFamily = atomFamily((pageId: string) =>
  atom(null as string | null),
);

// ---------------------------------------------------------------------------
// Reference store (users / pages id -> info), merged from row-list responses
// ---------------------------------------------------------------------------

export interface ReferenceStore {
  users: NonNullable<IBaseReferences["users"]>;
  pages: NonNullable<IBaseReferences["pages"]>;
}

const emptyReferenceStore = (): ReferenceStore => ({ users: {}, pages: {} });

/**
 * Per-base reference store. Person/page/lastEditedBy cells store only ids; the
 * rows response ships a `references` side-table which `useBaseRows` merges here
 * so any renderer can resolve `id -> {name, avatarUrl}` / page preview without
 * an N+1 fetch. Merge is additive (new pages of rows extend, never clobber).
 */
export const referenceStoreAtomFamily = atomFamily((pageId: string) =>
  atom<ReferenceStore>(emptyReferenceStore()),
);

/**
 * Write-only helper: merge a `references` side-table into a base's store.
 * Additive — later pages augment earlier ones; same id is overwritten with the
 * fresher copy.
 */
export const mergeReferencesAtom = atom(
  null,
  (
    get,
    set,
    payload: { pageId: string; references?: IBaseReferences },
  ) => {
    const { pageId, references } = payload;
    if (!references || (!references.users && !references.pages)) return;
    const prev = get(referenceStoreAtomFamily(pageId));
    set(referenceStoreAtomFamily(pageId), {
      users: { ...prev.users, ...(references.users ?? {}) },
      pages: { ...prev.pages, ...(references.pages ?? {}) },
    });
  },
);

// ---------------------------------------------------------------------------
// Formula recompute status (pushed via WS in Unit I; polled by cells in F)
// ---------------------------------------------------------------------------

export type FormulaRecomputeState = "idle" | "running";

export interface FormulaRecomputeStatus {
  state: FormulaRecomputeState;
  /** property ids currently being recomputed, when the server reports them. */
  propertyIds?: string[];
  startedAt?: number;
}

const idleRecompute = (): FormulaRecomputeStatus => ({ state: "idle" });

/**
 * Per-base formula recompute status. Unit I flips this to `running` on
 * `base:formula:recompute:started` and back to `idle` on `:completed`; formula
 * cell renderers (Unit F) subscribe to show a "recomputing" affordance.
 */
export const formulaRecomputeAtomFamily = atomFamily((pageId: string) =>
  atom<FormulaRecomputeStatus>(idleRecompute()),
);
