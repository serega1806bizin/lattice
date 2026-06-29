import { BLANK, err, isBlank, isError } from "../contracts";
import type { CellError, Scalar, Value } from "../contracts";
import { compare, toText } from "../formula/coerce";
import { isNumericText } from "../model/cell";
import type { FunctionDef } from "./types";
import { toMatrix, wildcardToRegExp } from "./util";

type Predicate = (v: Scalar) => boolean;

function buildPairs(args: Value[], from: number): Array<[Scalar[][], Predicate]> | CellError {
  const pairs: Array<[Scalar[][], Predicate]> = [];
  for (let i = from; i + 1 < args.length; i += 2) {
    const crit = args[i + 1]!;
    if (Array.isArray(crit)) return err("#VALUE!");
    pairs.push([toMatrix(args[i]!), makeCriteria(crit)]);
  }
  return pairs;
}

function eachMatchAll(
  pairs: Array<[Scalar[][], Predicate]>,
  onMatch: (r: number, c: number) => void,
): void {
  const first = pairs[0]![0];
  for (let r = 0; r < first.length; r++) {
    const cols = first[r]!.length;
    for (let c = 0; c < cols; c++) {
      if (pairs.every(([range, pred]) => pred(range[r]?.[c] ?? BLANK))) onMatch(r, c);
    }
  }
}

const cellText = (v: Scalar): string | null => {
  const t = toText(v);
  return isError(t) ? null : t;
};

function makeCriteria(crit: Scalar): Predicate {
  if (typeof crit === "number" || typeof crit === "boolean") {
    return (v) => compareEq(v, crit);
  }
  if (isError(crit)) return () => false;

  const critStr = isBlank(crit) ? "" : crit;
  const m = /^(<=|>=|<>|=|<|>)([\s\S]*)$/.exec(critStr);
  const op = m ? m[1]! : "=";
  const operand = m ? m[2]! : critStr;

  if (isNumericText(operand)) {
    const num = Number(operand.trim());

    return (v) => {
      if (typeof v !== "number") return false;
      const c = compare(v, num);
      return !isError(c) && satisfies(op, c);
    };
  }

  if (op === "=" || op === "<>") {
    const re = wildcardToRegExp(operand);
    return (v) => {
      const text = cellText(v);
      const matched = text !== null && re.test(text);
      return op === "<>" ? !matched : matched;
    };
  }
  return (v) => {
    const c = compare(v, operand);
    return !isError(c) && satisfies(op, c);
  };
}

function compareEq(v: Scalar, target: Scalar): boolean {
  const c = compare(v, target);
  return !isError(c) && c === 0;
}

function satisfies(op: string, c: number): boolean {
  switch (op) {
    case "=":
      return c === 0;
    case "<>":
      return c !== 0;
    case "<":
      return c < 0;
    case ">":
      return c > 0;
    case "<=":
      return c <= 0;
    case ">=":
      return c >= 0;
    default:
      return false;
  }
}

function eachMatch(
  range: Scalar[][],
  pred: Predicate,
  onMatch: (r: number, c: number) => void,
): void {
  for (let r = 0; r < range.length; r++) {
    const row = range[r]!;
    for (let c = 0; c < row.length; c++) if (pred(row[c]!)) onMatch(r, c);
  }
}

export const CONDAGG_FUNCTIONS: FunctionDef[] = [
  {
    name: "COUNTIF",
    minArgs: 2,
    maxArgs: 2,
    eager: (args) => {
      if (Array.isArray(args[1])) return err("#VALUE!");
      const pred = makeCriteria(args[1]!);
      let count = 0;
      eachMatch(toMatrix(args[0]!), pred, () => (count += 1));
      return count;
    },
  },
  {
    name: "SUMIF",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      if (Array.isArray(args[1])) return err("#VALUE!");
      const range = toMatrix(args[0]!);
      const sumRange = args.length > 2 ? toMatrix(args[2]!) : range;
      const pred = makeCriteria(args[1]!);
      let sum = 0;
      let pending: Scalar | undefined;
      eachMatch(range, pred, (r, c) => {
        const v = sumRange[r]?.[c];
        if (typeof v === "number") sum += v;
        else if (isError(v)) pending = v;
      });
      return pending ?? sum;
    },
  },
  {
    name: "AVERAGEIF",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      if (Array.isArray(args[1])) return err("#VALUE!");
      const range = toMatrix(args[0]!);
      const avgRange = args.length > 2 ? toMatrix(args[2]!) : range;
      const pred = makeCriteria(args[1]!);
      let sum = 0;
      let count = 0;
      let pending: Scalar | undefined;
      eachMatch(range, pred, (r, c) => {
        const v = avgRange[r]?.[c];
        if (typeof v === "number") {
          sum += v;
          count += 1;
        } else if (isError(v)) {
          pending = v;
        }
      });
      if (pending !== undefined) return pending;
      return count === 0 ? err("#DIV/0!") : sum / count;
    },
  },
  {
    name: "COUNTIFS",
    minArgs: 2,
    maxArgs: Infinity,
    eager: (args) => {
      const pairs = buildPairs(args, 0);
      if (isError(pairs)) return pairs;
      let count = 0;
      eachMatchAll(pairs, () => (count += 1));
      return count;
    },
  },
  {
    name: "SUMIFS",
    minArgs: 3,
    maxArgs: Infinity,
    eager: (args) => {
      const sumRange = toMatrix(args[0]!);
      const pairs = buildPairs(args, 1);
      if (isError(pairs)) return pairs;
      let sum = 0;
      let pending: Scalar | undefined;
      eachMatchAll(pairs, (r, c) => {
        const v = sumRange[r]?.[c];
        if (typeof v === "number") sum += v;
        else if (isError(v)) pending = v;
      });
      return pending ?? sum;
    },
  },
  {
    name: "AVERAGEIFS",
    minArgs: 3,
    maxArgs: Infinity,
    eager: (args) => {
      const avgRange = toMatrix(args[0]!);
      const pairs = buildPairs(args, 1);
      if (isError(pairs)) return pairs;
      let sum = 0;
      let count = 0;
      let pending: Scalar | undefined;
      eachMatchAll(pairs, (r, c) => {
        const v = avgRange[r]?.[c];
        if (typeof v === "number") {
          sum += v;
          count += 1;
        } else if (isError(v)) pending = v;
      });
      if (pending !== undefined) return pending;
      return count === 0 ? err("#DIV/0!") : sum / count;
    },
  },
  {
    name: "MAXIFS",
    minArgs: 3,
    maxArgs: Infinity,
    eager: (args) => extremumIfs(args, true),
  },
  {
    name: "MINIFS",
    minArgs: 3,
    maxArgs: Infinity,
    eager: (args) => extremumIfs(args, false),
  },
];

function extremumIfs(args: Value[], wantMax: boolean): Scalar {
  const range = toMatrix(args[0]!);
  const pairs = buildPairs(args, 1);
  if (isError(pairs)) return pairs;
  let best: number | undefined;
  let pending: CellError | undefined;
  eachMatchAll(pairs, (r, c) => {
    const v = range[r]?.[c];
    if (typeof v === "number") {
      if (best === undefined || (wantMax ? v > best : v < best)) best = v;
    } else if (isError(v)) pending = v;
  });
  return pending ?? best ?? 0;
}
