import type { Ast, RawCellRef } from "../contracts";
import { parseFormula } from "./parser";
import { printAst } from "./print";

export interface StructuralOp {
  axis: "row" | "col";
  kind: "insert" | "delete";
  index: number;
  count: number;
}

function transformInterval(
  lo: number,
  hi: number,
  op: StructuralOp,
): { lo: number; hi: number } | null {
  if (op.kind === "insert") {
    return { lo: lo >= op.index ? lo + op.count : lo, hi: hi >= op.index ? hi + op.count : hi };
  }
  const end = op.index + op.count;
  if (op.index <= lo && hi < end) return null;
  const nlo = lo < op.index ? lo : lo >= end ? lo - op.count : op.index;
  const nhi = hi < op.index ? hi : hi >= end ? hi - op.count : op.index - 1;
  return nlo > nhi ? null : { lo: nlo, hi: nhi };
}

export function moveCellId(
  row: number,
  col: number,
  op: StructuralOp,
): { row: number; col: number } | null {
  if (op.axis === "row") {
    const t = transformInterval(row, row, op);
    return t ? { row: t.lo, col } : null;
  }
  const t = transformInterval(col, col, op);
  return t ? { row, col: t.lo } : null;
}

const coordOf = (ref: RawCellRef, axis: "row" | "col"): number =>
  axis === "row" ? ref.row : ref.col;
const withCoord = <T extends RawCellRef>(ref: T, axis: "row" | "col", v: number): T =>
  axis === "row" ? { ...ref, row: v } : { ...ref, col: v };

export function transformAst(ast: Ast, op: StructuralOp): Ast {
  switch (ast.kind) {
    case "cell": {
      if (ast.ref.sheet !== undefined) return ast;
      const c = coordOf(ast.ref, op.axis);
      const t = transformInterval(c, c, op);
      return t
        ? { kind: "cell", ref: withCoord(ast.ref, op.axis, t.lo), span: ast.span }
        : { kind: "err", code: "#REF!", span: ast.span };
    }
    case "range": {
      if (ast.sheet !== undefined) return ast;
      const lo = Math.min(coordOf(ast.from, op.axis), coordOf(ast.to, op.axis));
      const hi = Math.max(coordOf(ast.from, op.axis), coordOf(ast.to, op.axis));
      const t = transformInterval(lo, hi, op);
      if (!t) return { kind: "err", code: "#REF!", span: ast.span };
      const from = withCoord(ast.from, op.axis, t.lo);
      const to = withCoord(ast.to, op.axis, t.hi);
      return ast.sheet !== undefined
        ? { kind: "range", from, to, sheet: ast.sheet, span: ast.span }
        : { kind: "range", from, to, span: ast.span };
    }
    case "unary":
      return { kind: "unary", op: ast.op, arg: transformAst(ast.arg, op), span: ast.span };
    case "binary":
      return {
        kind: "binary",
        op: ast.op,
        left: transformAst(ast.left, op),
        right: transformAst(ast.right, op),
        span: ast.span,
      };
    case "call":
      return {
        kind: "call",
        name: ast.name,
        args: ast.args.map((a) => transformAst(a, op)),
        span: ast.span,
      };
    default:
      return ast;
  }
}

export function transformFormula(raw: string, op: StructuralOp): string {
  return `=${printAst(transformAst(parseFormula(raw), op))}`;
}
