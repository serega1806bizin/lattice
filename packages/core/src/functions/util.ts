import { isBlank, isError } from "../contracts";
import type { CellError, Scalar, Value } from "../contracts";
import { toNumber } from "../formula/coerce";

export function* scalars(v: Value): Generator<Scalar> {
  if (Array.isArray(v)) {
    for (const row of v) for (const cell of row) yield cell;
  } else {
    yield v;
  }
}

export function toMatrix(v: Value): Scalar[][] {
  return Array.isArray(v) ? v : [[v]];
}

export function flatten(v: Value): Scalar[] {
  return [...scalars(v)];
}

export function mean(ns: number[]): number {
  let sum = 0;
  for (const n of ns) sum += n;
  return sum / ns.length;
}

export function wildcardToRegExp(pattern: string): RegExp {
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]!;
    if (c === "~" && (pattern[i + 1] === "*" || pattern[i + 1] === "?" || pattern[i + 1] === "~")) {
      out += pattern[i + 1]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      i += 1;
    } else if (c === "*") {
      out += ".*";
    } else if (c === "?") {
      out += ".";
    } else {
      out += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`^${out}$`, "i");
}

export function collectNumbers(args: Value[]): number[] | CellError {
  const out: number[] = [];
  for (const arg of args) {
    if (Array.isArray(arg)) {
      for (const row of arg) {
        for (const v of row) {
          if (isError(v)) return v;
          if (typeof v === "number") out.push(v);
        }
      }
    } else if (isError(arg)) {
      return arg;
    } else if (typeof arg === "number") {
      out.push(arg);
    } else if (typeof arg === "boolean") {
      out.push(arg ? 1 : 0);
    } else if (!isBlank(arg)) {
      const n = toNumber(arg);
      if (isError(n)) return n;
      out.push(n);
    }
  }
  return out;
}
