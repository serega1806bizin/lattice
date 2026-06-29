import { err, isError } from "../contracts";
import type { CellError, Value } from "../contracts";
import { toNumber } from "../formula/coerce";
import type { FunctionDef } from "./types";
import { flatten, mean } from "./util";

function pairs(a: Value, b: Value): { xs: number[]; ys: number[] } {
  const av = flatten(a);
  const bv = flatten(b);
  const xs: number[] = [];
  const ys: number[] = [];
  const n = Math.min(av.length, bv.length);
  for (let i = 0; i < n; i++) {
    const x = av[i];
    const y = bv[i];
    if (typeof x === "number" && typeof y === "number") {
      xs.push(x);
      ys.push(y);
    }
  }
  return { xs, ys };
}

function correl(a: Value, b: Value): number | CellError {
  const { xs, ys } = pairs(a, b);
  const n = xs.length;
  if (n === 0) return err("#DIV/0!");
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) ** 2;
    syy += (ys[i]! - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return err("#DIV/0!");
  return sxy / Math.sqrt(sxx * syy);
}

function linreg(ys: Value, xs: Value, want: "slope" | "intercept"): number | CellError {
  // pairs() is positional: p.xs holds the ys-values, p.ys holds the xs-values
  const p = pairs(ys, xs);
  const yv = p.xs;
  const xv = p.ys;
  const n = yv.length;
  if (n === 0) return err("#DIV/0!");
  const mx = mean(xv);
  const my = mean(yv);
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xv[i]! - mx) * (yv[i]! - my);
    sxx += (xv[i]! - mx) ** 2;
  }
  if (sxx === 0) return err("#DIV/0!");
  const slope = sxy / sxx;
  return want === "slope" ? slope : my - slope * mx;
}

function forecast(args: Value[]): number | CellError {
  const x = toNumber(args[0]!);
  if (isError(x)) return x;
  const slope = linreg(args[1]!, args[2]!, "slope");
  if (isError(slope)) return slope;
  const intercept = linreg(args[1]!, args[2]!, "intercept");
  if (isError(intercept)) return intercept;
  return intercept + slope * x;
}

export const REGRESSION_FUNCTIONS: FunctionDef[] = [
  { name: "CORREL", minArgs: 2, maxArgs: 2, eager: (args) => correl(args[0]!, args[1]!) },
  { name: "PEARSON", minArgs: 2, maxArgs: 2, eager: (args) => correl(args[0]!, args[1]!) },
  {
    name: "RSQ",
    minArgs: 2,
    maxArgs: 2,
    eager: (args) => {
      const r = correl(args[0]!, args[1]!);
      return isError(r) ? r : r * r;
    },
  },
  { name: "SLOPE", minArgs: 2, maxArgs: 2, eager: (args) => linreg(args[0]!, args[1]!, "slope") },
  {
    name: "INTERCEPT",
    minArgs: 2,
    maxArgs: 2,
    eager: (args) => linreg(args[0]!, args[1]!, "intercept"),
  },
  { name: "FORECAST.LINEAR", minArgs: 3, maxArgs: 3, eager: (args) => forecast(args) },
  { name: "FORECAST", minArgs: 3, maxArgs: 3, eager: (args) => forecast(args) },
];
