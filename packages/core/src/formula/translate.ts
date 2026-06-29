import { MAX_COL, MAX_ROW } from "../contracts";
import type { Ast, RawCellRef } from "../contracts";
import { parseFormula } from "./parser";
import { printAst } from "./print";

function shiftRef<T extends RawCellRef>(ref: T, dRow: number, dCol: number): T | null {
  const row = ref.absRow ? ref.row : ref.row + dRow;
  const col = ref.absCol ? ref.col : ref.col + dCol;
  if (row < 0 || row > MAX_ROW || col < 0 || col > MAX_COL) return null;
  return { ...ref, row, col };
}

export function translateAst(ast: Ast, dRow: number, dCol: number): Ast {
  switch (ast.kind) {
    case "cell": {
      const ref = shiftRef(ast.ref, dRow, dCol);
      return ref
        ? { kind: "cell", ref, span: ast.span }
        : { kind: "err", code: "#REF!", span: ast.span };
    }
    case "range": {
      const from = shiftRef(ast.from, dRow, dCol);
      const to = shiftRef(ast.to, dRow, dCol);
      if (!from || !to) return { kind: "err", code: "#REF!", span: ast.span };
      return ast.sheet !== undefined
        ? { kind: "range", from, to, sheet: ast.sheet, span: ast.span }
        : { kind: "range", from, to, span: ast.span };
    }
    case "unary":
      return { kind: "unary", op: ast.op, arg: translateAst(ast.arg, dRow, dCol), span: ast.span };
    case "binary":
      return {
        kind: "binary",
        op: ast.op,
        left: translateAst(ast.left, dRow, dCol),
        right: translateAst(ast.right, dRow, dCol),
        span: ast.span,
      };
    case "call":
      return {
        kind: "call",
        name: ast.name,
        args: ast.args.map((a) => translateAst(a, dRow, dCol)),
        span: ast.span,
      };
    default:
      return ast;
  }
}

export function translateFormula(raw: string, dRow: number, dCol: number): string {
  return `=${printAst(translateAst(parseFormula(raw), dRow, dCol))}`;
}
