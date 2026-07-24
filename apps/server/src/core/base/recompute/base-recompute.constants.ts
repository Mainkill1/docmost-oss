/**
 * Tunables for the bounded formula recompute pipeline (Work Unit C).
 *
 * The whole design is "targeted, never a full-table sweep": we recompute only
 * the formula cells that a change can affect, and when a change does span all
 * rows (a formula was created/edited) we drain those rows through a keyset
 * cursor in bounded batches so the base is never materialized in RAM.
 */

/** Rows pulled per keyset batch when recomputing across all rows of a base. */
export const RECOMPUTE_ROW_BATCH = 200;

/**
 * Max number of bases whose dependency graph we keep resident. The graph is
 * tiny (a few formula nodes) but we still cap the map so a workspace with many
 * bases cannot grow it without bound. Evicted on overflow (oldest first) and on
 * any schema change to the base.
 */
export const GRAPH_CACHE_MAX_BASES = 256;

/**
 * Depth ceiling handed to the evaluator per row. Kept below the engine's hard
 * MAX_EVAL_DEPTH; the engine degrades to a DEPTH_EXCEEDED error cell rather than
 * throwing if a formula somehow nests deeper.
 */
export const RECOMPUTE_EVAL_DEPTH = 64;
