import { err, isBlank, isError } from "../contracts";
import type { CellError, Value } from "../contracts";
import { toNumber } from "../formula/coerce";
import { isNumericText } from "../model/cell";
import type { EagerFn, FunctionDef } from "./types";
import { collectNumbers, scalars } from "./util";

function mean(ns: number[]): number {
  let s = 0;
  for (const n of ns) s += n;
  return s / ns.length;
}

function variance(ns: number[], sample: boolean): number | CellError {
  if (ns.length < (sample ? 2 : 1)) return err("#DIV/0!");
  const m = mean(ns);
  let s = 0;
  for (const x of ns) s += (x - m) ** 2;
  return s / (ns.length - (sample ? 1 : 0));
}

function numAgg(fn: (ns: number[]) => number | CellError): EagerFn {
  return (args) => {
    const ns = collectNumbers(args);
    if (isError(ns)) return ns;
    return fn(ns);
  };
}

function percentile(ns: number[], k: number, inclusive: boolean): number | CellError {
  if (ns.length === 0) return err("#NUM!");
  const s = [...ns].sort((a, b) => a - b);
  const n = s.length;
  const pos = inclusive ? k * (n - 1) : k * (n + 1) - 1;
  if (inclusive ? k < 0 || k > 1 : pos < 0 || pos > n - 1) return err("#NUM!");
  const lo = Math.floor(pos);
  const frac = pos - lo;
  const base = s[lo]!;
  const next = s[lo + 1] ?? base;
  return base + frac * (next - base);
}

function nthValue(args: Value[], largest: boolean): number | CellError {
  const ns = collectNumbers([args[0]!]);
  if (isError(ns)) return ns;
  const k = toNumber(args[1]!);
  if (isError(k)) return k;
  const kk = Math.trunc(k);
  if (kk < 1 || kk > ns.length) return err("#NUM!");
  const s = [...ns].sort((a, b) => (largest ? b - a : a - b));
  return s[kk - 1]!;
}

function extremum(ns: number[], wantMax: boolean): number {
  let m = ns[0]!;
  for (let i = 1; i < ns.length; i++) {
    const v = ns[i]!;
    if (wantMax ? v > m : v < m) m = v;
  }
  return m;
}

function countNumbers(args: Value[]): number {
  let c = 0;
  for (const arg of args) {
    if (Array.isArray(arg)) {
      for (const row of arg) for (const v of row) if (typeof v === "number") c += 1;
    } else if (typeof arg === "number" || typeof arg === "boolean") {
      c += 1;
    } else if (typeof arg === "string" && isNumericText(arg)) {
      c += 1;
    }
  }
  return c;
}

export const STATS_FUNCTIONS: FunctionDef[] = [
  {
    name: "AVERAGE",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      if (ns.length === 0) return err("#DIV/0!");
      let s = 0;
      for (const n of ns) s += n;
      return s / ns.length;
    },
  },
  { name: "COUNT", minArgs: 1, maxArgs: Infinity, eager: (args) => countNumbers(args) },
  {
    name: "COUNTA",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      let c = 0;
      for (const arg of args) for (const v of scalars(arg)) if (!isBlank(v)) c += 1;
      return c;
    },
  },
  {
    name: "MIN",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      return ns.length === 0 ? 0 : extremum(ns, false);
    },
  },
  {
    name: "MAX",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      return ns.length === 0 ? 0 : extremum(ns, true);
    },
  },
  {
    name: "MEDIAN",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      if (ns.length === 0) return err("#NUM!");
      const s = [...ns].sort((a, b) => a - b);
      const m = s.length >> 1;
      return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
    },
  },
  {
    name: "COUNTBLANK",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      let c = 0;
      for (const v of scalars(args[0]!)) if (isBlank(v) || v === "") c += 1;
      return c;
    },
  },

  { name: "VAR.S", minArgs: 1, maxArgs: Infinity, eager: numAgg((ns) => variance(ns, true)) },
  { name: "VAR", minArgs: 1, maxArgs: Infinity, eager: numAgg((ns) => variance(ns, true)) },
  { name: "VAR.P", minArgs: 1, maxArgs: Infinity, eager: numAgg((ns) => variance(ns, false)) },
  { name: "VARP", minArgs: 1, maxArgs: Infinity, eager: numAgg((ns) => variance(ns, false)) },
  {
    name: "STDEV.S",
    minArgs: 1,
    maxArgs: Infinity,
    eager: numAgg((ns) => {
      const v = variance(ns, true);
      return isError(v) ? v : Math.sqrt(v);
    }),
  },
  {
    name: "STDEV",
    minArgs: 1,
    maxArgs: Infinity,
    eager: numAgg((ns) => {
      const v = variance(ns, true);
      return isError(v) ? v : Math.sqrt(v);
    }),
  },
  {
    name: "STDEV.P",
    minArgs: 1,
    maxArgs: Infinity,
    eager: numAgg((ns) => {
      const v = variance(ns, false);
      return isError(v) ? v : Math.sqrt(v);
    }),
  },
  {
    name: "STDEVP",
    minArgs: 1,
    maxArgs: Infinity,
    eager: numAgg((ns) => {
      const v = variance(ns, false);
      return isError(v) ? v : Math.sqrt(v);
    }),
  },
  { name: "LARGE", minArgs: 2, maxArgs: 2, eager: (args) => nthValue(args, true) },
  { name: "SMALL", minArgs: 2, maxArgs: 2, eager: (args) => nthValue(args, false) },
  {
    name: "PERCENTILE.INC",
    minArgs: 2,
    maxArgs: 2,
    eager: (args) => percentileArg(args, true),
  },
  { name: "PERCENTILE", minArgs: 2, maxArgs: 2, eager: (args) => percentileArg(args, true) },
  {
    name: "PERCENTILE.EXC",
    minArgs: 2,
    maxArgs: 2,
    eager: (args) => percentileArg(args, false),
  },
  { name: "QUARTILE.INC", minArgs: 2, maxArgs: 2, eager: (args) => quartileArg(args, true) },
  { name: "QUARTILE", minArgs: 2, maxArgs: 2, eager: (args) => quartileArg(args, true) },
  { name: "QUARTILE.EXC", minArgs: 2, maxArgs: 2, eager: (args) => quartileArg(args, false) },
  {
    name: "RANK",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => rank(args),
  },
  { name: "RANK.EQ", minArgs: 2, maxArgs: 3, eager: (args) => rank(args) },
  { name: "MODE", minArgs: 1, maxArgs: Infinity, eager: (args) => mode(args) },
  { name: "MODE.SNGL", minArgs: 1, maxArgs: Infinity, eager: (args) => mode(args) },
  {
    name: "GEOMEAN",
    minArgs: 1,
    maxArgs: Infinity,
    eager: numAgg((ns) => {
      if (ns.length === 0) return err("#NUM!");
      let p = 1;
      for (const n of ns) {
        if (n <= 0) return err("#NUM!");
        p *= n;
      }
      return p ** (1 / ns.length);
    }),
  },
  {
    name: "HARMEAN",
    minArgs: 1,
    maxArgs: Infinity,
    eager: numAgg((ns) => {
      if (ns.length === 0) return err("#NUM!");
      let s = 0;
      for (const n of ns) {
        if (n <= 0) return err("#NUM!");
        s += 1 / n;
      }
      return ns.length / s;
    }),
  },
];

function percentileArg(args: Value[], inclusive: boolean): number | CellError {
  const ns = collectNumbers([args[0]!]);
  if (isError(ns)) return ns;
  const k = toNumber(args[1]!);
  if (isError(k)) return k;
  return percentile(ns, k, inclusive);
}

function quartileArg(args: Value[], inclusive: boolean): number | CellError {
  const ns = collectNumbers([args[0]!]);
  if (isError(ns)) return ns;
  const q = toNumber(args[1]!);
  if (isError(q)) return q;
  const qq = Math.trunc(q);
  if (qq < 0 || qq > 4) return err("#NUM!");
  return percentile(ns, qq / 4, inclusive);
}

function rank(args: Value[]): number | CellError {
  const x = toNumber(args[0]!);
  if (isError(x)) return x;
  const ns = collectNumbers([args[1]!]);
  if (isError(ns)) return ns;
  let order = 0;
  if (args.length > 2) {
    const o = toNumber(args[2]!);
    if (isError(o)) return o;
    order = o;
  }
  if (!ns.includes(x)) return err("#N/A");
  let r = 1;
  for (const n of ns) {
    if (order === 0 ? n > x : n < x) r += 1;
  }
  return r;
}

function mode(args: Value[]): number | CellError {
  const ns = collectNumbers(args);
  if (isError(ns)) return ns;
  const counts = new Map<number, number>();
  let best = NaN;
  let bestCount = 1;
  for (const n of ns) {
    const c = (counts.get(n) ?? 0) + 1;
    counts.set(n, c);
    if (c > bestCount) {
      bestCount = c;
      best = n;
    }
  }
  return Number.isNaN(best) ? err("#N/A") : best;
}
