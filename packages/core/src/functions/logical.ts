import { err, isBlank, isError } from "../contracts";
import type { Value } from "../contracts";
import { compare, toBool } from "../formula/coerce";
import type { FunctionDef } from "./types";
import { scalars } from "./util";

function andOr(args: Value[], mode: "and" | "or"): Value {
  let any = false;
  let acc = mode === "and";
  for (const arg of args) {
    for (const v of scalars(arg)) {
      if (isError(v)) return v;
      if (isBlank(v)) continue;
      const b = toBool(v);
      if (isError(b)) return b;
      any = true;
      acc = mode === "and" ? acc && b : acc || b;
    }
  }
  return any ? acc : err("#VALUE!");
}

export const LOGICAL_FUNCTIONS: FunctionDef[] = [
  {
    name: "IF",
    minArgs: 2,
    maxArgs: 3,
    lazy: (args) => {
      const cond = toBool(args[0]!());
      if (isError(cond)) return cond;
      if (cond) return args[1]!();
      return args[2] ? args[2]() : false;
    },
  },
  {
    name: "IFERROR",
    minArgs: 2,
    maxArgs: 2,
    lazy: (args) => {
      const v = args[0]!();
      return isError(v) ? args[1]!() : v;
    },
  },
  {
    name: "IFNA",
    minArgs: 2,
    maxArgs: 2,
    lazy: (args) => {
      const v = args[0]!();
      return isError(v) && v.code === "#N/A" ? args[1]!() : v;
    },
  },
  { name: "AND", minArgs: 1, maxArgs: Infinity, eager: (args) => andOr(args, "and") },
  { name: "OR", minArgs: 1, maxArgs: Infinity, eager: (args) => andOr(args, "or") },
  {
    name: "NOT",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const b = toBool(args[0]!);
      return isError(b) ? b : !b;
    },
  },
  {
    name: "XOR",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      let trues = 0;
      let any = false;
      for (const arg of args) {
        for (const v of scalars(arg)) {
          if (isError(v)) return v;
          if (isBlank(v)) continue;
          const b = toBool(v);
          if (isError(b)) return b;
          any = true;
          if (b) trues += 1;
        }
      }
      return any ? trues % 2 === 1 : err("#VALUE!");
    },
  },
  { name: "TRUE", minArgs: 0, maxArgs: 0, eager: () => true },
  { name: "FALSE", minArgs: 0, maxArgs: 0, eager: () => false },
  {
    name: "IFS",
    minArgs: 2,
    maxArgs: Infinity,
    lazy: (args) => {
      if (args.length % 2 !== 0) return err("#N/A");
      for (let i = 0; i < args.length; i += 2) {
        const cond = toBool(args[i]!());
        if (isError(cond)) return cond;
        if (cond) return args[i + 1]!();
      }
      return err("#N/A");
    },
  },
  {
    name: "SWITCH",
    minArgs: 3,
    maxArgs: Infinity,
    lazy: (args) => {
      const subject = args[0]!();
      if (isError(subject)) return subject;
      let i = 1;
      for (; i + 1 < args.length; i += 2) {
        const candidate = args[i]!();
        if (isError(candidate)) return candidate;
        if (Array.isArray(subject) || Array.isArray(candidate)) continue;
        const c = compare(subject, candidate);
        if (!isError(c) && c === 0) return args[i + 1]!();
      }

      return i < args.length ? args[i]!() : err("#N/A");
    },
  },
];
