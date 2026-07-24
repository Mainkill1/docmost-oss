/**
 * Fixture-based engine tests. No framework required — run with:
 *   npx tsx src/__tests__/engine.test.ts
 * Exits non-zero on first failure.
 */

import assert from "node:assert/strict";

import {
  parseRaw,
  resolve,
  typecheck,
  compile,
  format,
  BaseFormulaGraph,
  CycleError,
  isError,
  allFunctions,
  MAX_SOURCE_LEN,
  ParseError,
} from "../index.client";
import { evaluate } from "../index.server";
import type { CellValue } from "../index.server";

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed++;
  // eslint-disable-next-line no-console
  console.log(`  ok  ${name}`);
}

const NAME_TO_ID = { Price: "p1", Qty: "p2", Discount: "p3", Total: "p4" };
const PROP_TYPES = {
  p1: "number",
  p2: "number",
  p3: "number",
  p4: "number",
} as const;

function evalSource(source: string, row: Record<string, CellValue>): CellValue {
  const c = compile(source, NAME_TO_ID, PROP_TYPES as any);
  return evaluate(c.ast, row, { knownPropIds: new Set(Object.values(NAME_TO_ID)) });
}

// --- arithmetic precision (no binary-float drift) ---------------------------
test("arithmetic precision 0.1 + 0.2 === 0.3", () => {
  assert.equal(evalSource("0.1 + 0.2", {}), 0.3);
});
test("decimal multiply/divide precision", () => {
  assert.equal(evalSource("1.1 * 1.1", {}), 1.21);
  assert.equal(evalSource("round(10 / 3, 4)", {}), 3.3333);
});
test("operator precedence", () => {
  assert.equal(evalSource("2 + 3 * 4", {}), 14);
  assert.equal(evalSource("(2 + 3) * 4", {}), 20);
  assert.equal(evalSource("-2 + 5", {}), 3);
});

// --- if / and / or short-circuit -------------------------------------------
test("if selects the right branch", () => {
  assert.equal(evalSource('if(1 > 0, "yes", "no")', {}), "yes");
  assert.equal(evalSource('if(1 < 0, "yes", "no")', {}), "no");
  assert.equal(evalSource("if(false, 1)", {}), null); // missing else -> null
});
test("and/or short-circuit avoid evaluating error branch", () => {
  // divide(1,0) would error; short-circuit must skip it.
  assert.equal(evalSource("or(true, divide(1, 0) > 0)", {}), true);
  assert.equal(evalSource("and(false, divide(1, 0) > 0)", {}), false);
  // when not short-circuited, the error propagates
  assert.ok(isError(evalSource("and(true, divide(1, 0) > 0)", {})));
});

// --- resolve by name -> id + dependencies ----------------------------------
test("resolve maps property names to ids and collects deps", () => {
  const raw = parseRaw("{Price} * {Qty} - {Discount}");
  const { ast, dependencies } = resolve(raw, NAME_TO_ID);
  assert.deepEqual(dependencies, ["p1", "p2", "p3"]);
  // resolved ast has prop refs by id
  assert.equal(JSON.stringify(ast).includes('"id":"p1"'), true);
});
test("resolve is case/whitespace-insensitive; unknown name throws", () => {
  const { dependencies } = resolve(parseRaw("{  price }"), NAME_TO_ID);
  assert.deepEqual(dependencies, ["p1"]);
  assert.throws(() => resolve(parseRaw("{Nope}"), NAME_TO_ID));
});

// --- typecheck inference ----------------------------------------------------
test("typecheck infers result types", () => {
  assert.equal(compile("{Price} * {Qty}", NAME_TO_ID, PROP_TYPES as any).resultType, "number");
  assert.equal(compile("{Price} > {Qty}", NAME_TO_ID, PROP_TYPES as any).resultType, "boolean");
  assert.equal(compile('concat("a", {Price})', NAME_TO_ID, PROP_TYPES as any).resultType, "string");
  assert.equal(compile("now()", NAME_TO_ID, PROP_TYPES as any).resultType, "date");
  assert.equal(compile('if({Price} > 0, "hi", null)', NAME_TO_ID, PROP_TYPES as any).resultType, "string");
});
test("typecheck rejects unknown function and bad arity", () => {
  assert.throws(() => compile("bogusfn(1)", NAME_TO_ID, PROP_TYPES as any));
  assert.throws(() => compile("sqrt(1, 2, 3)", NAME_TO_ID, PROP_TYPES as any));
});

// --- cycle rejection --------------------------------------------------------
test("graph rejects a circular formula reference", () => {
  const g = new BaseFormulaGraph();
  g.addFormula("f1", ["p1"]);
  g.addFormula("f2", ["f1"]);
  assert.throws(() => g.addFormula("f1", ["f2"]), CycleError);
  // self-reference
  assert.throws(() => g.addFormula("f3", ["f3"]), CycleError);
});
test("graph evalOrder + affectedFormulas", () => {
  const g = BaseFormulaGraph.from([
    { id: "f1", dependencies: ["p1", "p2"] },
    { id: "f2", dependencies: ["f1", "p3"] },
    { id: "f3", dependencies: ["f2"] },
  ]);
  const order = g.evalOrder();
  assert.ok(order.indexOf("f1") < order.indexOf("f2"));
  assert.ok(order.indexOf("f2") < order.indexOf("f3"));
  assert.deepEqual(g.dependents("f1"), ["f2"]);
  assert.deepEqual(g.affectedFormulas(["p1"]), ["f1", "f2", "f3"]);
  assert.deepEqual(g.affectedFormulas(["p3"]), ["f2", "f3"]);
});

// --- error propagation ------------------------------------------------------
test("div-by-zero produces DIV_BY_ZERO error cell", () => {
  const v = evalSource("{Price} / 0", { p1: 10 });
  assert.ok(isError(v));
  assert.equal((v as any).__err, "DIV_BY_ZERO");
});
test("missing property produces MISSING_PROP and propagates", () => {
  // reference a known id but not in knownPropIds set
  const c = compile("{Price} + 1", NAME_TO_ID, PROP_TYPES as any);
  const v = evaluate(c.ast, {}, { knownPropIds: new Set(["p2"]) });
  assert.ok(isError(v));
  assert.equal((v as any).__err, "MISSING_PROP");
});
test("empty cell is null, not missing", () => {
  // p1 absent but known -> treated as null -> null + 1 coerces to error (null not a number)
  const c = compile("{Price} + 1", NAME_TO_ID, PROP_TYPES as any);
  const v = evaluate(c.ast, {}, { knownPropIds: new Set(["p1"]) });
  assert.ok(isError(v));
  assert.equal((v as any).__err, "TYPE_MISMATCH");
});

// --- DoS guards -------------------------------------------------------------
test("source length guard", () => {
  const long = "1+".repeat(MAX_SOURCE_LEN) + "1";
  assert.throws(() => parseRaw(long), ParseError);
});
test("parse nesting depth guard", () => {
  const deep = "(".repeat(400) + "1" + ")".repeat(400);
  assert.throws(() => parseRaw(deep), ParseError);
});
test("eval recursion depth degrades to DEPTH_EXCEEDED", () => {
  // deep but parseable nested unary chain
  const src = "-".repeat(200) + "1";
  const c = compile(src, NAME_TO_ID, PROP_TYPES as any);
  const v = evaluate(c.ast, {}, { maxDepth: 32 });
  assert.ok(isError(v));
  assert.equal((v as any).__err, "DEPTH_EXCEEDED");
});

// --- format round-trip ------------------------------------------------------
test("format pretty-prints an ast that re-parses", () => {
  const c = compile("{Price} * {Qty} + round(1.5)", NAME_TO_ID, PROP_TYPES as any);
  const src = format(c.ast, { idToName: { p1: "Price", p2: "Qty" } });
  assert.ok(src.includes("{Price}"));
  // re-resolvable
  const { dependencies } = resolve(parseRaw(src), NAME_TO_ID);
  assert.deepEqual(dependencies, ["p1", "p2"]);
});

// --- registry catalog -------------------------------------------------------
test("function registry catalog is complete", () => {
  const names = new Set(allFunctions().map((f) => f.name.toLowerCase()));
  const expected = [
    "round", "floor", "ceil", "abs", "min", "max", "mod", "add", "subtract",
    "multiply", "divide", "pow", "sqrt", "sum", "mean", "average", "median",
    "concat", "length", "contains", "lower", "upper", "trim",
    "now", "today", "dateadd", "datebetween",
    "empty", "tonumber", "tostring",
  ];
  for (const e of expected) assert.ok(names.has(e), `missing function: ${e}`);
});

// --- date functions ---------------------------------------------------------
test("date functions", () => {
  const now = new Date("2026-07-23T12:00:00.000Z");
  const c = compile('dateAdd(now(), 1, "days")', NAME_TO_ID, PROP_TYPES as any);
  const v = evaluate(c.ast, {}, { now });
  assert.equal(v, "2026-07-24T12:00:00.000Z");
  const between = compile('dateBetween("2026-07-23T00:00:00Z", "2026-07-25T00:00:00Z", "days")', NAME_TO_ID, PROP_TYPES as any);
  assert.equal(evaluate(between.ast, {}, {}), 2);
});

// eslint-disable-next-line no-console
console.log(`\nAll ${passed} tests passed.`);
