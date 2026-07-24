/**
 * Math functions. All arithmetic flows through the decimal module so results
 * are deterministic (no binary-float drift). Results are returned as JS numbers.
 */

import type { CellValue, ErrorCell } from "../types";
import { isError, errDivByZero, errTypeMismatch } from "../error";
import * as D from "../number";
import { register } from "./registry";
import { asDec } from "./helpers";

/** Coerce every arg to a decimal; return the first error if any. */
function decs(args: CellValue[]): D.Dec[] | ErrorCell {
  const out: D.Dec[] = [];
  for (const a of args) {
    const d = asDec(a);
    if (isError(d)) return d;
    out.push(d);
  }
  return out;
}

function num(d: D.Dec): number {
  return D.decToNumber(d);
}

register({
  name: "round",
  category: "math",
  minArgs: 1,
  maxArgs: 2,
  paramTypes: ["number", "number"],
  returnType: "number",
  doc: "round(x, digits=0) — round to given decimal places (ties away from zero).",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    const digits = args.length > 1 ? Math.trunc(num(ds[1])) : 0;
    return num(D.round(ds[0], digits));
  },
});

register({
  name: "floor",
  category: "math",
  minArgs: 1,
  maxArgs: 2,
  paramTypes: ["number", "number"],
  returnType: "number",
  doc: "floor(x, digits=0) — round down toward -infinity.",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    const digits = args.length > 1 ? Math.trunc(num(ds[1])) : 0;
    return num(D.floor(ds[0], digits));
  },
});

register({
  name: "ceil",
  category: "math",
  minArgs: 1,
  maxArgs: 2,
  paramTypes: ["number", "number"],
  returnType: "number",
  doc: "ceil(x, digits=0) — round up toward +infinity.",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    const digits = args.length > 1 ? Math.trunc(num(ds[1])) : 0;
    return num(D.ceil(ds[0], digits));
  },
});

register({
  name: "abs",
  category: "math",
  minArgs: 1,
  maxArgs: 1,
  paramTypes: ["number"],
  returnType: "number",
  doc: "abs(x) — absolute value.",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    return num(D.abs(ds[0]));
  },
});

register({
  name: "min",
  category: "math",
  minArgs: 1,
  maxArgs: null,
  paramTypes: ["number"],
  returnType: "number",
  doc: "min(...) — smallest of the arguments.",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    let best = ds[0];
    for (let i = 1; i < ds.length; i++) if (D.cmp(ds[i], best) < 0) best = ds[i];
    return num(best);
  },
});

register({
  name: "max",
  category: "math",
  minArgs: 1,
  maxArgs: null,
  paramTypes: ["number"],
  returnType: "number",
  doc: "max(...) — largest of the arguments.",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    let best = ds[0];
    for (let i = 1; i < ds.length; i++) if (D.cmp(ds[i], best) > 0) best = ds[i];
    return num(best);
  },
});

register({
  name: "mod",
  category: "math",
  minArgs: 2,
  maxArgs: 2,
  paramTypes: ["number", "number"],
  returnType: "number",
  doc: "mod(a, b) — remainder of a / b (truncated toward zero).",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    try {
      return num(D.mod(ds[0], ds[1]));
    } catch {
      return errDivByZero();
    }
  },
});

register({
  name: "add",
  category: "math",
  minArgs: 2,
  maxArgs: 2,
  paramTypes: ["number", "number"],
  returnType: "number",
  doc: "add(a, b) — a + b.",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    return num(D.add(ds[0], ds[1]));
  },
});

register({
  name: "subtract",
  category: "math",
  minArgs: 2,
  maxArgs: 2,
  paramTypes: ["number", "number"],
  returnType: "number",
  doc: "subtract(a, b) — a - b.",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    return num(D.sub(ds[0], ds[1]));
  },
});

register({
  name: "multiply",
  category: "math",
  minArgs: 2,
  maxArgs: 2,
  paramTypes: ["number", "number"],
  returnType: "number",
  doc: "multiply(a, b) — a * b.",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    return num(D.mul(ds[0], ds[1]));
  },
});

register({
  name: "divide",
  category: "math",
  minArgs: 2,
  maxArgs: 2,
  paramTypes: ["number", "number"],
  returnType: "number",
  doc: "divide(a, b) — a / b; errors on divide-by-zero.",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    try {
      return num(D.div(ds[0], ds[1]));
    } catch {
      return errDivByZero();
    }
  },
});

register({
  name: "pow",
  category: "math",
  minArgs: 2,
  maxArgs: 2,
  paramTypes: ["number", "number"],
  returnType: "number",
  doc: "pow(base, exp) — base raised to exp (integer exp is exact).",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    const base = num(ds[0]);
    const exp = num(ds[1]);
    if (Number.isInteger(exp)) {
      try {
        return num(D.powInt(ds[0], exp));
      } catch {
        return errTypeMismatch("Invalid exponent");
      }
    }
    // Non-integer exponent: fall back to float (no exact decimal form).
    const r = Math.pow(base, exp);
    if (!Number.isFinite(r)) return errTypeMismatch("Invalid pow() result");
    return r;
  },
});

register({
  name: "sqrt",
  category: "math",
  minArgs: 1,
  maxArgs: 1,
  paramTypes: ["number"],
  returnType: "number",
  doc: "sqrt(x) — square root; errors on negative input.",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    try {
      return num(D.sqrt(ds[0]));
    } catch {
      return errTypeMismatch("sqrt of a negative number");
    }
  },
});

register({
  name: "sum",
  category: "math",
  minArgs: 1,
  maxArgs: null,
  paramTypes: ["number"],
  returnType: "number",
  doc: "sum(...) — total of the arguments.",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    let acc = D.toDec(0);
    for (const d of ds) acc = D.add(acc, d);
    return num(acc);
  },
});

function meanImpl(args: CellValue[]): CellValue {
  const ds = decs(args);
  if (isError(ds)) return ds;
  let acc = D.toDec(0);
  for (const d of ds) acc = D.add(acc, d);
  return num(D.div(acc, D.toDec(ds.length)));
}

register({
  name: "mean",
  category: "math",
  minArgs: 1,
  maxArgs: null,
  paramTypes: ["number"],
  returnType: "number",
  doc: "mean(...) — arithmetic mean of the arguments.",
  impl: meanImpl,
});

register({
  name: "average",
  category: "math",
  minArgs: 1,
  maxArgs: null,
  paramTypes: ["number"],
  returnType: "number",
  doc: "average(...) — alias of mean().",
  impl: meanImpl,
});

register({
  name: "median",
  category: "math",
  minArgs: 1,
  maxArgs: null,
  paramTypes: ["number"],
  returnType: "number",
  doc: "median(...) — middle value (mean of the two middle values if even).",
  impl: (args) => {
    const ds = decs(args);
    if (isError(ds)) return ds;
    const sorted = [...ds].sort((a, b) => D.cmp(a, b));
    const n = sorted.length;
    const mid = n >> 1;
    if (n % 2 === 1) return num(sorted[mid]);
    return num(D.div(D.add(sorted[mid - 1], sorted[mid]), D.toDec(2)));
  },
});
