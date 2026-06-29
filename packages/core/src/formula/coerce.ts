import { err, isBlank, isError } from "../contracts";
import type { CellError, Scalar, Value } from "../contracts";
import { numberToText, round15 } from "../number-format";

const NUMERIC = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

export function toNumber(v: Value): number | CellError {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (isBlank(v)) return 0;
  if (isError(v)) return v;
  if (Array.isArray(v)) return err("#VALUE!");
  const t = v.trim();
  if (NUMERIC.test(t)) {
    const n = Number(t);
    if (Number.isFinite(n)) return n;
  }
  return err("#VALUE!");
}

export function toText(v: Value): string | CellError {
  if (typeof v === "string") return v;
  if (typeof v === "number") return numberToText(v);
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (isBlank(v)) return "";
  if (isError(v)) return v;
  return err("#VALUE!");
}

export function toBool(v: Value): boolean | CellError {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (isBlank(v)) return false;
  if (isError(v)) return v;
  if (typeof v === "string") {
    const u = v.trim().toUpperCase();
    if (u === "TRUE") return true;
    if (u === "FALSE") return false;
    return err("#VALUE!");
  }
  return err("#VALUE!");
}

type Rank = 0 | 1 | 2;
function typeRank(v: number | string | boolean): Rank {
  if (typeof v === "number") return 0;
  if (typeof v === "string") return 1;
  return 2;
}

function asComparable(v: Scalar, other: Scalar): number | string | boolean {
  if (!isBlank(v)) return v as number | string | boolean;
  if (typeof other === "number") return 0;
  if (typeof other === "string") return "";
  if (typeof other === "boolean") return false;
  return 0;
}

export function compare(a: Scalar, b: Scalar): number | CellError {
  if (isError(a)) return a;
  if (isError(b)) return b;
  const x = asComparable(a, b);
  const y = asComparable(b, a);
  const rx = typeRank(x);
  const ry = typeRank(y);
  if (rx !== ry) return rx < ry ? -1 : 1;
  if (typeof x === "number" && typeof y === "number") {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return x === y ? 0 : x < y ? -1 : 1;
    return Math.sign(round15(x) - round15(y));
  }
  if (typeof x === "boolean" && typeof y === "boolean") return x === y ? 0 : x ? 1 : -1;
  const xs = String(x).toUpperCase();
  const ys = String(y).toUpperCase();
  return xs < ys ? -1 : xs > ys ? 1 : 0;
}
