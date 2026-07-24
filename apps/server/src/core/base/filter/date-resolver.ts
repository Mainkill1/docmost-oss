import { DateFilterValue } from '../base.types';

/**
 * A date filter resolves to a comparison window in UTC. `instant` is set for a
 * point-in-time exact value (with a time component); otherwise `start`/`end`
 * bound a half-open day/period window `[start, end)` and `instant` mirrors
 * `start`. All resolution happens server-side at query time so relative anchors
 * ("today", "oneWeekAgo") and ranges ("this month") reflect the request moment.
 */
export interface ResolvedDate {
  instant: Date | null;
  start: Date;
  end: Date;
}

function startOfUTCDay(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

function addDays(d: Date, n: number): Date {
  const c = new Date(d);
  c.setUTCDate(c.getUTCDate() + n);
  return c;
}

function addMonths(d: Date, n: number): Date {
  const c = new Date(d);
  c.setUTCMonth(c.getUTCMonth() + n);
  return c;
}

/** ISO week starting Monday (UTC). */
function startOfUTCWeek(d: Date): Date {
  const s = startOfUTCDay(d);
  const dow = (s.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  return addDays(s, -dow);
}

function startOfUTCMonth(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function startOfUTCYear(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
}

function dayWindow(d: Date): ResolvedDate {
  const start = startOfUTCDay(d);
  return { instant: start, start, end: addDays(start, 1) };
}

/**
 * Resolve a filter value into a comparison window. Accepts the structured
 * `DateFilterValue` union, a raw ISO string (treated as exact), or null.
 * Returns null when it cannot be interpreted.
 */
export function resolveDateFilter(
  value: unknown,
  now: Date = new Date(),
): ResolvedDate | null {
  if (value == null) return null;

  // Raw string -> exact.
  if (typeof value === 'string') {
    return resolveExact(value);
  }

  const v = value as DateFilterValue;
  if (!v || typeof v !== 'object' || !('mode' in v)) return null;

  if (v.mode === 'exact') {
    return resolveExact(v.date);
  }

  if (v.mode === 'relative') {
    switch (v.anchor) {
      case 'today':
        return dayWindow(now);
      case 'tomorrow':
        return dayWindow(addDays(now, 1));
      case 'yesterday':
        return dayWindow(addDays(now, -1));
      case 'oneWeekAgo':
        return dayWindow(addDays(now, -7));
      case 'oneWeekFromNow':
        return dayWindow(addDays(now, 7));
      case 'oneMonthAgo':
        return dayWindow(addMonths(now, -1));
      case 'oneMonthFromNow':
        return dayWindow(addMonths(now, 1));
      default:
        return null;
    }
  }

  if (v.mode === 'range') {
    return resolveRange(v.dir, v.unit, now);
  }

  return null;
}

function resolveExact(raw: string): ResolvedDate | null {
  const t = Date.parse(raw);
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  // Date-only value (no time) -> day window; otherwise a point instant.
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw.trim());
  if (dateOnly) return dayWindow(d);
  return { instant: d, start: d, end: d };
}

function resolveRange(
  dir: 'past' | 'this' | 'next',
  unit: 'week' | 'month' | 'year',
  now: Date,
): ResolvedDate {
  let start: Date;
  let end: Date;

  const thisStart =
    unit === 'week'
      ? startOfUTCWeek(now)
      : unit === 'month'
        ? startOfUTCMonth(now)
        : startOfUTCYear(now);

  const step = (from: Date, n: number): Date =>
    unit === 'week'
      ? addDays(from, 7 * n)
      : unit === 'month'
        ? addMonths(from, n)
        : addMonths(from, 12 * n);

  if (dir === 'this') {
    start = thisStart;
    end = step(thisStart, 1);
  } else if (dir === 'past') {
    start = step(thisStart, -1);
    end = thisStart;
  } else {
    start = step(thisStart, 1);
    end = step(thisStart, 2);
  }

  return { instant: start, start, end };
}
