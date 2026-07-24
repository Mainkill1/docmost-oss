/**
 * SERVER entry point.
 *
 * Re-exports the entire client authoring/validation surface PLUS the evaluator.
 * Only server-side code (recompute jobs) should import from here.
 */

export * from "./index.client";

// evaluator (server-only)
export {
  evaluate,
  MAX_EVAL_DEPTH,
  DEFAULT_RECURSION_DEPTH,
  type EvalContext,
  type Row,
} from "./eval";
