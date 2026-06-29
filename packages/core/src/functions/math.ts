import { err, isError } from "../contracts";
import type { CellError } from "../contracts";
import { pow } from "../formula/arith";
import { toNumber } from "../formula/coerce";
import { round15 } from "../number-format";
import type { EagerFn, FunctionDef } from "./types";
import { collectNumbers, toMatrix } from "./util";

type NumFn = (x: number) => number | CellError;
function unary(fn: NumFn): EagerFn {
  return (args) => {
    const n = toNumber(args[0]!);
    return isError(n) ? n : fn(n);
  };
}

type Num2 = (a: number, b: number) => number | CellError;
function binary(fn: Num2): EagerFn {
  return (args) => {
    const a = toNumber(args[0]!);
    if (isError(a)) return a;
    const b = toNumber(args[1]!);
    if (isError(b)) return b;
    return fn(a, b);
  };
}

function rounder(mode: "half" | "up" | "down"): EagerFn {
  return (args) => {
    const x = toNumber(args[0]!);
    if (isError(x)) return x;
    const d = toNumber(args[1]!);
    if (isError(d)) return d;
    const f = Math.pow(10, Math.trunc(d));
    if (mode === "half") {
      const v = round15(x * f);
      const r = v >= 0 ? Math.floor(v + 0.5) : Math.ceil(v - 0.5);
      return r / f;
    }
    const a = round15(Math.abs(x) * f);
    const r = mode === "up" ? Math.ceil(a) : Math.floor(a);
    return (Math.sign(x) * r) / f;
  };
}

function checkedUnary(fn: (x: number) => number, ok: (x: number) => boolean): EagerFn {
  return unary((x) => (ok(x) ? fn(x) : err("#NUM!")));
}

function gcd2(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

function factorial(n: number): number {
  let f = 1;
  for (let i = 2; i <= n; i++) f *= i;
  return f;
}

function nonNegInts(raw: number[]): number[] | CellError {
  const out: number[] = [];
  for (const n of raw) {
    const t = Math.trunc(n);
    if (t < 0) return err("#NUM!");
    out.push(t);
  }
  return out;
}

export const MATH_FUNCTIONS: FunctionDef[] = [
  {
    name: "SUM",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      let s = 0;
      for (const n of ns) s += n;
      return s;
    },
  },
  {
    name: "PRODUCT",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      if (ns.length === 0) return 0;
      let p = 1;
      for (const n of ns) p *= n;
      return p;
    },
  },
  { name: "ABS", minArgs: 1, maxArgs: 1, eager: unary((x) => Math.abs(x)) },
  { name: "INT", minArgs: 1, maxArgs: 1, eager: unary((x) => Math.floor(x)) },
  { name: "SIGN", minArgs: 1, maxArgs: 1, eager: unary((x) => Math.sign(x)) },
  {
    name: "SQRT",
    minArgs: 1,
    maxArgs: 1,
    eager: unary((x) => (x < 0 ? err("#NUM!") : Math.sqrt(x))),
  },
  { name: "POWER", minArgs: 2, maxArgs: 2, eager: binary((a, b) => pow(a, b)) },
  {
    name: "MOD",
    minArgs: 2,
    maxArgs: 2,
    eager: binary((a, b) => (b === 0 ? err("#DIV/0!") : a - b * Math.floor(a / b))),
  },
  { name: "ROUND", minArgs: 2, maxArgs: 2, eager: rounder("half") },
  { name: "ROUNDUP", minArgs: 2, maxArgs: 2, eager: rounder("up") },
  { name: "ROUNDDOWN", minArgs: 2, maxArgs: 2, eager: rounder("down") },
  {
    name: "TRUNC",
    minArgs: 1,
    maxArgs: 2,
    eager: (args) => {
      const x = toNumber(args[0]!);
      if (isError(x)) return x;
      let d = 0;
      if (args.length > 1) {
        const dd = toNumber(args[1]!);
        if (isError(dd)) return dd;
        d = Math.trunc(dd);
      }
      const f = Math.pow(10, d);
      return Math.trunc(x * f) / f;
    },
  },
  {
    name: "CEILING",
    minArgs: 1,
    maxArgs: 2,
    eager: (args) => {
      const x = toNumber(args[0]!);
      if (isError(x)) return x;
      let sig = x < 0 ? -1 : 1;
      if (args.length > 1) {
        const s = toNumber(args[1]!);
        if (isError(s)) return s;
        sig = s;
      }
      if (sig === 0) return 0;
      if (x > 0 && sig < 0) return err("#NUM!");
      return Math.ceil(round15(x / sig)) * sig;
    },
  },
  {
    name: "FLOOR",
    minArgs: 1,
    maxArgs: 2,
    eager: (args) => {
      const x = toNumber(args[0]!);
      if (isError(x)) return x;
      let sig = x < 0 ? -1 : 1;
      if (args.length > 1) {
        const s = toNumber(args[1]!);
        if (isError(s)) return s;
        sig = s;
      }
      if (sig === 0) return err("#DIV/0!");
      if (x > 0 && sig < 0) return err("#NUM!");
      return Math.floor(round15(x / sig)) * sig;
    },
  },
  {
    name: "MROUND",
    minArgs: 2,
    maxArgs: 2,
    eager: binary((x, m) => {
      if (m === 0) return 0;
      if (x * m < 0) return err("#NUM!");
      return Math.round(round15(x / m)) * m;
    }),
  },
  {
    name: "QUOTIENT",
    minArgs: 2,
    maxArgs: 2,
    eager: binary((a, b) => (b === 0 ? err("#DIV/0!") : Math.trunc(a / b))),
  },
  {
    name: "GCD",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      const ints = nonNegInts(ns);
      if (isError(ints)) return ints;
      return ints.reduce((g, n) => gcd2(g, n), 0);
    },
  },
  {
    name: "LCM",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      const ints = nonNegInts(ns);
      if (isError(ints)) return ints;
      return ints.reduce((l, n) => (l === 0 || n === 0 ? 0 : (l / gcd2(l, n)) * n), 1);
    },
  },
  {
    name: "SUMSQ",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      let s = 0;
      for (const n of ns) s += n * n;
      return s;
    },
  },
  {
    name: "SUMPRODUCT",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const mats = args.map((a) => toMatrix(a));
      const rows = mats[0]!.length;
      const cols = mats[0]![0]?.length ?? 0;
      for (const m of mats) {
        if (m.length !== rows || (m[0]?.length ?? 0) !== cols) return err("#VALUE!");
      }
      let sum = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          let prod = 1;
          for (const m of mats) {
            const v = m[r]?.[c];
            if (isError(v)) return v;
            prod *= typeof v === "number" ? v : typeof v === "boolean" ? (v ? 1 : 0) : 0;
          }
          sum += prod;
        }
      }
      return sum;
    },
  },
  { name: "PI", minArgs: 0, maxArgs: 0, eager: () => Math.PI },
  { name: "EXP", minArgs: 1, maxArgs: 1, eager: unary((x) => Math.exp(x)) },
  { name: "LN", minArgs: 1, maxArgs: 1, eager: checkedUnary(Math.log, (x) => x > 0) },
  { name: "LOG10", minArgs: 1, maxArgs: 1, eager: checkedUnary(Math.log10, (x) => x > 0) },
  {
    name: "LOG",
    minArgs: 1,
    maxArgs: 2,
    eager: (args) => {
      const x = toNumber(args[0]!);
      if (isError(x)) return x;
      if (x <= 0) return err("#NUM!");
      let base = 10;
      if (args.length > 1) {
        const b = toNumber(args[1]!);
        if (isError(b)) return b;
        base = b;
      }
      if (base <= 0 || base === 1) return err("#NUM!");
      return Math.log(x) / Math.log(base);
    },
  },
  { name: "SIN", minArgs: 1, maxArgs: 1, eager: unary((x) => Math.sin(x)) },
  { name: "COS", minArgs: 1, maxArgs: 1, eager: unary((x) => Math.cos(x)) },
  { name: "TAN", minArgs: 1, maxArgs: 1, eager: unary((x) => Math.tan(x)) },
  {
    name: "ASIN",
    minArgs: 1,
    maxArgs: 1,
    eager: checkedUnary(Math.asin, (x) => x >= -1 && x <= 1),
  },
  {
    name: "ACOS",
    minArgs: 1,
    maxArgs: 1,
    eager: checkedUnary(Math.acos, (x) => x >= -1 && x <= 1),
  },
  { name: "ATAN", minArgs: 1, maxArgs: 1, eager: unary((x) => Math.atan(x)) },
  { name: "SINH", minArgs: 1, maxArgs: 1, eager: unary((x) => Math.sinh(x)) },
  { name: "COSH", minArgs: 1, maxArgs: 1, eager: unary((x) => Math.cosh(x)) },
  { name: "TANH", minArgs: 1, maxArgs: 1, eager: unary((x) => Math.tanh(x)) },

  { name: "ATAN2", minArgs: 2, maxArgs: 2, eager: binary((x, y) => Math.atan2(y, x)) },
  { name: "DEGREES", minArgs: 1, maxArgs: 1, eager: unary((x) => (x * 180) / Math.PI) },
  { name: "RADIANS", minArgs: 1, maxArgs: 1, eager: unary((x) => (x * Math.PI) / 180) },
  {
    name: "SQRTPI",
    minArgs: 1,
    maxArgs: 1,
    eager: checkedUnary(
      (x) => Math.sqrt(x * Math.PI),
      (x) => x >= 0,
    ),
  },
  {
    name: "EVEN",
    minArgs: 1,
    maxArgs: 1,
    eager: unary((x) => {
      const c = Math.ceil(Math.abs(x) / 2) * 2;
      return x < 0 ? -c : c;
    }),
  },
  {
    name: "ODD",
    minArgs: 1,
    maxArgs: 1,
    eager: unary((x) => {
      let r = Math.ceil(Math.abs(x));
      if (r % 2 === 0) r += 1;
      return x < 0 ? -r : r;
    }),
  },
  {
    name: "FACT",
    minArgs: 1,
    maxArgs: 1,
    eager: unary((x) => (x < 0 ? err("#NUM!") : factorial(Math.trunc(x)))),
  },
  {
    name: "COMBIN",
    minArgs: 2,
    maxArgs: 2,
    eager: binary((n, k) => {
      n = Math.trunc(n);
      k = Math.trunc(k);
      if (n < 0 || k < 0 || k > n) return err("#NUM!");
      return Math.round(factorial(n) / (factorial(k) * factorial(n - k)));
    }),
  },
  {
    name: "PERMUT",
    minArgs: 2,
    maxArgs: 2,
    eager: binary((n, k) => {
      n = Math.trunc(n);
      k = Math.trunc(k);
      if (n < 0 || k < 0 || k > n) return err("#NUM!");
      return Math.round(factorial(n) / factorial(n - k));
    }),
  },
  { name: "RAND", minArgs: 0, maxArgs: 0, volatile: true, eager: () => Math.random() },
  {
    name: "RANDBETWEEN",
    minArgs: 2,
    maxArgs: 2,
    volatile: true,
    eager: binary((a, b) => {
      const lo = Math.ceil(a);
      const hi = Math.floor(b);
      if (lo > hi) return err("#NUM!");
      return lo + Math.floor(Math.random() * (hi - lo + 1));
    }),
  },
];
