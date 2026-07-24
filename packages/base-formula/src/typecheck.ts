/**
 * Static typechecker: infers a FormulaResultType from a resolved ast and a
 * property-id -> result-type map. Also validates function existence and arity
 * (author-time errors). Param-type coercion is deferred to runtime, so param
 * types are not hard-enforced here — the engine coerces values at eval time.
 */

import type { AstNode } from "./ast";
import type { ResultType, PropTypeMap } from "./types";
import { lookupFn } from "./functions/registry";

export class TypecheckError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TypecheckError";
  }
}

/** Least upper bound of two result types (used for if/else branches). */
function unify(a: ResultType, b: ResultType): ResultType {
  if (a === b) return a;
  if (a === "null") return b;
  if (b === "null") return a;
  if (
    (a === "date" && b === "string") ||
    (a === "string" && b === "date")
  ) {
    return "string";
  }
  // No single-type union exists in the wire contract; fall back to string,
  // the widest displayable form.
  return "string";
}

const ARITHMETIC = new Set(["+", "-", "*", "/", "%"]);
const COMPARISON = new Set(["==", "!=", ">", "<", ">=", "<="]);

export function typecheck(ast: AstNode, propTypes: PropTypeMap): ResultType {
  const infer = (node: AstNode): ResultType => {
    switch (node.kind) {
      case "number":
        return "number";
      case "string":
        return "string";
      case "boolean":
        return "boolean";
      case "null":
        return "null";
      case "propName":
        throw new TypecheckError(
          `Unresolved property reference '${node.name}' (resolve before typecheck)`,
        );
      case "prop": {
        const t = propTypes[node.id];
        if (t === undefined) {
          throw new TypecheckError(`Unknown property id: ${node.id}`);
        }
        return t;
      }
      case "op": {
        // still type-walk operands for validation
        node.args.forEach(infer);
        if (node.op === "!") return "boolean";
        if (node.op === "-" && node.args.length === 1) return "number";
        if (ARITHMETIC.has(node.op)) return "number";
        if (COMPARISON.has(node.op)) return "boolean";
        throw new TypecheckError(`Unknown operator '${node.op}'`);
      }
      case "if": {
        infer(node.cond);
        const t = infer(node.then);
        const e = node.else ? infer(node.else) : "null";
        return unify(t, e);
      }
      case "and":
      case "or":
        node.args.forEach(infer);
        return "boolean";
      case "call": {
        const desc = lookupFn(node.name);
        if (!desc) {
          throw new TypecheckError(`Unknown function: ${node.name}`);
        }
        const argc = node.args.length;
        if (argc < desc.minArgs) {
          throw new TypecheckError(
            `${node.name}() expects at least ${desc.minArgs} argument(s), got ${argc}`,
          );
        }
        if (desc.maxArgs !== null && argc > desc.maxArgs) {
          throw new TypecheckError(
            `${node.name}() expects at most ${desc.maxArgs} argument(s), got ${argc}`,
          );
        }
        const argTypes = node.args.map(infer);
        return typeof desc.returnType === "function"
          ? desc.returnType(argTypes)
          : desc.returnType;
      }
    }
  };

  return infer(ast);
}
