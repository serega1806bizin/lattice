import { err, isError } from "../contracts";
import type { CellError, Value } from "../contracts";
import { toNumber } from "../formula/coerce";
import type { FunctionDef } from "./types";
import { flatten } from "./util";

function pmt(rate: number, nper: number, pv: number, fv = 0, type = 0): number {
  if (rate === 0) return -(pv + fv) / nper;
  const p = Math.pow(1 + rate, nper);
  return (-(pv * p + fv) * rate) / ((p - 1) * (1 + rate * type));
}

function fvAt(rate: number, nper: number, pmtv: number, pv: number, type: number): number {
  if (rate === 0) return -(pv + pmtv * nper);
  const p = Math.pow(1 + rate, nper);
  return -(pv * p + pmtv * (1 + rate * type) * ((p - 1) / rate));
}

function ipmt(rate: number, per: number, nper: number, pv: number): number {
  const payment = pmt(rate, nper, pv, 0, 0);
  return fvAt(rate, per - 1, payment, pv, 0) * rate;
}

function addThousands(s: string): string {
  const neg = s.startsWith("-");
  const body = neg ? s.slice(1) : s;
  const [int, frac] = body.split(".");
  const grouped = int!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + (frac ? `${grouped}.${frac}` : grouped);
}

function fin3(
  args: Value[],
  fn: (a: number, b: number, c: number) => number | CellError,
): number | CellError {
  const a = toNumber(args[0]!);
  if (isError(a)) return a;
  const b = toNumber(args[1]!);
  if (isError(b)) return b;
  const c = toNumber(args[2]!);
  if (isError(c)) return c;
  return fn(a, b, c);
}

function four(args: Value[]): [number, number, number, number] | CellError {
  const out: number[] = [];
  for (let i = 0; i < 4; i++) {
    const n = toNumber(args[i]!);
    if (isError(n)) return n;
    out.push(n);
  }
  return out as [number, number, number, number];
}

function cumulative(args: Value[], interest: boolean): number | CellError {
  const rate = toNumber(args[0]!);
  if (isError(rate)) return rate;
  const nper = toNumber(args[1]!);
  if (isError(nper)) return nper;
  const pv = toNumber(args[2]!);
  if (isError(pv)) return pv;
  const start = toNumber(args[3]!);
  if (isError(start)) return start;
  const end = toNumber(args[4]!);
  if (isError(end)) return end;
  const payment = pmt(rate, nper, pv, 0, 0);
  let total = 0;
  for (let per = Math.trunc(start); per <= Math.trunc(end); per++) {
    const ip = ipmt(rate, per, nper, pv);
    total += interest ? ip : payment - ip;
  }
  return total;
}

export const FINANCIAL_EXT_FUNCTIONS: FunctionDef[] = [
  {
    name: "FIXED",
    minArgs: 1,
    maxArgs: 3,
    eager: (args) => {
      const n = toNumber(args[0]!);
      if (isError(n)) return n;
      const d = args.length > 1 ? toNumber(args[1]!) : 2;
      if (isError(d)) return d;
      const noCommas = args.length > 2 && args[2] !== false && args[2] !== 0;
      const fixed = n.toFixed(Math.max(0, Math.trunc(d)));
      return noCommas ? fixed : addThousands(fixed);
    },
  },
  {
    name: "DOLLAR",
    minArgs: 1,
    maxArgs: 2,
    eager: (args) => {
      const n = toNumber(args[0]!);
      if (isError(n)) return n;
      const d = args.length > 1 ? toNumber(args[1]!) : 2;
      if (isError(d)) return d;
      const dec = Math.max(0, Math.trunc(d));
      const s = addThousands(Math.abs(n).toFixed(dec));
      return n < 0 ? `($${s})` : `$${s}`;
    },
  },
  {
    name: "SLN",
    minArgs: 3,
    maxArgs: 3,
    eager: (args) =>
      fin3(args, (cost, salvage, life) => (life === 0 ? err("#DIV/0!") : (cost - salvage) / life)),
  },
  {
    name: "SYD",
    minArgs: 4,
    maxArgs: 4,
    eager: (args) => {
      const v = four(args);
      if (isError(v)) return v;
      const [cost, salvage, life, per] = v;
      if (life <= 0) return err("#NUM!");
      return ((cost - salvage) * (life - per + 1) * 2) / (life * (life + 1));
    },
  },
  {
    name: "DDB",
    minArgs: 4,
    maxArgs: 5,
    eager: (args) => {
      const v = four(args);
      if (isError(v)) return v;
      const [cost, salvage, life, period] = v;
      const factor = args.length > 4 ? toNumber(args[4]!) : 2;
      if (isError(factor)) return factor;
      let book = cost;
      let dep = 0;
      for (let p = 1; p <= Math.trunc(period); p++) {
        dep = Math.min((book * factor) / life, book - salvage);
        if (dep < 0) dep = 0;
        book -= dep;
      }
      return dep;
    },
  },
  {
    name: "XNPV",
    minArgs: 3,
    maxArgs: 3,
    eager: (args) => {
      const rate = toNumber(args[0]!);
      if (isError(rate)) return rate;
      const values = flatten(args[1]!).filter((x): x is number => typeof x === "number");
      const dates = flatten(args[2]!).filter((x): x is number => typeof x === "number");
      if (values.length === 0 || values.length !== dates.length) return err("#NUM!");
      const d0 = dates[0]!;
      let sum = 0;
      for (let i = 0; i < values.length; i++) {
        sum += values[i]! / Math.pow(1 + rate, (dates[i]! - d0) / 365);
      }
      return sum;
    },
  },
  {
    name: "XIRR",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      const values = flatten(args[0]!).filter((x): x is number => typeof x === "number");
      const dates = flatten(args[1]!).filter((x): x is number => typeof x === "number");
      if (values.length === 0 || values.length !== dates.length) return err("#NUM!");
      const d0 = dates[0]!;
      const xnpv = (rate: number): number => {
        let s = 0;
        for (let i = 0; i < values.length; i++)
          s += values[i]! / Math.pow(1 + rate, (dates[i]! - d0) / 365);
        return s;
      };
      const guess = args.length > 2 ? toNumber(args[2]!) : 0.1;
      if (isError(guess)) return guess;
      let r = guess;
      for (let i = 0; i < 100; i++) {
        const f = xnpv(r);
        const deriv = (xnpv(r + 1e-6) - f) / 1e-6;
        if (deriv === 0) break;
        const rn = r - f / deriv;
        if (Math.abs(rn - r) < 1e-8) return rn;
        r = rn;
      }
      return err("#NUM!");
    },
  },
  { name: "CUMIPMT", minArgs: 6, maxArgs: 6, eager: (args) => cumulative(args, true) },
  { name: "CUMPRINC", minArgs: 6, maxArgs: 6, eager: (args) => cumulative(args, false) },
];
