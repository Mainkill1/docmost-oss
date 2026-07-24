/**
 * AST node kinds for the formula engine.
 *
 * The parser produces a RAW ast where property references are by *name*
 * (`propName`). The resolver rewrites those into resolved `prop` nodes keyed by
 * property *id*. Both forms share the same node union so one evaluator/formatter
 * walks either — only prop refs differ.
 */

// ---------------------------------------------------------------------------
// Operators
// ---------------------------------------------------------------------------

export type ArithmeticOp = "+" | "-" | "*" | "/" | "%";
export type ComparisonOp = "==" | "!=" | ">" | "<" | ">=" | "<=";
export type BinaryOp = ArithmeticOp | ComparisonOp;
export type UnaryOp = "-" | "!"; // negate, logical not

// ---------------------------------------------------------------------------
// Nodes
// ---------------------------------------------------------------------------

export interface NumberLiteral {
  kind: "number";
  value: number;
}
export interface StringLiteral {
  kind: "string";
  value: string;
}
export interface BooleanLiteral {
  kind: "boolean";
  value: boolean;
}
export interface NullLiteral {
  kind: "null";
}

/** Resolved property reference (by id). */
export interface PropRef {
  kind: "prop";
  id: string;
}

/** Raw property reference (by name) — pre-resolve form. */
export interface PropNameRef {
  kind: "propName";
  name: string;
}

/**
 * N-ary operator node. Arithmetic/comparison binary ops have exactly two
 * operands; unary negate/not have one. Keeping it n-ary lets the parser fold
 * associative chains without changing shape.
 */
export interface OperatorNode {
  kind: "op";
  op: BinaryOp | UnaryOp;
  args: AstNode[];
}

/** if(cond, then, else) — else optional (defaults to null). Short-circuits. */
export interface IfNode {
  kind: "if";
  cond: AstNode;
  then: AstNode;
  else?: AstNode;
}

/** and(...) — short-circuit; false on first falsey. */
export interface AndNode {
  kind: "and";
  args: AstNode[];
}

/** or(...) — short-circuit; true on first truthy. */
export interface OrNode {
  kind: "or";
  args: AstNode[];
}

/** Function call into the registry (case-insensitive name kept as written). */
export interface CallNode {
  kind: "call";
  name: string;
  args: AstNode[];
}

export type AstNode =
  | NumberLiteral
  | StringLiteral
  | BooleanLiteral
  | NullLiteral
  | PropRef
  | PropNameRef
  | OperatorNode
  | IfNode
  | AndNode
  | OrNode
  | CallNode;

/** All node kind discriminants (handy for exhaustiveness). */
export type AstKind = AstNode["kind"];
