/**
 * Value model and shared type definitions for the base-formula engine.
 *
 * Clean-room implementation from docs/reimpl/base-spec.md §4. No product source
 * was consulted. The wire-level result type mirrors `FormulaResultType` in
 * apps/client/src/features/base/types/base.types.ts.
 */

// ---------------------------------------------------------------------------
// Error cells (in-band, distinguishable, propagating)
// ---------------------------------------------------------------------------

/** Machine-readable error codes carried by an {@link ErrorCell}. */
export type ErrorCode =
  | "MISSING_PROP"
  | "TYPE_MISMATCH"
  | "DIV_BY_ZERO"
  | "DATE_INVALID"
  | "DEPTH_EXCEEDED"
  | "DEPENDENCY_ERROR";

/**
 * An error value that flows through the value model instead of being thrown.
 * `v` is a schema version so persisted/serialized error cells can evolve.
 */
export interface ErrorCell {
  __err: ErrorCode;
  msg: string;
  v: 1;
}

// ---------------------------------------------------------------------------
// Runtime value model
// ---------------------------------------------------------------------------

/**
 * A cell value as seen by the evaluator. Dates are ISO-8601 UTC strings, so
 * they share the `string` slot; typing distinguishes them upstream.
 */
export type CellValue = number | string | boolean | null | ErrorCell;

/** Values that are not errors (the "good" branch of {@link CellValue}). */
export type PlainValue = number | string | boolean | null;

// ---------------------------------------------------------------------------
// Static type system (typecheck + function signatures)
// ---------------------------------------------------------------------------

/**
 * Result/param types. Mirrors the wire `FormulaResultType` plus the special
 * `any` / `variadic-any` markers used only inside function signatures.
 */
export type ResultType = "number" | "string" | "boolean" | "date" | "null";

/** A param slot type: a concrete {@link ResultType} or a wildcard. */
export type ParamType = ResultType | "any" | "variadic-any";

/** Map of property id -> its declared/static result type. */
export type PropTypeMap = Record<string, ResultType>;

/** Map of property name -> property id (used by the resolver). */
export type NameToId = Record<string, string>;
