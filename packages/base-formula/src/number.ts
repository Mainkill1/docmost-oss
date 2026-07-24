/**
 * Precision-aware decimal arithmetic.
 *
 * A cell value that is a JS `number` still displays/rounds through this helper
 * so results are deterministic and free of binary-float artifacts
 * (0.1 + 0.2 === 0.3 here). A decimal is a signed bigint coefficient over a
 * non-negative decimal `scale`: value = coeff / 10^scale.
 *
 * Self-contained — no external decimal dependency (project low-dependency bar).
 */

/** Fractional digits kept for non-terminating division / sqrt. */
const DIV_SCALE = 20;

export interface Dec {
  /** signed integer coefficient */
  coeff: bigint;
  /** number of decimal places (>= 0) */
  scale: number;
}

const TEN = 10n;

function pow10(n: number): bigint {
  return TEN ** BigInt(n);
}

/** Parse a finite JS number or decimal string into a {@link Dec}. */
export function toDec(x: number | string): Dec {
  let s: string;
  if (typeof x === "number") {
    if (!Number.isFinite(x)) throw new Error("non-finite number");
    // Number.prototype.toString yields the shortest round-tripping decimal,
    // which is deterministic across engines.
    s = x.toString();
  } else {
    s = x.trim();
  }

  // Handle exponent notation (e.g. 1.5e-7) by expanding via Number when needed.
  if (/[eE]/.test(s)) {
    s = expandExponent(s);
  }

  let neg = false;
  if (s.startsWith("-")) {
    neg = true;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }

  const dot = s.indexOf(".");
  let digits: string;
  let scale: number;
  if (dot === -1) {
    digits = s;
    scale = 0;
  } else {
    digits = s.slice(0, dot) + s.slice(dot + 1);
    scale = s.length - dot - 1;
  }
  if (digits === "" || !/^\d+$/.test(digits)) {
    throw new Error(`invalid decimal: ${x}`);
  }
  let coeff = BigInt(digits);
  if (neg) coeff = -coeff;
  return normalize({ coeff, scale });
}

function expandExponent(s: string): string {
  // Deterministic expansion using a fixed-precision representation.
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error("non-finite number");
  // toFixed(DIV_SCALE) then trim trailing zeros keeps determinism.
  const fixed = n.toFixed(DIV_SCALE);
  return fixed;
}

/** Strip trailing fractional zeros (keeps at least scale 0). */
export function normalize(d: Dec): Dec {
  let { coeff, scale } = d;
  while (scale > 0 && coeff % TEN === 0n) {
    coeff /= TEN;
    scale -= 1;
  }
  return { coeff, scale };
}

/** Rescale to a target scale (>= current handled exactly; smaller rounds HALF_UP). */
function rescale(d: Dec, target: number): Dec {
  if (d.scale === target) return d;
  if (target > d.scale) {
    return { coeff: d.coeff * pow10(target - d.scale), scale: target };
  }
  // shrinking: round HALF_UP
  const drop = d.scale - target;
  const factor = pow10(drop);
  const q = d.coeff / factor;
  const r = d.coeff % factor;
  let rounded = q;
  const absR = r < 0n ? -r : r;
  if (absR * 2n >= factor) {
    // ties away from zero (HALF_UP)
    rounded += d.coeff < 0n ? -1n : 1n;
  }
  return { coeff: rounded, scale: target };
}

function align(a: Dec, b: Dec): [bigint, bigint, number] {
  const scale = Math.max(a.scale, b.scale);
  const ac = a.coeff * pow10(scale - a.scale);
  const bc = b.coeff * pow10(scale - b.scale);
  return [ac, bc, scale];
}

export function add(a: Dec, b: Dec): Dec {
  const [ac, bc, scale] = align(a, b);
  return normalize({ coeff: ac + bc, scale });
}

export function sub(a: Dec, b: Dec): Dec {
  const [ac, bc, scale] = align(a, b);
  return normalize({ coeff: ac - bc, scale });
}

export function mul(a: Dec, b: Dec): Dec {
  return normalize({ coeff: a.coeff * b.coeff, scale: a.scale + b.scale });
}

/** Division to DIV_SCALE fractional digits, HALF_UP. Throws on divide-by-zero. */
export function div(a: Dec, b: Dec): Dec {
  if (b.coeff === 0n) throw new Error("division by zero");
  const targetScale = DIV_SCALE;
  // produce one extra guard digit, then round it away HALF_UP.
  const num = a.coeff * pow10(targetScale + b.scale - a.scale + 1);
  const den = b.coeff;
  const negative = num < 0n !== den < 0n;
  const anum = num < 0n ? -num : num;
  const aden = den < 0n ? -den : den;
  let q = anum / aden;
  const guard = q % TEN;
  q /= TEN;
  if (guard >= 5n) q += 1n;
  return normalize({ coeff: negative ? -q : q, scale: targetScale });
}

/** Modulo: a - b * trunc(a / b). Throws on divide-by-zero. */
export function mod(a: Dec, b: Dec): Dec {
  if (b.coeff === 0n) throw new Error("division by zero");
  const [ac, bc, scale] = align(a, b);
  // truncated integer quotient
  const q = ac / bc; // bigint division truncates toward zero
  const rem = ac - q * bc;
  return normalize({ coeff: rem, scale });
}

/** Integer-exponent power (exact). Negative exponent uses division. */
export function powInt(base: Dec, exp: number): Dec {
  if (!Number.isInteger(exp)) throw new Error("non-integer exponent");
  if (exp === 0) return { coeff: 1n, scale: 0 };
  const neg = exp < 0;
  let e = Math.abs(exp);
  let result: Dec = { coeff: 1n, scale: 0 };
  let acc = base;
  while (e > 0) {
    if (e & 1) result = mul(result, acc);
    e >>= 1;
    if (e > 0) acc = mul(acc, acc);
  }
  if (neg) return div({ coeff: 1n, scale: 0 }, result);
  return result;
}

/** Square root via integer Newton's method at DIV_SCALE precision. */
export function sqrt(a: Dec): Dec {
  if (a.coeff < 0n) throw new Error("sqrt of negative");
  if (a.coeff === 0n) return { coeff: 0n, scale: 0 };
  // scale so result has DIV_SCALE fractional digits: sqrt(coeff/10^scale)
  // = sqrt(coeff * 10^(2*DIV_SCALE - scale)) / 10^DIV_SCALE
  const targetScale = DIV_SCALE;
  let shift = 2 * targetScale - a.scale;
  let radicand = a.coeff;
  if (shift >= 0) radicand = a.coeff * pow10(shift);
  else radicand = a.coeff / pow10(-shift);
  const root = bigintSqrt(radicand);
  return normalize({ coeff: root, scale: targetScale });
}

function bigintSqrt(n: bigint): bigint {
  if (n < 0n) throw new Error("sqrt of negative");
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x;
}

/** Compare a and b: -1, 0, or 1. */
export function cmp(a: Dec, b: Dec): number {
  const [ac, bc] = align(a, b);
  if (ac < bc) return -1;
  if (ac > bc) return 1;
  return 0;
}

export function neg(a: Dec): Dec {
  return { coeff: -a.coeff, scale: a.scale };
}

export function abs(a: Dec): Dec {
  return a.coeff < 0n ? { coeff: -a.coeff, scale: a.scale } : a;
}

/** Round to `digits` decimal places, HALF_UP (ties away from zero). */
export function round(a: Dec, digits = 0): Dec {
  return normalize(rescale(a, Math.max(0, digits)));
}

/** Floor to `digits` decimal places (toward -Infinity). */
export function floor(a: Dec, digits = 0): Dec {
  const target = Math.max(0, digits);
  if (a.scale <= target) return a;
  const drop = a.scale - target;
  const factor = pow10(drop);
  let q = a.coeff / factor;
  const r = a.coeff % factor;
  if (r !== 0n && a.coeff < 0n) q -= 1n;
  return normalize({ coeff: q, scale: target });
}

/** Ceil to `digits` decimal places (toward +Infinity). */
export function ceil(a: Dec, digits = 0): Dec {
  const target = Math.max(0, digits);
  if (a.scale <= target) return a;
  const drop = a.scale - target;
  const factor = pow10(drop);
  let q = a.coeff / factor;
  const r = a.coeff % factor;
  if (r !== 0n && a.coeff > 0n) q += 1n;
  return normalize({ coeff: q, scale: target });
}

/** Render a decimal as a canonical string. */
export function decToString(d: Dec): string {
  const n = normalize(d);
  const neg = n.coeff < 0n;
  let digits = (neg ? -n.coeff : n.coeff).toString();
  if (n.scale === 0) return (neg ? "-" : "") + digits;
  if (digits.length <= n.scale) {
    digits = "0".repeat(n.scale - digits.length + 1) + digits;
  }
  const intPart = digits.slice(0, digits.length - n.scale);
  const fracPart = digits.slice(digits.length - n.scale);
  return (neg ? "-" : "") + intPart + "." + fracPart;
}

/** Convert a decimal back to a JS number (for the value model). */
export function decToNumber(d: Dec): number {
  return Number(decToString(d));
}
