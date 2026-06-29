import { err, isError } from "../contracts";
import type { CellError, Value } from "../contracts";
import { toNumber } from "../formula/coerce";
import type { FunctionDef } from "./types";
import { flatten } from "./util";

function opt(args: Value[], i: number, fallback: number): number | CellError {
  if (args.length <= i) return fallback;
  return toNumber(args[i]!);
}

function pmtCalc(rate: number, nper: number, pv: number, fv: number, type: number): number {
  if (rate === 0) return -(pv + fv) / nper;
  const p = Math.pow(1 + rate, nper);
  return (-(pv * p + fv) * rate) / ((p - 1) * (1 + rate * type));
}

function fvCalc(rate: number, nper: number, pmt: number, pv: number, type: number): number {
  if (rate === 0) return -(pv + pmt * nper);
  const p = Math.pow(1 + rate, nper);
  return -(pv * p + pmt * (1 + rate * type) * ((p - 1) / rate));
}

function nums(args: Value[], count: number, defaults: number[]): number[] | CellError {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const v = opt(args, i, defaults[i] ?? 0);
    if (isError(v)) return v;
    out.push(v);
  }
  return out;
}

export const FINANCIAL_FUNCTIONS: FunctionDef[] = [
  {
    name: "PMT",
    minArgs: 3,
    maxArgs: 5,
    eager: (args) => {
      const n = nums(args, 5, [0, 0, 0, 0, 0]);
      if (isError(n)) return n;
      const [rate, nper, pv, fv, type] = n as [number, number, number, number, number];
      return pmtCalc(rate, nper, pv, fv, type);
    },
  },
  {
    name: "FV",
    minArgs: 3,
    maxArgs: 5,
    eager: (args) => {
      const n = nums(args, 5, [0, 0, 0, 0, 0]);
      if (isError(n)) return n;
      const [rate, nper, pmt, pv, type] = n as [number, number, number, number, number];
      return fvCalc(rate, nper, pmt, pv, type);
    },
  },
  {
    name: "PV",
    minArgs: 3,
    maxArgs: 5,
    eager: (args) => {
      const n = nums(args, 5, [0, 0, 0, 0, 0]);
      if (isError(n)) return n;
      const [rate, nper, pmt, fv, type] = n as [number, number, number, number, number];
      if (rate === 0) return -(fv + pmt * nper);
      const p = Math.pow(1 + rate, nper);
      return -(fv + pmt * (1 + rate * type) * ((p - 1) / rate)) / p;
    },
  },
  {
    name: "NPER",
    minArgs: 3,
    maxArgs: 5,
    eager: (args) => {
      const n = nums(args, 5, [0, 0, 0, 0, 0]);
      if (isError(n)) return n;
      const [rate, pmt, pv, fv, type] = n as [number, number, number, number, number];
      if (rate === 0) return pmt === 0 ? err("#NUM!") : -(pv + fv) / pmt;
      const adj = pmt * (1 + rate * type);
      const num = adj - fv * rate;
      const den = pv * rate + adj;
      if (den === 0 || num / den <= 0) return err("#NUM!");
      return Math.log(num / den) / Math.log(1 + rate);
    },
  },
  {
    name: "RATE",
    minArgs: 3,
    maxArgs: 6,
    eager: (args) => {
      const n = nums(args, 6, [0, 0, 0, 0, 0, 0.1]);
      if (isError(n)) return n;
      const [nper, pmt, pv, fv, type, guess] = n as [
        number,
        number,
        number,
        number,
        number,
        number,
      ];
      const tvm = (r: number): number => {
        if (r === 0) return pv + pmt * nper + fv;
        const p = Math.pow(1 + r, nper);
        return pv * p + pmt * (1 + r * type) * ((p - 1) / r) + fv;
      };
      let r = guess;
      for (let i = 0; i < 80; i++) {
        const f = tvm(r);
        if (Math.abs(f) < 1e-8) return r;
        const deriv = (tvm(r + 1e-6) - f) / 1e-6;
        if (deriv === 0) break;
        r -= f / deriv;
      }
      return err("#NUM!");
    },
  },
  {
    name: "NPV",
    minArgs: 2,
    maxArgs: Infinity,
    eager: (args) => {
      const rate = toNumber(args[0]!);
      if (isError(rate)) return rate;
      let npv = 0;
      let i = 1;
      for (let k = 1; k < args.length; k++) {
        for (const v of flatten(args[k]!)) {
          if (isError(v)) return v;
          if (typeof v === "number") {
            npv += v / Math.pow(1 + rate, i);
            i += 1;
          }
        }
      }
      return npv;
    },
  },
  {
    name: "IRR",
    minArgs: 1,
    maxArgs: 2,
    eager: (args) => {
      const vals = flatten(args[0]!).filter((v): v is number => typeof v === "number");
      if (vals.length === 0) return err("#NUM!");
      const guess = args.length > 1 ? toNumber(args[1]!) : 0.1;
      if (isError(guess)) return guess;
      const npvAt = (r: number): number => {
        let s = 0;
        for (let i = 0; i < vals.length; i++) s += vals[i]! / Math.pow(1 + r, i);
        return s;
      };
      let r = guess;
      for (let i = 0; i < 80; i++) {
        const f = npvAt(r);
        const deriv = (npvAt(r + 1e-6) - f) / 1e-6;
        if (deriv === 0) break;
        const rn = r - f / deriv;
        if (Math.abs(rn - r) < 1e-8) return rn;
        r = rn;
      }
      return err("#NUM!");
    },
  },
  {
    name: "IPMT",
    minArgs: 4,
    maxArgs: 6,
    eager: (args) => {
      const n = nums(args, 6, [0, 0, 0, 0, 0, 0]);
      if (isError(n)) return n;
      const [rate, per, nper, pv, fv, type] = n as [number, number, number, number, number, number];
      if (per < 1 || per > nper) return err("#NUM!");
      if (per === 1 && type === 1) return 0;
      const pmt = pmtCalc(rate, nper, pv, fv, type);
      const bal = fvCalc(rate, per - 1, pmt, pv, type);
      return type === 1 ? (bal * rate) / (1 + rate) : bal * rate;
    },
  },
  {
    name: "PPMT",
    minArgs: 4,
    maxArgs: 6,
    eager: (args) => {
      const n = nums(args, 6, [0, 0, 0, 0, 0, 0]);
      if (isError(n)) return n;
      const [rate, per, nper, pv, fv, type] = n as [number, number, number, number, number, number];
      if (per < 1 || per > nper) return err("#NUM!");
      const pmt = pmtCalc(rate, nper, pv, fv, type);
      const ipmt =
        per === 1 && type === 1
          ? 0
          : fvCalc(rate, per - 1, pmt, pv, type) * rate * (type === 1 ? 1 / (1 + rate) : 1);
      return pmt - ipmt;
    },
  },
];
