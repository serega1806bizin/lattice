import { isBlank, isError } from "./contracts";
import type { Scalar } from "./contracts";
import { applyTextSection, compileFormatString, type FormattedValue } from "./format-string";

export function round15(n: number): number {
  if (!Number.isFinite(n)) return n;
  return Number(n.toPrecision(15));
}

export function valueEquals(a: Scalar, b: Scalar): boolean {
  if (isError(a)) return isError(b) && a.code === b.code;
  if (isError(b)) return false;
  if (isBlank(a)) return isBlank(b);
  if (isBlank(b)) return false;
  if (typeof a === "number" && typeof b === "number") {
    if (Number.isNaN(a) || Number.isNaN(b)) return Number.isNaN(a) && Number.isNaN(b);
    return round15(a) === round15(b);
  }
  return a === b;
}

export function numberToText(n: number): string {
  if (!Number.isFinite(n)) return "#NUM!";
  if (Number.isInteger(n)) return String(n);
  return String(round15(n));
}

export function compileFormat(fmt: string): (n: number) => string {
  const rich = compileFormatString(fmt);
  return (n) => rich(n).text;
}

export function formatValueRich(value: Scalar, fmt?: string): FormattedValue {
  if (isBlank(value)) return { text: "" };
  if (isError(value)) return { text: value.code };
  if (typeof value === "boolean") return { text: value ? "TRUE" : "FALSE" };
  if (typeof value === "number") {
    return fmt ? compileFormatString(fmt)(value) : { text: numberToText(value) };
  }

  const txt = fmt ? applyTextSection(fmt, value) : undefined;
  return { text: txt ?? value };
}

export function formatValue(value: Scalar, fmt?: string): string {
  return formatValueRich(value, fmt).text;
}
