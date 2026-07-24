/**
 * CLIENT entry point.
 *
 * Everything needed to AUTHOR and VALIDATE a formula without evaluating it:
 * parse (tokenize + parseRaw), resolve, typecheck, cycle-detect, format, and the
 * function registry (for the picker). This module MUST NOT import or export the
 * evaluator (src/eval.ts).
 */

export const BASE_FORMULA_INCLUDED = true;

// value + type model
export type {
  CellValue,
  PlainValue,
  ErrorCell,
  ErrorCode,
  ResultType,
  ParamType,
  PropTypeMap,
  NameToId,
} from "./types";
export {
  isError,
  makeError,
  firstError,
  errMissingProp,
  errTypeMismatch,
  errDivByZero,
  errDateInvalid,
  errDepthExceeded,
  errDependency,
} from "./error";

// ast
export type {
  AstNode,
  AstKind,
  NumberLiteral,
  StringLiteral,
  BooleanLiteral,
  NullLiteral,
  PropRef,
  PropNameRef,
  OperatorNode,
  IfNode,
  AndNode,
  OrNode,
  CallNode,
  BinaryOp,
  UnaryOp,
  ArithmeticOp,
  ComparisonOp,
} from "./ast";

// pipeline (author-time)
export { tokenize, MAX_SOURCE_LEN, TokenizeError } from "./tokenizer";
export type { Token, TokenType } from "./tokenizer";
export { parseRaw, ParseError, MAX_PARSE_DEPTH } from "./parser";
export { resolve, ResolveError } from "./resolver";
export type { ResolveResult } from "./resolver";
export { typecheck, TypecheckError } from "./typecheck";
export { format } from "./format";
export type { FormatOptions } from "./format";

// compile envelope
export {
  compile,
  parse,
  formatCompiled,
  type FormulaTypeOptions,
  type CompileOptions,
} from "./compile";

// dependency graph + cycle detection
export {
  BaseFormulaGraph,
  CycleError,
  type FormulaNodeInput,
} from "./graph";

// function registry (picker)
export {
  lookupFn,
  allFunctions,
  paramTypeAt,
  type FnCategory,
  type FnDescriptor,
  type FnContext,
  type ReturnTypeSpec,
} from "./functions";

// decimal helper (authoring-side formatting/validation)
export * as decimal from "./number";
