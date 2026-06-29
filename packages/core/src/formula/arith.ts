import { err } from "../contracts";
import type { CellError } from "../contracts";

export function finite(n: number): number | CellError {
  return Number.isFinite(n) ? n : err("#NUM!");
}

export function pow(base: number, exp: number): number | CellError {
  if (base === 0 && exp < 0) return err("#DIV/0!");
  return finite(Math.pow(base, exp));
}
