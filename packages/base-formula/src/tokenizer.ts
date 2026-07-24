/**
 * Tokenizer.
 *
 * Property references use two source forms:
 *   - `{Property Name}` — braced, may contain spaces/most chars (not `}`).
 *   - a bare identifier that is not a keyword and is not immediately followed
 *     by `(` — a single-word property name.
 * A bare identifier immediately followed by `(` is a function call.
 *
 * Keywords (case-insensitive): true false null and or if not.
 * Strings: single- or double-quoted with `\` escapes.
 *
 * DoS guard: source length is capped at MAX_SOURCE_LEN *before* scanning.
 */

export const MAX_SOURCE_LEN = 10_000;

export type TokenType =
  | "number"
  | "string"
  | "ident"
  | "keyword"
  | "prop" // braced property name
  | "op"
  | "lparen"
  | "rparen"
  | "comma"
  | "eof";

export interface Token {
  type: TokenType;
  value: string;
  /** char offset into source, for error messages. */
  pos: number;
}

export class TokenizeError extends Error {
  constructor(
    message: string,
    public pos: number,
  ) {
    super(message);
    this.name = "TokenizeError";
  }
}

const KEYWORDS = new Set(["true", "false", "null", "and", "or", "if", "not"]);

// Longest-first so `>=` beats `>`.
const MULTI_OPS = ["==", "!=", ">=", "<="];
const SINGLE_OPS = new Set(["+", "-", "*", "/", "%", ">", "<", "!"]);

function isDigit(c: string): boolean {
  return c >= "0" && c <= "9";
}
function isIdentStart(c: string): boolean {
  return /[A-Za-z_]/.test(c);
}
function isIdentPart(c: string): boolean {
  return /[A-Za-z0-9_]/.test(c);
}

export function tokenize(source: string): Token[] {
  if (source.length > MAX_SOURCE_LEN) {
    throw new TokenizeError(
      `Formula source exceeds ${MAX_SOURCE_LEN} characters`,
      0,
    );
  }

  const tokens: Token[] = [];
  let i = 0;
  const n = source.length;

  while (i < n) {
    const c = source[i];

    // whitespace
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      i++;
      continue;
    }

    // braced property name
    if (c === "{") {
      const start = i;
      i++;
      let name = "";
      while (i < n && source[i] !== "}") {
        name += source[i];
        i++;
      }
      if (i >= n) throw new TokenizeError("Unterminated { property name", start);
      i++; // consume }
      const trimmed = name.trim();
      if (trimmed === "")
        throw new TokenizeError("Empty property name", start);
      tokens.push({ type: "prop", value: trimmed, pos: start });
      continue;
    }

    // string literal
    if (c === '"' || c === "'") {
      const quote = c;
      const start = i;
      i++;
      let str = "";
      while (i < n && source[i] !== quote) {
        if (source[i] === "\\" && i + 1 < n) {
          const next = source[i + 1];
          str += unescape(next);
          i += 2;
        } else {
          str += source[i];
          i++;
        }
      }
      if (i >= n) throw new TokenizeError("Unterminated string", start);
      i++; // consume closing quote
      tokens.push({ type: "string", value: str, pos: start });
      continue;
    }

    // number
    if (isDigit(c) || (c === "." && isDigit(source[i + 1] ?? ""))) {
      const start = i;
      let num = "";
      while (i < n && isDigit(source[i])) {
        num += source[i];
        i++;
      }
      if (source[i] === ".") {
        num += ".";
        i++;
        while (i < n && isDigit(source[i])) {
          num += source[i];
          i++;
        }
      }
      // exponent
      if (source[i] === "e" || source[i] === "E") {
        let j = i + 1;
        let exp = source[i];
        if (source[j] === "+" || source[j] === "-") {
          exp += source[j];
          j++;
        }
        if (isDigit(source[j] ?? "")) {
          while (j < n && isDigit(source[j])) {
            exp += source[j];
            j++;
          }
          num += exp;
          i = j;
        }
      }
      tokens.push({ type: "number", value: num, pos: start });
      continue;
    }

    // identifier / keyword
    if (isIdentStart(c)) {
      const start = i;
      let id = "";
      while (i < n && isIdentPart(source[i])) {
        id += source[i];
        i++;
      }
      const lower = id.toLowerCase();
      if (KEYWORDS.has(lower)) {
        tokens.push({ type: "keyword", value: lower, pos: start });
      } else {
        tokens.push({ type: "ident", value: id, pos: start });
      }
      continue;
    }

    // parens / comma
    if (c === "(") {
      tokens.push({ type: "lparen", value: "(", pos: i });
      i++;
      continue;
    }
    if (c === ")") {
      tokens.push({ type: "rparen", value: ")", pos: i });
      i++;
      continue;
    }
    if (c === ",") {
      tokens.push({ type: "comma", value: ",", pos: i });
      i++;
      continue;
    }

    // operators (multi-char first)
    const two = source.slice(i, i + 2);
    if (MULTI_OPS.includes(two)) {
      tokens.push({ type: "op", value: two, pos: i });
      i += 2;
      continue;
    }
    if (SINGLE_OPS.has(c)) {
      tokens.push({ type: "op", value: c, pos: i });
      i++;
      continue;
    }

    throw new TokenizeError(`Unexpected character '${c}'`, i);
  }

  tokens.push({ type: "eof", value: "", pos: n });
  return tokens;
}

function unescape(ch: string): string {
  switch (ch) {
    case "n":
      return "\n";
    case "t":
      return "\t";
    case "r":
      return "\r";
    case "\\":
      return "\\";
    case '"':
      return '"';
    case "'":
      return "'";
    default:
      return ch;
  }
}
