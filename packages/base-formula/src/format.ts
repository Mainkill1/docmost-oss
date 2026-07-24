/**
 * Pretty-printer: ast -> formula source. Output re-parses to an equivalent ast.
 *
 * Resolved `prop` nodes print as `{Name}` when an id->name map is supplied,
 * else as `{#id}`. Precedence-aware parenthesization keeps output minimal.
 */

import type { AstNode, BinaryOp } from "./ast";

export interface FormatOptions {
  /** property id -> display name; used to render resolved prop refs. */
  idToName?: Record<string, string>;
}

function prec(node: AstNode): number {
  if (node.kind !== "op") return 5;
  if (node.op === "!" || (node.op === "-" && node.args.length === 1)) return 4;
  switch (node.op) {
    case "*":
    case "/":
    case "%":
      return 3;
    case "+":
    case "-":
      return 2;
    default:
      return 1; // comparison
  }
}

function quoteString(s: string): string {
  return (
    '"' +
    s
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\n/g, "\\n")
      .replace(/\t/g, "\\t")
      .replace(/\r/g, "\\r") +
    '"'
  );
}

export function format(ast: AstNode, opts: FormatOptions = {}): string {
  const idToName = opts.idToName ?? {};

  const wrap = (child: AstNode, parentPrec: number, isRight: boolean): string => {
    const cp = prec(child);
    const need = isRight ? cp <= parentPrec : cp < parentPrec;
    const s = go(child);
    return need && child.kind === "op" ? `(${s})` : s;
  };

  const go = (node: AstNode): string => {
    switch (node.kind) {
      case "number":
        return String(node.value);
      case "string":
        return quoteString(node.value);
      case "boolean":
        return node.value ? "true" : "false";
      case "null":
        return "null";
      case "propName":
        return `{${node.name}}`;
      case "prop": {
        const name = idToName[node.id];
        return name !== undefined ? `{${name}}` : `{#${node.id}}`;
      }
      case "op": {
        if (node.args.length === 1) {
          const inner = wrap(node.args[0], prec(node), false);
          return node.op === "!" ? `!${inner}` : `-${inner}`;
        }
        const p = prec(node);
        const l = wrap(node.args[0], p, false);
        const r = wrap(node.args[1], p, true);
        return `${l} ${node.op as BinaryOp} ${r}`;
      }
      case "if": {
        const parts = [go(node.cond), go(node.then)];
        if (node.else) parts.push(go(node.else));
        return `if(${parts.join(", ")})`;
      }
      case "and":
        return `and(${node.args.map(go).join(", ")})`;
      case "or":
        return `or(${node.args.map(go).join(", ")})`;
      case "call":
        return `${node.name}(${node.args.map(go).join(", ")})`;
    }
  };

  return go(ast);
}
