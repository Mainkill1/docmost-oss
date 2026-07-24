/**
 * Recursive-descent parser -> RAW ast (property refs by name).
 *
 * Precedence (low -> high):
 *   comparison (== != > < >= <=)  [left-assoc]
 *   additive   (+ -)
 *   multiplicative (* / %)
 *   unary      (- ! not)
 *   primary    literals, prop refs, if/and/or, function calls, ( )
 *
 * `if(cond, then, else?)`, `and(a, b, ...)`, `or(a, b, ...)` are keyword call
 * forms producing dedicated short-circuit nodes. `not x` / `!x` are unary ops.
 *
 * DoS guard: nesting depth is capped at MAX_PARSE_DEPTH (throws ParseError).
 */

import type {
  AstNode,
  BinaryOp,
  ComparisonOp,
  ArithmeticOp,
} from "./ast";
import { tokenize, Token, TokenizeError } from "./tokenizer";

export const MAX_PARSE_DEPTH = 256;

export class ParseError extends Error {
  constructor(
    message: string,
    public pos: number,
  ) {
    super(message);
    this.name = "ParseError";
  }
}

const COMPARISON_OPS = new Set<string>(["==", "!=", ">", "<", ">=", "<="]);
const ADDITIVE_OPS = new Set<string>(["+", "-"]);
const MULTIPLICATIVE_OPS = new Set<string>(["*", "/", "%"]);

class Parser {
  private pos = 0;
  private depth = 0;

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.pos];
  }
  private next(): Token {
    return this.tokens[this.pos++];
  }
  private expect(type: Token["type"], what: string): Token {
    const t = this.peek();
    if (t.type !== type) {
      throw new ParseError(`Expected ${what} but got '${t.value || t.type}'`, t.pos);
    }
    return this.next();
  }

  private enter(): void {
    this.depth++;
    if (this.depth > MAX_PARSE_DEPTH) {
      throw new ParseError(
        `Formula nesting exceeds maximum depth ${MAX_PARSE_DEPTH}`,
        this.peek().pos,
      );
    }
  }
  private leave(): void {
    this.depth--;
  }

  parse(): AstNode {
    const expr = this.parseExpression();
    const t = this.peek();
    if (t.type !== "eof") {
      throw new ParseError(`Unexpected trailing '${t.value || t.type}'`, t.pos);
    }
    return expr;
  }

  private parseExpression(): AstNode {
    this.enter();
    try {
      return this.parseComparison();
    } finally {
      this.leave();
    }
  }

  private parseComparison(): AstNode {
    let left = this.parseAdditive();
    while (this.peek().type === "op" && COMPARISON_OPS.has(this.peek().value)) {
      const op = this.next().value as ComparisonOp;
      const right = this.parseAdditive();
      left = { kind: "op", op: op as BinaryOp, args: [left, right] };
    }
    return left;
  }

  private parseAdditive(): AstNode {
    let left = this.parseMultiplicative();
    while (this.peek().type === "op" && ADDITIVE_OPS.has(this.peek().value)) {
      const op = this.next().value as ArithmeticOp;
      const right = this.parseMultiplicative();
      left = { kind: "op", op: op as BinaryOp, args: [left, right] };
    }
    return left;
  }

  private parseMultiplicative(): AstNode {
    let left = this.parseUnary();
    while (
      this.peek().type === "op" &&
      MULTIPLICATIVE_OPS.has(this.peek().value)
    ) {
      const op = this.next().value as ArithmeticOp;
      const right = this.parseUnary();
      left = { kind: "op", op: op as BinaryOp, args: [left, right] };
    }
    return left;
  }

  private parseUnary(): AstNode {
    const t = this.peek();
    if (t.type === "op" && (t.value === "-" || t.value === "!")) {
      this.next();
      this.enter();
      try {
        const operand = this.parseUnary();
        return { kind: "op", op: t.value as "-" | "!", args: [operand] };
      } finally {
        this.leave();
      }
    }
    if (t.type === "keyword" && t.value === "not") {
      this.next();
      this.enter();
      try {
        const operand = this.parseUnary();
        return { kind: "op", op: "!", args: [operand] };
      } finally {
        this.leave();
      }
    }
    return this.parsePrimary();
  }

  private parsePrimary(): AstNode {
    const t = this.peek();

    switch (t.type) {
      case "number": {
        this.next();
        const value = Number(t.value);
        if (!Number.isFinite(value)) {
          throw new ParseError(`Invalid number '${t.value}'`, t.pos);
        }
        return { kind: "number", value };
      }
      case "string":
        this.next();
        return { kind: "string", value: t.value };
      case "prop":
        this.next();
        return { kind: "propName", name: t.value };
      case "lparen": {
        this.next();
        this.enter();
        try {
          const expr = this.parseComparison();
          this.expect("rparen", "')'");
          return expr;
        } finally {
          this.leave();
        }
      }
      case "keyword":
        return this.parseKeyword();
      case "ident": {
        this.next();
        // function call if followed by '(', else a single-word property name.
        if (this.peek().type === "lparen") {
          const args = this.parseArgList();
          return { kind: "call", name: t.value, args };
        }
        return { kind: "propName", name: t.value };
      }
      default:
        throw new ParseError(
          `Unexpected token '${t.value || t.type}'`,
          t.pos,
        );
    }
  }

  private parseKeyword(): AstNode {
    const t = this.next();
    switch (t.value) {
      case "true":
        return { kind: "boolean", value: true };
      case "false":
        return { kind: "boolean", value: false };
      case "null":
        return { kind: "null" };
      case "if": {
        const args = this.parseArgList();
        if (args.length < 2 || args.length > 3) {
          throw new ParseError(
            `if() expects 2 or 3 arguments, got ${args.length}`,
            t.pos,
          );
        }
        return {
          kind: "if",
          cond: args[0],
          then: args[1],
          else: args[2],
        };
      }
      case "and": {
        const args = this.parseArgList();
        if (args.length < 1) {
          throw new ParseError("and() expects at least 1 argument", t.pos);
        }
        return { kind: "and", args };
      }
      case "or": {
        const args = this.parseArgList();
        if (args.length < 1) {
          throw new ParseError("or() expects at least 1 argument", t.pos);
        }
        return { kind: "or", args };
      }
      default:
        throw new ParseError(`Unexpected keyword '${t.value}'`, t.pos);
    }
  }

  /** Parse a parenthesized, comma-separated argument list. */
  private parseArgList(): AstNode[] {
    this.expect("lparen", "'('");
    const args: AstNode[] = [];
    if (this.peek().type === "rparen") {
      this.next();
      return args;
    }
    this.enter();
    try {
      args.push(this.parseComparison());
      while (this.peek().type === "comma") {
        this.next();
        args.push(this.parseComparison());
      }
    } finally {
      this.leave();
    }
    this.expect("rparen", "')'");
    return args;
  }
}

/** Tokenize + parse into a RAW ast (property refs by name). */
export function parseRaw(source: string): AstNode {
  let tokens: Token[];
  try {
    tokens = tokenize(source);
  } catch (e) {
    if (e instanceof TokenizeError) {
      throw new ParseError(e.message, e.pos);
    }
    throw e;
  }
  return new Parser(tokens).parse();
}
