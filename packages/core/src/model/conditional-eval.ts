import type { Scalar } from "../contracts";
import {
  computeStats,
  evalRule,
  rangeContains,
  type CfRule,
  type Decoration,
  type RangeStats,
} from "./conditional";

export interface CfHost {
  getValue(row: number, col: number): Scalar;
  cellText(row: number, col: number): string;
  evalFormula(formula: string, range: CfRule["range"], row: number, col: number): boolean;
}

export function rangeStats(host: CfHost, rule: CfRule, cache: Map<CfRule, RangeStats>): RangeStats {
  const cached = cache.get(rule);
  if (cached) return cached;
  const values: number[] = [];
  const texts: string[] = [];
  for (let r = rule.range.r0; r <= rule.range.r1; r++) {
    for (let c = rule.range.c0; c <= rule.range.c1; c++) {
      const v = host.getValue(r, c);
      if (typeof v === "number") values.push(v);
      texts.push(host.cellText(r, c));
    }
  }
  const s = computeStats(values, texts);
  cache.set(rule, s);
  return s;
}

export function conditionalDecoration(
  host: CfHost,
  rules: readonly CfRule[],
  cache: Map<CfRule, RangeStats>,
  row: number,
  col: number,
): Decoration | undefined {
  if (rules.length === 0) return undefined;
  const value = host.getValue(row, col);
  const text = host.cellText(row, col);
  let deco: Decoration | undefined;
  for (const rule of rules) {
    if (!rangeContains(rule.range, row, col)) continue;
    const d = evalRule(rule, value, text, row, col, rangeStats(host, rule, cache), (f, r, c) =>
      host.evalFormula(f, rule.range, r, c),
    );
    if (!d) continue;
    deco ??= {};
    if (d.style) deco.style = { ...d.style, ...deco.style };
    if (d.dataBar && !deco.dataBar) deco.dataBar = d.dataBar;
    if (d.icon && !deco.icon) deco.icon = d.icon;
    if (rule.stopIfTrue) break;
  }
  return deco;
}
