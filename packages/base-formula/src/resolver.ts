/**
 * Resolver: RAW ast (prop refs by name) -> resolved ast (prop refs by id) plus
 * the ordered, de-duplicated dependency list.
 *
 * Property names are matched case/whitespace-insensitively to mirror the DB's
 * `unique(lower(trim(name)))` constraint. An unknown name is an author-time
 * error (ResolveError); a *deleted* property surfaces as MISSING_PROP at eval.
 */

import type { AstNode } from "./ast";
import type { NameToId } from "./types";

export class ResolveError extends Error {
  constructor(
    message: string,
    public propName: string,
  ) {
    super(message);
    this.name = "ResolveError";
  }
}

export interface ResolveResult {
  ast: AstNode;
  dependencies: string[];
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

/** Resolve a raw ast against a name->id map. */
export function resolve(raw: AstNode, nameToId: NameToId): ResolveResult {
  // Build a normalized lookup once.
  const lookup = new Map<string, string>();
  for (const [name, id] of Object.entries(nameToId)) {
    lookup.set(normalizeName(name), id);
  }

  const deps: string[] = [];
  const seen = new Set<string>();

  const walk = (node: AstNode): AstNode => {
    switch (node.kind) {
      case "number":
      case "string":
      case "boolean":
      case "null":
      case "prop":
        return node;
      case "propName": {
        const id = lookup.get(normalizeName(node.name));
        if (id === undefined) {
          throw new ResolveError(
            `Unknown property: ${node.name}`,
            node.name,
          );
        }
        if (!seen.has(id)) {
          seen.add(id);
          deps.push(id);
        }
        return { kind: "prop", id };
      }
      case "op":
        return { kind: "op", op: node.op, args: node.args.map(walk) };
      case "if":
        return {
          kind: "if",
          cond: walk(node.cond),
          then: walk(node.then),
          else: node.else ? walk(node.else) : undefined,
        };
      case "and":
        return { kind: "and", args: node.args.map(walk) };
      case "or":
        return { kind: "or", args: node.args.map(walk) };
      case "call":
        return { kind: "call", name: node.name, args: node.args.map(walk) };
    }
  };

  const ast = walk(raw);
  return { ast, dependencies: deps };
}
