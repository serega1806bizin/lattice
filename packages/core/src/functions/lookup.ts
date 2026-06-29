import { err, isError } from "../contracts";
import type { CellError, Scalar, Value } from "../contracts";
import { compare, toBool, toNumber, toText } from "../formula/coerce";
import type { FunctionDef } from "./types";
import { flatten, toMatrix, wildcardToRegExp } from "./util";

function xlookupIndex(lookup: Scalar, arr: Scalar[], mode: number): number {
  if (mode === 2) {
    const text = toText(lookup);
    if (isError(text)) return -1;
    const re = wildcardToRegExp(text);
    for (let i = 0; i < arr.length; i++) {
      const t = toText(arr[i]!);
      if (!isError(t) && re.test(t)) return i;
    }
    return -1;
  }
  let bestIdx = -1;
  let bestVal: Scalar | undefined;
  for (let i = 0; i < arr.length; i++) {
    const c = compare(arr[i]!, lookup);
    if (isError(c)) continue;
    if (c === 0) return i;
    if (mode === -1 && c < 0) {
      if (bestVal === undefined || (compare(arr[i]!, bestVal) as number) > 0) {
        bestIdx = i;
        bestVal = arr[i]!;
      }
    } else if (mode === 1 && c > 0) {
      if (bestVal === undefined || (compare(arr[i]!, bestVal) as number) < 0) {
        bestIdx = i;
        bestVal = arr[i]!;
      }
    }
  }
  return bestIdx;
}

function matchPos(lookup: Scalar, arr: Scalar[], type: number): number | CellError {
  if (type === 0) {
    for (let i = 0; i < arr.length; i++) {
      const c = compare(lookup, arr[i]!);
      if (!isError(c) && c === 0) return i + 1;
    }
    return err("#N/A");
  }

  let candidate = -1;
  for (let i = 0; i < arr.length; i++) {
    const c = compare(arr[i]!, lookup);
    if (isError(c)) continue;
    if (type === 1 ? c <= 0 : c >= 0) candidate = i;
    else break;
  }
  return candidate < 0 ? err("#N/A") : candidate + 1;
}

export const LOOKUP_FUNCTIONS: FunctionDef[] = [
  {
    name: "VLOOKUP",
    minArgs: 3,
    maxArgs: 4,
    eager: (args) => {
      const lookup = args[0]!;
      if (Array.isArray(lookup)) return err("#VALUE!");
      const table = toMatrix(args[1]!);
      const ci = toNumber(args[2]!);
      if (isError(ci)) return ci;
      const col = Math.trunc(ci);
      if (col < 1) return err("#VALUE!");
      const approx = args.length > 3 ? toBool(args[3]!) : true;
      if (isError(approx)) return approx;
      const pos = matchPos(
        lookup,
        table.map((r) => r[0]!),
        approx ? 1 : 0,
      );
      if (isError(pos)) return pos;
      const row = table[pos - 1]!;
      return col > row.length ? err("#REF!") : row[col - 1]!;
    },
  },
  {
    name: "HLOOKUP",
    minArgs: 3,
    maxArgs: 4,
    eager: (args) => {
      const lookup = args[0]!;
      if (Array.isArray(lookup)) return err("#VALUE!");
      const table = toMatrix(args[1]!);
      const ri = toNumber(args[2]!);
      if (isError(ri)) return ri;
      const rowIdx = Math.trunc(ri);
      if (rowIdx < 1) return err("#VALUE!");
      const approx = args.length > 3 ? toBool(args[3]!) : true;
      if (isError(approx)) return approx;
      const pos = matchPos(lookup, table[0] ?? [], approx ? 1 : 0);
      if (isError(pos)) return pos;
      if (rowIdx > table.length) return err("#REF!");
      return table[rowIdx - 1]![pos - 1]!;
    },
  },
  {
    name: "INDEX",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      const m = toMatrix(args[0]!);
      const rows = m.length;
      const cols = m[0]?.length ?? 0;
      const rn = toNumber(args[1]!);
      if (isError(rn)) return rn;
      let row = Math.trunc(rn);
      let col: number;
      if (args.length > 2) {
        const cn = toNumber(args[2]!);
        if (isError(cn)) return cn;
        col = Math.trunc(cn);
      } else if (rows === 1) {
        col = row;
        row = 1;
      } else if (cols === 1) {
        col = 1;
      } else {
        return err("#REF!");
      }
      if (row < 1 || row > rows || col < 1 || col > cols) return err("#REF!");
      return m[row - 1]![col - 1]!;
    },
  },
  {
    name: "MATCH",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      const lookup = args[0]!;
      if (Array.isArray(lookup)) return err("#VALUE!");
      let type = 1;
      if (args.length > 2) {
        const t = toNumber(args[2]!);
        if (isError(t)) return t;
        type = Math.sign(Math.trunc(t));
      }
      return matchPos(lookup, flatten(args[1]!), type);
    },
  },
  {
    name: "CHOOSE",
    minArgs: 2,
    maxArgs: Infinity,
    lazy: (args) => {
      const idx = toNumber(args[0]!());
      if (isError(idx)) return idx;
      const n = Math.trunc(idx);
      if (n < 1 || n > args.length - 1) return err("#VALUE!");
      return args[n]!();
    },
  },
  {
    name: "XLOOKUP",
    minArgs: 3,
    maxArgs: 6,
    eager: (args) => {
      const lookup = args[0]!;
      if (Array.isArray(lookup)) return err("#VALUE!");
      const lookupArr = flatten(args[1]!);
      const returnArr = flatten(args[2]!);
      let mode = 0;
      if (args.length > 4) {
        const m = toNumber(args[4]!);
        if (isError(m)) return m;
        mode = Math.trunc(m);
      }
      const idx = xlookupIndex(lookup, lookupArr, mode);
      if (idx < 0) {
        const fallback: Value | undefined = args[3];
        return fallback === undefined
          ? err("#N/A")
          : Array.isArray(fallback)
            ? err("#VALUE!")
            : fallback;
      }
      return returnArr[idx] ?? err("#REF!");
    },
  },
  {
    name: "LOOKUP",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      const lookup = args[0]!;
      if (Array.isArray(lookup)) return err("#VALUE!");
      const vector = flatten(args[1]!);
      const result = args.length > 2 ? flatten(args[2]!) : vector;
      const pos = matchPos(lookup, vector, 1);
      if (isError(pos)) return pos;
      return result[pos - 1] ?? err("#N/A");
    },
  },
  {
    name: "ROWS",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => toMatrix(args[0]!).length,
  },
  {
    name: "COLUMNS",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => toMatrix(args[0]!)[0]?.length ?? 0,
  },
];
