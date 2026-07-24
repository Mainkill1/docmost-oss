/**
 * Date functions: now, today, dateAdd, dateBetween.
 * Dates are ISO-8601 UTC strings. `now` is fixed per recompute pass (ctx.now).
 */

import { isError, errDateInvalid, errTypeMismatch } from "../error";
import { register } from "./registry";
import { asDateMs, asString, asNumber, msToIso } from "./helpers";

const MS = {
  seconds: 1000,
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
  weeks: 604_800_000,
} as const;

type FixedUnit = keyof typeof MS;
const FIXED_UNITS = new Set<string>(Object.keys(MS));

function normUnit(u: string): string {
  const s = u.trim().toLowerCase();
  // accept singular forms
  const map: Record<string, string> = {
    second: "seconds",
    minute: "minutes",
    hour: "hours",
    day: "days",
    week: "weeks",
    month: "months",
    year: "years",
  };
  return map[s] ?? s;
}

register({
  name: "now",
  category: "date",
  minArgs: 0,
  maxArgs: 0,
  paramTypes: [],
  returnType: "date",
  doc: "now() — current timestamp (ISO-8601 UTC).",
  impl: (_args, ctx) => ctx.now.toISOString(),
});

register({
  name: "today",
  category: "date",
  minArgs: 0,
  maxArgs: 0,
  paramTypes: [],
  returnType: "date",
  doc: "today() — start of the current day (UTC midnight, ISO-8601).",
  impl: (_args, ctx) => {
    const d = ctx.now;
    return new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
    ).toISOString();
  },
});

register({
  name: "dateAdd",
  category: "date",
  minArgs: 3,
  maxArgs: 3,
  paramTypes: ["date", "number", "string"],
  returnType: "date",
  doc: "dateAdd(date, amount, unit) — add amount of unit (days/hours/minutes/seconds/weeks/months/years).",
  impl: (args) => {
    const ms = asDateMs(args[0]);
    if (isError(ms)) return ms;
    const amt = asNumber(args[1]);
    if (isError(amt)) return amt;
    const unitRaw = asString(args[2]);
    if (isError(unitRaw)) return unitRaw;
    const unit = normUnit(unitRaw);

    if (FIXED_UNITS.has(unit)) {
      return msToIso(ms + amt * MS[unit as FixedUnit]);
    }
    const d = new Date(ms);
    if (unit === "months") {
      d.setUTCMonth(d.getUTCMonth() + Math.trunc(amt));
      return d.toISOString();
    }
    if (unit === "years") {
      d.setUTCFullYear(d.getUTCFullYear() + Math.trunc(amt));
      return d.toISOString();
    }
    return errTypeMismatch(`Unknown date unit: ${unitRaw}`);
  },
});

register({
  name: "dateBetween",
  category: "date",
  minArgs: 2,
  maxArgs: 3,
  paramTypes: ["date", "date", "string"],
  returnType: "number",
  doc: "dateBetween(a, b, unit=days) — whole units between a and b (b - a).",
  impl: (args) => {
    const a = asDateMs(args[0]);
    if (isError(a)) return a;
    const b = asDateMs(args[1]);
    if (isError(b)) return b;
    let unit = "days";
    if (args.length > 2) {
      const u = asString(args[2]);
      if (isError(u)) return u;
      unit = normUnit(u);
    }
    const diff = b - a;
    if (FIXED_UNITS.has(unit)) {
      return Math.trunc(diff / MS[unit as FixedUnit]);
    }
    if (unit === "months" || unit === "years") {
      const da = new Date(a);
      const db = new Date(b);
      let months =
        (db.getUTCFullYear() - da.getUTCFullYear()) * 12 +
        (db.getUTCMonth() - da.getUTCMonth());
      // adjust if day-of-month hasn't been reached
      if (db.getUTCDate() < da.getUTCDate()) months -= 1;
      return unit === "years" ? Math.trunc(months / 12) : months;
    }
    return errDateInvalid(`Unknown date unit: ${unit}`);
  },
});
