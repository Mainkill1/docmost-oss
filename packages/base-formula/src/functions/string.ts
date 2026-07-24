/**
 * String functions: concat, length, contains, lower, upper, trim.
 */

import type { CellValue, ErrorCell } from "../types";
import { isError } from "../error";
import { register } from "./registry";
import { asString } from "./helpers";

register({
  name: "concat",
  category: "string",
  minArgs: 1,
  maxArgs: null,
  paramTypes: ["variadic-any"],
  returnType: "string",
  doc: "concat(...) — join all arguments as strings.",
  impl: (args) => {
    let out = "";
    for (const a of args) {
      const s = asString(a);
      if (isError(s)) return s;
      out += s;
    }
    return out;
  },
});

register({
  name: "length",
  category: "string",
  minArgs: 1,
  maxArgs: 1,
  paramTypes: ["any"],
  returnType: "number",
  doc: "length(x) — number of characters in the string form of x.",
  impl: (args) => {
    const s = asString(args[0]);
    if (isError(s)) return s;
    return s.length;
  },
});

register({
  name: "contains",
  category: "string",
  minArgs: 2,
  maxArgs: 2,
  paramTypes: ["any", "any"],
  returnType: "boolean",
  doc: "contains(haystack, needle) — true if needle occurs in haystack.",
  impl: (args) => {
    const hay = asString(args[0]);
    if (isError(hay)) return hay;
    const needle = asString(args[1]);
    if (isError(needle)) return needle;
    return hay.includes(needle);
  },
});

register({
  name: "lower",
  category: "string",
  minArgs: 1,
  maxArgs: 1,
  paramTypes: ["any"],
  returnType: "string",
  doc: "lower(x) — lowercase.",
  impl: (args) => {
    const s = asString(args[0]);
    if (isError(s)) return s;
    return s.toLowerCase();
  },
});

register({
  name: "upper",
  category: "string",
  minArgs: 1,
  maxArgs: 1,
  paramTypes: ["any"],
  returnType: "string",
  doc: "upper(x) — uppercase.",
  impl: (args) => {
    const s = asString(args[0]);
    if (isError(s)) return s;
    return s.toUpperCase();
  },
});

register({
  name: "trim",
  category: "string",
  minArgs: 1,
  maxArgs: 1,
  paramTypes: ["any"],
  returnType: "string",
  doc: "trim(x) — remove leading/trailing whitespace.",
  impl: (args): CellValue | ErrorCell => {
    const s = asString(args[0]);
    if (isError(s)) return s;
    return s.trim();
  },
});
