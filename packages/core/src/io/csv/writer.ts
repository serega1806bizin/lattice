import { isBlank, isError } from "../../contracts";
import type { Scalar } from "../../contracts";
import { numberToText } from "../../number-format";

export function cellValueToField(v: Scalar): string {
  if (isBlank(v)) return "";
  if (isError(v)) return v.code;
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return numberToText(v);
  return v;
}

export function quoteField(s: string, delimiter: string): string {
  if (s.includes('"') || s.includes(delimiter) || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function rowsToCsv(rows: string[][], delimiter: string): string {
  return rows.map((row) => row.map((f) => quoteField(f, delimiter)).join(delimiter)).join("\r\n");
}
