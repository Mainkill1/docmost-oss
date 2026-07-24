/**
 * Function registry: case-insensitive lookup keyed by lowercase name.
 *
 * A descriptor carries everything the picker (client) and the evaluator
 * (server) need: arity, param types, return type, category, doc, and the pure
 * implementation. The implementations are pure `(args, ctx) -> value` functions
 * and do NOT import the tree-walking evaluator, so this module is safe to expose
 * on the client surface.
 */

import type { CellValue, ParamType, ResultType } from "../types";

export type FnCategory = "math" | "string" | "date" | "logic" | "coercion";

/** Runtime context handed to function implementations. */
export interface FnContext {
  /** Evaluation "now" — fixed for a whole recompute pass for determinism. */
  now: Date;
}

export type FnImpl = (args: CellValue[], ctx: FnContext) => CellValue;

/** Return type: fixed, or inferred from the (already-inferred) arg types. */
export type ReturnTypeSpec =
  | ResultType
  | ((argTypes: ResultType[]) => ResultType);

export interface FnDescriptor {
  /** canonical name (display); lookup is case-insensitive. */
  name: string;
  category: FnCategory;
  /** minimum argument count. */
  minArgs: number;
  /** maximum argument count; null = variadic. */
  maxArgs: number | null;
  /**
   * Expected param types by position. For variadic functions the LAST entry
   * repeats for every extra argument. `any` / `variadic-any` accept anything.
   */
  paramTypes: ParamType[];
  returnType: ReturnTypeSpec;
  doc: string;
  impl: FnImpl;
}

const REGISTRY = new Map<string, FnDescriptor>();

/** Register a function descriptor (idempotent per lowercase name). */
export function register(desc: FnDescriptor): void {
  REGISTRY.set(desc.name.toLowerCase(), desc);
}

/** Case-insensitive lookup; undefined if unknown. */
export function lookupFn(name: string): FnDescriptor | undefined {
  return REGISTRY.get(name.toLowerCase());
}

/** All descriptors (for the picker / docs). Sorted by category then name. */
export function allFunctions(): FnDescriptor[] {
  return [...REGISTRY.values()].sort(
    (a, b) =>
      a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
  );
}

/** Expected param type at a given arg index (honors variadic repeat). */
export function paramTypeAt(desc: FnDescriptor, index: number): ParamType {
  if (desc.paramTypes.length === 0) return "any";
  const i = Math.min(index, desc.paramTypes.length - 1);
  return desc.paramTypes[i];
}
