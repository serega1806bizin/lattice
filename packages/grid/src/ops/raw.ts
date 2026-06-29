import type { Scalar } from "@lattice/core";
import { isBlank, isError } from "@lattice/core";

export function scalarToRaw(v: Scalar): string {
  if (isBlank(v)) return "";
  if (isError(v)) return v.code;
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  return v;
}
