import { err, isError } from "../contracts";
import type { Ast, CellError, Value } from "../contracts";
import { toNumber } from "../formula/coerce";
import { formatA1Cell, parseA1 } from "../refs/a1";
import type { FunctionDef } from "./types";

interface RefRect {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

function astToRect(a: Ast): RefRect | null {
  if (a.kind === "cell") return { r0: a.ref.row, c0: a.ref.col, r1: a.ref.row, c1: a.ref.col };
  if (a.kind === "range") {
    return {
      r0: Math.min(a.from.row, a.to.row),
      c0: Math.min(a.from.col, a.to.col),
      r1: Math.max(a.from.row, a.to.row),
      c1: Math.max(a.from.col, a.to.col),
    };
  }
  return null;
}

function intArg(ev: (a: Ast) => Value, a: Ast): number | CellError {
  const n = toNumber(ev(a));
  return isError(n) ? n : Math.trunc(n);
}

export const REFERENCE_FUNCTIONS: FunctionDef[] = [
  {
    name: "ROW",
    minArgs: 0,
    maxArgs: 1,
    raw: (args, ctx) => {
      if (args.length === 0) return ctx.cell ? ctx.cell.row + 1 : err("#VALUE!");
      const rect = astToRect(args[0]!);
      return rect ? rect.r0 + 1 : err("#VALUE!");
    },
  },
  {
    name: "COLUMN",
    minArgs: 0,
    maxArgs: 1,
    raw: (args, ctx) => {
      if (args.length === 0) return ctx.cell ? ctx.cell.col + 1 : err("#VALUE!");
      const rect = astToRect(args[0]!);
      return rect ? rect.c0 + 1 : err("#VALUE!");
    },
  },
  {
    name: "OFFSET",
    minArgs: 3,
    maxArgs: 5,
    volatile: true,
    raw: (args, ctx, ev) => {
      const base = astToRect(args[0]!);
      if (!base) return err("#REF!");
      const rows = intArg(ev, args[1]!);
      if (isError(rows)) return rows;
      const cols = intArg(ev, args[2]!);
      if (isError(cols)) return cols;
      let height = base.r1 - base.r0 + 1;
      let width = base.c1 - base.c0 + 1;
      if (args.length > 3) {
        const h = intArg(ev, args[3]!);
        if (isError(h)) return h;
        height = h;
      }
      if (args.length > 4) {
        const w = intArg(ev, args[4]!);
        if (isError(w)) return w;
        width = w;
      }
      if (height < 1 || width < 1) return err("#REF!");
      const r0 = base.r0 + rows;
      const c0 = base.c0 + cols;
      if (r0 < 0 || c0 < 0) return err("#REF!");
      if (height === 1 && width === 1) return ctx.getCell(c0, r0);
      return ctx.getRange(c0, r0, c0 + width - 1, r0 + height - 1);
    },
  },
  {
    name: "INDIRECT",
    minArgs: 1,
    maxArgs: 2,
    volatile: true,
    raw: (args, ctx, ev) => {
      const t = ev(args[0]!);
      if (isError(t)) return t;
      if (typeof t !== "string") return err("#REF!");
      const text = t.trim();
      const colon = text.indexOf(":");
      if (colon >= 0) {
        const a = parseA1(text.slice(0, colon));
        const b = parseA1(text.slice(colon + 1));
        if (!a || !b) return err("#REF!");
        return ctx.getRange(
          Math.min(a.col, b.col),
          Math.min(a.row, b.row),
          Math.max(a.col, b.col),
          Math.max(a.row, b.row),
        );
      }
      const cell = parseA1(text);
      return cell ? ctx.getCell(cell.col, cell.row) : err("#REF!");
    },
  },
  {
    name: "ADDRESS",
    minArgs: 2,
    maxArgs: 5,
    eager: (args) => {
      const row = toNumber(args[0]!);
      if (isError(row)) return row;
      const col = toNumber(args[1]!);
      if (isError(col)) return col;
      const r = Math.trunc(row);
      const c = Math.trunc(col);
      if (r < 1 || c < 1) return err("#VALUE!");
      let absnum = 1;
      if (args.length > 2) {
        const a = toNumber(args[2]!);
        if (isError(a)) return a;
        absnum = Math.trunc(a);
      }
      if (absnum < 1 || absnum > 4) return err("#VALUE!");
      const absRow = absnum === 1 || absnum === 2;
      const absCol = absnum === 1 || absnum === 3;
      const addr = formatA1Cell(r - 1, c - 1, absRow, absCol);
      const sheet = args.length > 4 && typeof args[4] === "string" ? args[4] : "";
      return sheet ? `${sheet}!${addr}` : addr;
    },
  },
];
