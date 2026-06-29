import { err, isError } from "../contracts";
import type { CellError } from "../contracts";
import { toNumber } from "../formula/coerce";
import type { FunctionDef } from "./types";
import { collectNumbers, mean } from "./util";

function median(ns: number[]): number | CellError {
  if (!ns.length) return err("#NUM!");
  const s = [...ns].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

function aggregate(code: number, ns: number[], k?: number): number | CellError {
  const sorted = (): number[] => [...ns].sort((a, b) => a - b);
  const variance = (sample: boolean): number => {
    const m = mean(ns);
    let s = 0;
    for (const n of ns) s += (n - m) ** 2;
    return s / (ns.length - (sample ? 1 : 0));
  };
  switch (code) {
    case 1:
      return ns.length ? mean(ns) : err("#DIV/0!");
    case 2:
      return ns.length;
    case 3:
      return ns.length;
    case 4:
      return Math.max(...ns);
    case 5:
      return Math.min(...ns);
    case 6:
      return ns.reduce((a, b) => a * b, 1);
    case 7:
      return Math.sqrt(variance(true));
    case 8:
      return Math.sqrt(variance(false));
    case 9:
      return ns.reduce((a, b) => a + b, 0);
    case 10:
      return variance(true);
    case 11:
      return variance(false);
    case 12:
      return median(ns);
    case 14:
      return k && k >= 1 && k <= ns.length ? sorted()[ns.length - k]! : err("#NUM!");
    case 15:
      return k && k >= 1 && k <= ns.length ? sorted()[k - 1]! : err("#NUM!");
    default:
      return err("#VALUE!");
  }
}

export const STAT_AGG_FUNCTIONS: FunctionDef[] = [
  {
    name: "SUBTOTAL",
    minArgs: 2,
    maxArgs: Infinity,
    eager: (args) => {
      const code = toNumber(args[0]!);
      if (isError(code)) return code;
      const ns = collectNumbers(args.slice(1));
      if (isError(ns)) return ns;
      // codes 1-11 and 101-111 behave identically here
      return aggregate(((code % 100) + 100) % 100, ns);
    },
  },
  {
    name: "AGGREGATE",
    minArgs: 3,
    maxArgs: Infinity,
    eager: (args) => {
      const code = toNumber(args[0]!);
      if (isError(code)) return code;
      const fn = Math.trunc(code);
      if (fn >= 14 && fn <= 15) {
        const k = toNumber(args[args.length - 1]!);
        if (isError(k)) return k;
        const ns = collectNumbers(args.slice(2, args.length - 1));
        if (isError(ns)) return ns;
        return aggregate(fn, ns, Math.trunc(k));
      }
      const ns = collectNumbers(args.slice(2));
      if (isError(ns)) return ns;
      return aggregate(fn, ns);
    },
  },
  {
    name: "DEVSQ",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      const m = mean(ns);
      return ns.reduce((s, n) => s + (n - m) ** 2, 0);
    },
  },
  {
    name: "AVEDEV",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      if (!ns.length) return err("#NUM!");
      const m = mean(ns);
      return ns.reduce((s, n) => s + Math.abs(n - m), 0) / ns.length;
    },
  },
  {
    name: "SKEW",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      const ns = collectNumbers(args);
      if (isError(ns)) return ns;
      const n = ns.length;
      if (n < 3) return err("#DIV/0!");
      const m = mean(ns);
      const sd = Math.sqrt(ns.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1));
      if (sd === 0) return err("#DIV/0!");
      const sum = ns.reduce((s, x) => s + ((x - m) / sd) ** 3, 0);
      return (n / ((n - 1) * (n - 2))) * sum;
    },
  },
];
