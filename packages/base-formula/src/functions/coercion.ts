/**
 * Coercion functions: toNumber, toString.
 */

import { register } from "./registry";
import { asNumber, asString } from "./helpers";

register({
  name: "toNumber",
  category: "coercion",
  minArgs: 1,
  maxArgs: 1,
  paramTypes: ["any"],
  returnType: "number",
  doc: "toNumber(x) — coerce x to a number (errors if not numeric).",
  impl: (args) => asNumber(args[0]),
});

register({
  name: "toString",
  category: "coercion",
  minArgs: 1,
  maxArgs: 1,
  paramTypes: ["any"],
  returnType: "string",
  doc: "toString(x) — coerce x to its string form.",
  impl: (args) => asString(args[0]),
});
