import { err, isError } from "../contracts";
import type { Value } from "../contracts";
import { toNumber } from "../formula/coerce";
import type { FunctionDef } from "./types";
import { collectNumbers } from "./util";

function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return x >= 0 ? y : -y;
}

const normCdf = (z: number): number => 0.5 * (1 + erf(z / Math.SQRT2));
const normPdf = (z: number): number => Math.exp(-(z * z) / 2) / Math.sqrt(2 * Math.PI);

function normSInv(p: number): number {
  if (p <= 0 || p >= 1) return NaN;
  // inverse standard-normal CDF by bisection (~1e-7)
  let lo = -8;
  let hi = 8;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (normCdf(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

function gammaln(x: number): number {
  const g = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - gammaln(1 - x);
  x -= 1;
  let a = 0.99999999999980993;
  const t = x + 7.5;
  for (let i = 0; i < g.length; i++) a += g[i]! / (x + i + 1);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

export const STAT_DIST_FUNCTIONS: FunctionDef[] = [
  {
    name: "NORM.S.DIST",
    minArgs: 2,
    maxArgs: 2,
    eager: (args) => {
      const z = toNumber(args[0]!);
      if (isError(z)) return z;
      const cum = args[1] !== false && args[1] !== 0;
      return cum ? normCdf(z) : normPdf(z);
    },
  },
  {
    name: "NORM.DIST",
    minArgs: 4,
    maxArgs: 4,
    eager: (args) => {
      const x = toNumber(args[0]!);
      if (isError(x)) return x;
      const m = toNumber(args[1]!);
      if (isError(m)) return m;
      const sd = toNumber(args[2]!);
      if (isError(sd)) return sd;
      if (sd <= 0) return err("#NUM!");
      const cum = args[3] !== false && args[3] !== 0;
      return cum ? normCdf((x - m) / sd) : normPdf((x - m) / sd) / sd;
    },
  },
  {
    name: "NORM.S.INV",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const p = toNumber(args[0]!);
      if (isError(p)) return p;
      const r = normSInv(p);
      return Number.isNaN(r) ? err("#NUM!") : r;
    },
  },
  {
    name: "NORM.INV",
    minArgs: 3,
    maxArgs: 3,
    eager: (args) => {
      const p = toNumber(args[0]!);
      if (isError(p)) return p;
      const m = toNumber(args[1]!);
      if (isError(m)) return m;
      const sd = toNumber(args[2]!);
      if (isError(sd)) return sd;
      const z = normSInv(p);
      return Number.isNaN(z) ? err("#NUM!") : m + sd * z;
    },
  },
  {
    name: "GAMMALN",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const x = toNumber(args[0]!);
      if (isError(x)) return x;
      return x <= 0 ? err("#NUM!") : gammaln(x);
    },
  },
  {
    name: "MULTINOMIAL",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args: Value[]) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      let total = 0;
      let denomLn = 0;
      for (const n of ns) {
        if (n < 0) return err("#NUM!");
        total += Math.trunc(n);
        denomLn += gammaln(Math.trunc(n) + 1);
      }
      return Math.round(Math.exp(gammaln(total + 1) - denomLn));
    },
  },
];
