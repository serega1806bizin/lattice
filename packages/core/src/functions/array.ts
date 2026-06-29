import { BLANK, err, isBlank, isError } from "../contracts";
import type { CellError, Scalar, Value } from "../contracts";
import { compare, toNumber } from "../formula/coerce";
import type { FunctionDef } from "./types";
import { flatten, toMatrix } from "./util";

function reqInt(v: Value): number | CellError {
  const n = toNumber(v);
  return isError(n) ? n : Math.trunc(n);
}

function transpose(m: Scalar[][]): Scalar[][] {
  const rows = m.length;
  const cols = m[0]?.length ?? 0;
  const out: Scalar[][] = [];
  for (let c = 0; c < cols; c++) {
    const line: Scalar[] = [];
    for (let r = 0; r < rows; r++) line.push(m[r]?.[c] ?? BLANK);
    out.push(line);
  }
  return out;
}

function keyOf(line: Scalar[]): string {
  return line
    .map((v) => {
      if (isError(v)) return `e:${v.code}`;
      if (isBlank(v)) return "_";
      if (typeof v === "number") return `n:${v}`;
      if (typeof v === "boolean") return `b:${v}`;
      return `s:${v}`;
    })
    .join("");
}

function truthy(v: Scalar): boolean {
  if (typeof v === "number") return v !== 0;
  if (typeof v === "boolean") return v;
  return false;
}

export const ARRAY_FUNCTIONS: FunctionDef[] = [
  {
    name: "TRANSPOSE",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => transpose(toMatrix(args[0]!)),
  },
  {
    name: "SEQUENCE",
    minArgs: 1,
    maxArgs: 4,
    eager: (args) => {
      const rows = reqInt(args[0]!);
      if (isError(rows)) return rows;
      const cols = args.length > 1 ? reqInt(args[1]!) : 1;
      if (isError(cols)) return cols;
      const start = args.length > 2 ? toNumber(args[2]!) : 1;
      if (isError(start)) return start;
      const step = args.length > 3 ? toNumber(args[3]!) : 1;
      if (isError(step)) return step;
      if (rows < 1 || cols < 1) return err("#VALUE!");
      const out: Scalar[][] = [];
      for (let r = 0; r < rows; r++) {
        const line: Scalar[] = [];
        for (let c = 0; c < cols; c++) line.push(start + (r * cols + c) * step);
        out.push(line);
      }
      return out;
    },
  },
  {
    name: "RANDARRAY",
    minArgs: 0,
    maxArgs: 5,
    volatile: true,
    eager: (args) => {
      const rows = args.length > 0 ? reqInt(args[0]!) : 1;
      if (isError(rows)) return rows;
      const cols = args.length > 1 ? reqInt(args[1]!) : 1;
      if (isError(cols)) return cols;
      const min = args.length > 2 ? toNumber(args[2]!) : 0;
      if (isError(min)) return min;
      const max = args.length > 3 ? toNumber(args[3]!) : 1;
      if (isError(max)) return max;
      const integer = args.length > 4 ? truthy(args[4] as Scalar) : false;
      if (rows < 1 || cols < 1) return err("#VALUE!");
      const out: Scalar[][] = [];
      for (let r = 0; r < rows; r++) {
        const line: Scalar[] = [];
        for (let c = 0; c < cols; c++) {
          line.push(
            integer
              ? Math.floor(min + Math.random() * (max - min + 1))
              : min + Math.random() * (max - min),
          );
        }
        out.push(line);
      }
      return out;
    },
  },
  {
    name: "UNIQUE",
    minArgs: 1,
    maxArgs: 3,
    eager: (args) => {
      const byCol = args.length > 1 ? truthy(args[1] as Scalar) : false;
      const exactlyOnce = args.length > 2 ? truthy(args[2] as Scalar) : false;
      const m = toMatrix(args[0]!);
      const lines = byCol ? transpose(m) : m;
      const seen = new Map<string, { line: Scalar[]; count: number }>();
      const order: string[] = [];
      for (const line of lines) {
        const k = keyOf(line);
        const e = seen.get(k);
        if (e) e.count += 1;
        else {
          seen.set(k, { line, count: 1 });
          order.push(k);
        }
      }
      let result = order.map((k) => seen.get(k)!);
      if (exactlyOnce) result = result.filter((e) => e.count === 1);
      const out = result.map((e) => e.line);
      return byCol ? transpose(out) : out;
    },
  },
  {
    name: "SORT",
    minArgs: 1,
    maxArgs: 4,
    eager: (args) => {
      const m = toMatrix(args[0]!);
      const index = args.length > 1 ? reqInt(args[1]!) : 1;
      if (isError(index)) return index;
      const order = args.length > 2 ? reqInt(args[2]!) : 1;
      if (isError(order)) return order;
      const byCol = args.length > 3 ? truthy(args[3] as Scalar) : false;
      const lines = (byCol ? transpose(m) : m).map((l) => [...l]);
      const ki = index - 1;
      lines.sort((a, b) => {
        const c = compare(a[ki] ?? BLANK, b[ki] ?? BLANK);
        const cmp = typeof c === "number" ? c : 0;
        return order < 0 ? -cmp : cmp;
      });
      return byCol ? transpose(lines) : lines;
    },
  },
  {
    name: "SORTBY",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      const m = toMatrix(args[0]!);
      const by = flatten(args[1]!);
      const order = args.length > 2 ? reqInt(args[2]!) : 1;
      if (isError(order)) return order;
      const indexed = m.map((row, i) => ({ row, key: by[i] ?? BLANK }));
      indexed.sort((a, b) => {
        const c = compare(a.key, b.key);
        const cmp = typeof c === "number" ? c : 0;
        return order < 0 ? -cmp : cmp;
      });
      return indexed.map((x) => x.row);
    },
  },
  {
    name: "FILTER",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      const m = toMatrix(args[0]!);
      const include = flatten(args[1]!);
      const out = m.filter((_, i) => truthy(include[i] ?? BLANK));
      if (out.length === 0) return args.length > 2 ? args[2]! : err("#CALC!");
      return out;
    },
  },
];
