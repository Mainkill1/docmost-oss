/**
 * Bases realtime — local request echo registry (Unit I).
 *
 * Every base mutation stamps a fresh `requestId` (see `newRequestId` in
 * `use-base-mutations.ts`) that the server echoes back on the matching realtime
 * event. The mutating client has already applied that change optimistically and
 * will reconcile authoritative truth on its settle-invalidation, so it must
 * ignore its own echo to avoid double-applying it.
 *
 * This is a tiny, bounded, module-level registry shared between the mutation
 * hooks (which record ids here) and the realtime reconciler (which checks them).
 * Entries expire after a short TTL — long enough to cover the round trip, short
 * enough that the set never grows — and the set is hard-capped as a backstop.
 */

/** How long a locally-originated requestId stays "recent" (ms). */
const ECHO_TTL_MS = 15_000;

/** Hard cap on tracked ids (backstop against a burst; oldest evicted first). */
const MAX_TRACKED = 512;

/** id -> expiry timestamp (ms). Insertion order = age order for eviction. */
const recent = new Map<string, number>();

function sweep(now: number): void {
  for (const [id, expiry] of recent) {
    if (expiry <= now) recent.delete(id);
    else break; // Map preserves insertion order; first live entry ends the sweep.
  }
}

/** Record a requestId this client just originated. */
export function markLocalRequest(id: string | undefined): void {
  if (!id) return;
  const now = Date.now();
  sweep(now);
  // Re-insert at the tail so recency ordering holds.
  recent.delete(id);
  recent.set(id, now + ECHO_TTL_MS);
  while (recent.size > MAX_TRACKED) {
    const oldest = recent.keys().next().value as string | undefined;
    if (oldest === undefined) break;
    recent.delete(oldest);
  }
}

/**
 * True when `id` was originated locally within the TTL window — i.e. an inbound
 * realtime event carrying it is this client's own echo and should be skipped.
 * Non-consuming (a mutation can echo to several caches / listeners); ids age out
 * by TTL. requestIds are uuid v7 so a genuine remote event can never collide.
 */
export function isLocalRequest(id: string | undefined): boolean {
  if (!id) return false;
  const expiry = recent.get(id);
  if (expiry === undefined) return false;
  if (expiry <= Date.now()) {
    recent.delete(id);
    return false;
  }
  return true;
}
