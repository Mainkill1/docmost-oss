/**
 * Compile pipeline: source -> parse -> resolve -> typecheck -> FormulaTypeOptions.
 *
 * FormulaTypeOptions is the compiled envelope stored in a formula property's
 * type_options (see the frozen wire contract in base.types.ts). It is produced
 * client-side (authoring/validation) and consumed server-side (evaluation).
 */

import type { AstNode } from "./ast";
import type { NameToId, PropTypeMap, ResultType } from "./types";
import { parseRaw } from "./parser";
import { resolve } from "./resolver";
import { typecheck } from "./typecheck";
import { format, FormatOptions } from "./format";

/** Mirrors the frozen `FormulaTypeOptions` wire contract (kept self-contained). */
export interface FormulaTypeOptions {
  source: string;
  /** resolved ast (prop refs by id). */
  ast: AstNode;
  resultType: ResultType;
  /** property ids this formula reads. */
  dependencies: string[];
  astVersion: 1;
  formatOptions?: Record<string, unknown>;
}

export interface CompileOptions {
  formatOptions?: Record<string, unknown>;
}

/**
 * Full compile. Throws on parse/resolve/typecheck errors (all catchable:
 * ParseError, ResolveError, TypecheckError). Returns the compiled envelope.
 */
export function compile(
  source: string,
  nameToId: NameToId,
  propTypes: PropTypeMap,
  opts: CompileOptions = {},
): FormulaTypeOptions {
  const raw = parseRaw(source);
  const { ast, dependencies } = resolve(raw, nameToId);
  const resultType = typecheck(ast, propTypes);
  return {
    source,
    ast,
    resultType,
    dependencies,
    astVersion: 1,
    formatOptions: opts.formatOptions,
  };
}

/** Parse only (tokenize + parseRaw) — a raw ast (prop refs by name). */
export function parse(source: string): AstNode {
  return parseRaw(source);
}

/** Pretty-print a compiled envelope's ast back to source. */
export function formatCompiled(
  compiled: FormulaTypeOptions,
  opts: FormatOptions = {},
): string {
  return format(compiled.ast, opts);
}
