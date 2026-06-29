import { isError } from "../contracts";
import type { Scalar } from "../contracts";
import type { NameTarget } from "./named-ranges";
import type { CellStyle } from "./style-table";

export type CfTest =
  | { op: ">" | "<" | ">=" | "<=" | "=" | "<>"; value: number }
  | { op: "between"; min: number; max: number };

export function testMatches(test: CfTest, v: number): boolean {
  switch (test.op) {
    case ">":
      return v > test.value;
    case "<":
      return v < test.value;
    case ">=":
      return v >= test.value;
    case "<=":
      return v <= test.value;
    case "=":
      return v === test.value;
    case "<>":
      return v !== test.value;
    case "between":
      return v >= test.min && v <= test.max;
  }
}

export function rangeContains(range: NameTarget, row: number, col: number): boolean {
  return row >= range.r0 && row <= range.r1 && col >= range.c0 && col <= range.c1;
}

export type IconSet = "3arrows" | "3traffic" | "3symbols";

export interface Decoration {
  style?: CellStyle;
  dataBar?: { fraction: number; color: string };
  icon?: string;
}

interface RuleBase {
  range: NameTarget;
  stopIfTrue?: boolean;
}

export type CfRule =
  | ({ kind: "cellIs"; test: CfTest; style: CellStyle } & RuleBase)
  | ({ kind: "formula"; formula: string; style: CellStyle } & RuleBase)
  | ({ kind: "colorScale"; colors: string[] } & RuleBase)
  | ({ kind: "dataBar"; color: string } & RuleBase)
  | ({ kind: "iconSet"; set: IconSet } & RuleBase)
  | ({ kind: "top"; n: number; bottom?: boolean; percent?: boolean; style: CellStyle } & RuleBase)
  | ({ kind: "average"; above: boolean; style: CellStyle } & RuleBase)
  | ({ kind: "duplicate"; unique?: boolean; style: CellStyle } & RuleBase)
  | ({ kind: "textContains"; text: string; style: CellStyle } & RuleBase);

export interface ConditionalRule {
  range: NameTarget;
  test: CfTest;
  style: CellStyle;
}

const ICONS: Record<IconSet, string[]> = {
  "3arrows": ["↓", "→", "↑"],
  "3traffic": ["●", "●", "●"],
  "3symbols": ["✖", "!", "✔"],
};

export interface RangeStats {
  min: number;
  max: number;
  mean: number;
  sortedDesc: number[];
  counts: Map<string, number>;
}

export function computeStats(values: number[], texts: string[]): RangeStats {
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }
  const counts = new Map<string, number>();
  for (const t of texts) counts.set(t, (counts.get(t) ?? 0) + 1);
  return {
    min: values.length ? min : 0,
    max: values.length ? max : 0,
    mean: values.length ? sum / values.length : 0,
    sortedDesc: [...values].sort((a, b) => b - a),
    counts,
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
}

function lerpColor(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const mix = (x: number, y: number): string =>
    Math.round(x + (y - x) * t)
      .toString(16)
      .padStart(2, "0");
  return `#${mix(r1, r2)}${mix(g1, g2)}${mix(b1, b2)}`;
}

export function colorScaleAt(colors: string[], f: number): string {
  const t = Math.max(0, Math.min(1, f));
  if (colors.length <= 2) return lerpColor(colors[0]!, colors[colors.length - 1]!, t);
  return t < 0.5
    ? lerpColor(colors[0]!, colors[1]!, t * 2)
    : lerpColor(colors[1]!, colors[2]!, (t - 0.5) * 2);
}

export function evalRule(
  rule: CfRule,
  value: Scalar,
  text: string,
  row: number,
  col: number,
  stats: RangeStats,
  evalFormula: (formula: string, row: number, col: number) => boolean,
): Decoration | null {
  const num = typeof value === "number" ? value : null;
  const frac =
    stats.max > stats.min && num !== null ? (num - stats.min) / (stats.max - stats.min) : 0;
  switch (rule.kind) {
    case "cellIs":
      return num !== null && testMatches(rule.test, num) ? { style: rule.style } : null;
    case "formula":
      return evalFormula(rule.formula, row, col) ? { style: rule.style } : null;
    case "colorScale":
      return num !== null ? { style: { background: colorScaleAt(rule.colors, frac) } } : null;
    case "dataBar":
      return num !== null ? { dataBar: { fraction: frac, color: rule.color } } : null;
    case "iconSet": {
      if (num === null) return null;
      const icons = ICONS[rule.set];
      return { icon: icons[Math.min(icons.length - 1, Math.floor(frac * icons.length))]! };
    }
    case "top": {
      if (num === null) return null;
      const n = rule.percent ? Math.ceil((stats.sortedDesc.length * rule.n) / 100) : rule.n;
      if (n <= 0) return null;
      const sorted = rule.bottom ? [...stats.sortedDesc].reverse() : stats.sortedDesc;
      const threshold = sorted[Math.min(n, sorted.length) - 1];
      if (threshold === undefined) return null;
      return (rule.bottom ? num <= threshold : num >= threshold) ? { style: rule.style } : null;
    }
    case "average": {
      if (num === null) return null;
      return (rule.above ? num > stats.mean : num < stats.mean) ? { style: rule.style } : null;
    }
    case "duplicate": {
      const c = stats.counts.get(text) ?? 0;
      return text !== "" && (rule.unique ? c === 1 : c > 1) ? { style: rule.style } : null;
    }
    case "textContains":
      return !isError(value) && text !== "" && text.toLowerCase().includes(rule.text.toLowerCase())
        ? { style: rule.style }
        : null;
  }
}
