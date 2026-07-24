/**
 * SERVER-ONLY evaluator. Walks a resolved ast against one row's cell values and
 * returns a CellValue. Never throws for formula-level problems — every failure
 * degrades to an in-band ErrorCell that propagates to dependents.
 *
 * DoS guards:
 *   - hard ceiling MAX_EVAL_DEPTH (512); effective limit = min(requested, 512),
 *     defaulting to DEFAULT_RECURSION_DEPTH (64). Exceeding it yields a
 *     DEPTH_EXCEEDED error cell (not a throw).
 * Memoization:
 *   - per-property results are cached for the duration of one row evaluation,
 *     so repeated references to a property don't re-read/re-coerce it.
 *
 * This module must never be imported by the client entry point.
 */

import type { AstNode } from "./ast";
import type { CellValue } from "./types";
import {
  isError,
  errMissingProp,
  errDivByZero,
  errTypeMismatch,
  errDepthExceeded,
  firstError,
} from "./error";
import * as D from "./number";
import { lookupFn, FnContext } from "./functions/registry";
import { asDec, truthy } from "./functions/helpers";

export const MAX_EVAL_DEPTH = 512;
export const DEFAULT_RECURSION_DEPTH = 64;

export interface EvalContext {
  /** evaluation "now"; fixed for the whole pass. Defaults to new Date(). */
  now?: Date;
  /** requested recursion limit; clamped to [1, MAX_EVAL_DEPTH]. */
  maxDepth?: number;
  /**
   * Known property ids. If provided, a prop ref not in this set yields
   * MISSING_PROP; otherwise an absent cell is treated as an empty (null) value.
   */
  knownPropIds?: ReadonlySet<string>;
}

/** A row's cells keyed by property id. */
export type Row = Record<string, CellValue | undefined>;

const ARITHMETIC = new Set(["+", "-", "*", "/", "%"]);

export function evaluate(ast: AstNode, row: Row, ctx: EvalContext = {}): CellValue {
  const limit = Math.max(
    1,
    Math.min(ctx.maxDepth ?? DEFAULT_RECURSION_DEPTH, MAX_EVAL_DEPTH),
  );
  const fnCtx: FnContext = { now: ctx.now ?? new Date() };
  const memo = new Map<string, CellValue>();

  const readProp = (id: string): CellValue => {
    if (memo.has(id)) return memo.get(id)!;
    let value: CellValue;
    if (ctx.knownPropIds && !ctx.knownPropIds.has(id)) {
      value = errMissingProp(id);
    } else {
      const raw = row[id];
      value = raw === undefined ? null : raw;
    }
    memo.set(id, value);
    return value;
  };

  const walk = (node: AstNode, depth: number): CellValue => {
    if (depth > limit) return errDepthExceeded();

    switch (node.kind) {
      case "number":
        return node.value;
      case "string":
        return node.value;
      case "boolean":
        return node.value;
      case "null":
        return null;
      case "propName":
        // A raw (unresolved) ast reached the evaluator — treat as missing.
        return errMissingProp(node.name);
      case "prop":
        return readProp(node.id);

      case "op":
        return evalOp(node, depth);

      case "if": {
        const c = walk(node.cond, depth + 1);
        const t = truthy(c);
        if (isError(t)) return t;
        if (t) return walk(node.then, depth + 1);
        return node.else ? walk(node.else, depth + 1) : null;
      }

      case "and": {
        for (const arg of node.args) {
          const v = walk(arg, depth + 1);
          const t = truthy(v);
          if (isError(t)) return t;
          if (!t) return false;
        }
        return true;
      }

      case "or": {
        for (const arg of node.args) {
          const v = walk(arg, depth + 1);
          const t = truthy(v);
          if (isError(t)) return t;
          if (t) return true;
        }
        return false;
      }

      case "call": {
        const desc = lookupFn(node.name);
        if (!desc) return errTypeMismatch(`Unknown function: ${node.name}`);
        const argc = node.args.length;
        if (
          argc < desc.minArgs ||
          (desc.maxArgs !== null && argc > desc.maxArgs)
        ) {
          return errTypeMismatch(`Wrong number of arguments to ${node.name}()`);
        }
        const argv = node.args.map((a) => walk(a, depth + 1));
        const err = firstError(argv);
        if (err) return err;
        return desc.impl(argv, fnCtx);
      }
    }
  };

  const evalOp = (
    node: Extract<AstNode, { kind: "op" }>,
    depth: number,
  ): CellValue => {
    // unary
    if (node.args.length === 1) {
      const v = walk(node.args[0], depth + 1);
      if (isError(v)) return v;
      if (node.op === "!") {
        const t = truthy(v);
        return isError(t) ? t : !t;
      }
      // unary minus
      const d = asDec(v);
      if (isError(d)) return d;
      return D.decToNumber(D.neg(d));
    }

    const a = walk(node.args[0], depth + 1);
    if (isError(a)) return a;
    const b = walk(node.args[1], depth + 1);
    if (isError(b)) return b;

    if (ARITHMETIC.has(node.op)) return arithmetic(node.op, a, b);
    return comparison(node.op, a, b);
  };

  return walk(ast, 1);
}

// ---------------------------------------------------------------------------
// Operator helpers
// ---------------------------------------------------------------------------

function arithmetic(op: string, a: CellValue, b: CellValue): CellValue {
  const da = asDec(a);
  if (isError(da)) return da;
  const db = asDec(b);
  if (isError(db)) return db;
  try {
    switch (op) {
      case "+":
        return D.decToNumber(D.add(da, db));
      case "-":
        return D.decToNumber(D.sub(da, db));
      case "*":
        return D.decToNumber(D.mul(da, db));
      case "/":
        return D.decToNumber(D.div(da, db));
      case "%":
        return D.decToNumber(D.mod(da, db));
    }
  } catch {
    return errDivByZero();
  }
  return errTypeMismatch(`Unknown operator ${op}`);
}

function comparison(op: string, a: CellValue, b: CellValue): CellValue {
  if (op === "==" || op === "!=") {
    const eq = valuesEqual(a, b);
    return op === "==" ? eq : !eq;
  }
  const c = orderCompare(a, b);
  if (isError(c)) return c;
  switch (op) {
    case ">":
      return c > 0;
    case "<":
      return c < 0;
    case ">=":
      return c >= 0;
    case "<=":
      return c <= 0;
  }
  return errTypeMismatch(`Unknown operator ${op}`);
}

function valuesEqual(a: CellValue, b: CellValue): boolean {
  if (a === null || b === null) return a === b;
  if (typeof a === "number" && typeof b === "number") {
    return D.cmp(D.toDec(a), D.toDec(b)) === 0;
  }
  if (typeof a === "boolean" && typeof b === "boolean") return a === b;
  if (typeof a === "string" && typeof b === "string") return a === b;
  // mixed concrete types are never equal
  return false;
}

function orderCompare(a: CellValue, b: CellValue): number | ReturnType<typeof errTypeMismatch> {
  if (typeof a === "number" && typeof b === "number") {
    return D.cmp(D.toDec(a), D.toDec(b));
  }
  if (typeof a === "string" && typeof b === "string") {
    // ISO-8601 UTC strings sort chronologically under lexical order.
    return a < b ? -1 : a > b ? 1 : 0;
  }
  if (typeof a === "boolean" && typeof b === "boolean") {
    return (a ? 1 : 0) - (b ? 1 : 0);
  }
  // try numeric coercion for mixed operands
  const da = asDec(a);
  const db = asDec(b);
  if (!isError(da) && !isError(db)) return D.cmp(da, db);
  return errTypeMismatch("Incomparable operand types");
}
