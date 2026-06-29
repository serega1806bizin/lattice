import { err, isBlank, isError } from "../contracts";
import type { ErrorCode, Value } from "../contracts";
import { toNumber } from "../formula/coerce";
import type { EagerFn, FunctionDef } from "./types";

function single(fn: (v: Value) => Value): EagerFn {
  return (args) => fn(args[0]!);
}

const ERROR_TYPE_CODES: ErrorCode[] = [
  "#NULL!",
  "#DIV/0!",
  "#VALUE!",
  "#REF!",
  "#NAME?",
  "#NUM!",
  "#N/A",
];

export const INFO_FUNCTIONS: FunctionDef[] = [
  { name: "ISBLANK", minArgs: 1, maxArgs: 1, passErrors: true, eager: single((v) => isBlank(v)) },
  {
    name: "ISNUMBER",
    minArgs: 1,
    maxArgs: 1,
    passErrors: true,
    eager: single((v) => typeof v === "number"),
  },
  {
    name: "ISTEXT",
    minArgs: 1,
    maxArgs: 1,
    passErrors: true,
    eager: single((v) => typeof v === "string"),
  },
  {
    name: "ISLOGICAL",
    minArgs: 1,
    maxArgs: 1,
    passErrors: true,
    eager: single((v) => typeof v === "boolean"),
  },
  { name: "ISERROR", minArgs: 1, maxArgs: 1, passErrors: true, eager: single((v) => isError(v)) },
  {
    name: "ISERR",
    minArgs: 1,
    maxArgs: 1,
    passErrors: true,
    eager: single((v) => isError(v) && v.code !== "#N/A"),
  },
  {
    name: "ISNA",
    minArgs: 1,
    maxArgs: 1,
    passErrors: true,
    eager: single((v) => isError(v) && v.code === "#N/A"),
  },
  { name: "NA", minArgs: 0, maxArgs: 0, eager: () => err("#N/A") },
  {
    name: "ISNONTEXT",
    minArgs: 1,
    maxArgs: 1,
    passErrors: true,
    eager: single((v) => typeof v !== "string"),
  },
  {
    name: "ISREF",
    minArgs: 1,
    maxArgs: 1,
    passErrors: true,
    eager: () => false,
  },
  {
    name: "ISEVEN",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const n = toNumber(args[0]!);
      return isError(n) ? n : Math.trunc(n) % 2 === 0;
    },
  },
  {
    name: "ISODD",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const n = toNumber(args[0]!);
      return isError(n) ? n : Math.abs(Math.trunc(n) % 2) === 1;
    },
  },
  {
    name: "TYPE",
    minArgs: 1,
    maxArgs: 1,
    passErrors: true,
    eager: single((v) => {
      if (typeof v === "number") return 1;
      if (typeof v === "string") return 2;
      if (typeof v === "boolean") return 4;
      if (isError(v)) return 16;
      if (Array.isArray(v)) return 64;
      return 1;
    }),
  },
  {
    name: "ERROR.TYPE",
    minArgs: 1,
    maxArgs: 1,
    passErrors: true,
    eager: single((v) => {
      if (!isError(v)) return err("#N/A");
      const i = ERROR_TYPE_CODES.indexOf(v.code);
      return i < 0 ? err("#N/A") : i + 1;
    }),
  },
  {
    name: "N",
    minArgs: 1,
    maxArgs: 1,
    passErrors: true,
    eager: single((v) => {
      if (typeof v === "number") return v;
      if (typeof v === "boolean") return v ? 1 : 0;
      if (isError(v)) return v;
      return 0;
    }),
  },
];
