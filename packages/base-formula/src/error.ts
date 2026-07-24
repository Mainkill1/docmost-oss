/**
 * ErrorCell constructors and propagation helpers.
 *
 * Errors are in-band values (see types.ts). Any operation that receives an
 * error argument short-circuits and forwards a DEPENDENCY_ERROR (or the error
 * itself), so a single bad cell taints everything downstream without throwing.
 */

import type { CellValue, ErrorCell, ErrorCode } from "./types";

/** Type guard: is a value an {@link ErrorCell}? */
export function isError(v: unknown): v is ErrorCell {
  return (
    typeof v === "object" &&
    v !== null &&
    (v as ErrorCell).__err !== undefined &&
    (v as ErrorCell).v === 1
  );
}

/** Build an error cell with the given code and message. */
export function makeError(code: ErrorCode, msg: string): ErrorCell {
  return { __err: code, msg, v: 1 };
}

export const errMissingProp = (name: string): ErrorCell =>
  makeError("MISSING_PROP", `Unknown property: ${name}`);

export const errTypeMismatch = (msg: string): ErrorCell =>
  makeError("TYPE_MISMATCH", msg);

export const errDivByZero = (): ErrorCell =>
  makeError("DIV_BY_ZERO", "Division by zero");

export const errDateInvalid = (msg = "Invalid date"): ErrorCell =>
  makeError("DATE_INVALID", msg);

export const errDepthExceeded = (): ErrorCell =>
  makeError("DEPTH_EXCEEDED", "Maximum evaluation depth exceeded");

export const errDependency = (): ErrorCell =>
  makeError("DEPENDENCY_ERROR", "A referenced value is in error");

/**
 * Return the first error found among `values`, or undefined if none.
 * Used to propagate an upstream error before doing any real work.
 */
export function firstError(values: readonly CellValue[]): ErrorCell | undefined {
  for (const v of values) {
    if (isError(v)) return v;
  }
  return undefined;
}
