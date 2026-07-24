/**
 * Logic functions: empty.
 * (if/and/or are AST nodes with short-circuit semantics, not registry functions.)
 */

import { register } from "./registry";
import { isEmptyValue } from "./helpers";

register({
  name: "empty",
  category: "logic",
  minArgs: 1,
  maxArgs: 1,
  paramTypes: ["any"],
  returnType: "boolean",
  doc: "empty(x) — true if x is null or a blank/whitespace-only string.",
  impl: (args) => isEmptyValue(args[0]),
});
