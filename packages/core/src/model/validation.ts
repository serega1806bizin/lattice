import { isBlank } from "../contracts";
import type { Scalar } from "../contracts";
import type { NameTarget } from "./named-ranges";

export type ValidationRule =
  | { kind: "list"; values: string[] }
  | { kind: "whole"; min?: number; max?: number }
  | { kind: "decimal"; min?: number; max?: number }
  | { kind: "textLength"; min?: number; max?: number }
  | { kind: "date"; min?: number; max?: number };

export interface ValidationEntry {
  range: NameTarget;
  rule: ValidationRule;
}

function inRange(n: number, min: number | undefined, max: number | undefined): boolean {
  return (min === undefined || n >= min) && (max === undefined || n <= max);
}

export function validateValue(rule: ValidationRule, value: Scalar, raw: string): boolean {
  if (isBlank(value) || raw === "") return true;
  switch (rule.kind) {
    case "list":
      return rule.values.some((v) => v === raw || v === String(value));
    case "whole":
      return (
        typeof value === "number" && Number.isInteger(value) && inRange(value, rule.min, rule.max)
      );
    case "decimal":
      return typeof value === "number" && inRange(value, rule.min, rule.max);
    case "date":
      return typeof value === "number" && inRange(value, rule.min, rule.max);
    case "textLength":
      return inRange(raw.length, rule.min, rule.max);
  }
}
