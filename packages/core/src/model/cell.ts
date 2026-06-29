import { BLANK, ValueType } from "../contracts";
import type { Ast, Scalar } from "../contracts";

export interface Cell {
  raw: string;
  value: Scalar;
  type: ValueType;
  ast?: Ast;
  styleId?: number;
  numFmtId?: number;
}

export function isFormula(raw: string): boolean {
  return raw.length > 1 && raw.charCodeAt(0) === 0x3d;
}

const NUMERIC = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

export function isNumericText(s: string): boolean {
  const t = s.trim();
  return t !== "" && NUMERIC.test(t) && Number.isFinite(Number(t));
}

export function parseLiteral(raw: string): { value: Scalar; type: ValueType } {
  if (raw === "") return { value: BLANK, type: ValueType.Empty };
  const t = raw.trim();
  if (NUMERIC.test(t)) {
    const n = Number(t);
    if (Number.isFinite(n)) return { value: n, type: ValueType.Number };
  }
  const upper = t.toUpperCase();
  if (upper === "TRUE") return { value: true, type: ValueType.Boolean };
  if (upper === "FALSE") return { value: false, type: ValueType.Boolean };
  return { value: raw, type: ValueType.String };
}
