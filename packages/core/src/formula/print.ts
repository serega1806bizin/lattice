import { columnName } from "../column-name";
import type { Ast, RawCellRef } from "../contracts";

function refToA1(ref: RawCellRef): string {
  return `${ref.absCol ? "$" : ""}${columnName(ref.col)}${ref.absRow ? "$" : ""}${ref.row + 1}`;
}

function sheetPrefix(sheet: string | undefined): string {
  if (!sheet) return "";
  if (/^[A-Za-z_][A-Za-z0-9_.]*$/.test(sheet)) return `${sheet}!`;
  return `'${sheet.replace(/'/g, "''")}'!`;
}

const LEVEL: Record<string, number> = {
  "=": 1,
  "<>": 1,
  "<": 1,
  ">": 1,
  "<=": 1,
  ">=": 1,
  "&": 2,
  "+": 3,
  "-": 3,
  "*": 4,
  "/": 4,
  "^": 5,
};
const PREFIX_LEVEL = 6;
const PERCENT_LEVEL = 7;

export function printAst(ast: Ast): string {
  return print(ast, 0);
}

function print(n: Ast, parentLevel: number): string {
  switch (n.kind) {
    case "num":
      return String(n.value);
    case "str":
      return `"${n.value.replace(/"/g, '""')}"`;
    case "bool":
      return n.value ? "TRUE" : "FALSE";
    case "err":
      return n.code;
    case "empty":
      return "";
    case "cell":
      return sheetPrefix(n.ref.sheet) + refToA1(n.ref);
    case "range":
      return sheetPrefix(n.sheet) + `${refToA1(n.from)}:${refToA1(n.to)}`;
    case "name":
      return n.name;
    case "call":
      return `${n.name}(${n.args.map((a) => print(a, 0)).join(",")})`;
    case "unary": {
      if (n.op === "%") {
        const inner = `${print(n.arg, PERCENT_LEVEL)}%`;
        return PERCENT_LEVEL < parentLevel ? `(${inner})` : inner;
      }
      const inner = n.op + print(n.arg, PREFIX_LEVEL);
      return PREFIX_LEVEL < parentLevel ? `(${inner})` : inner;
    }
    case "binary": {
      const level = LEVEL[n.op]!;
      const inner = print(n.left, level) + n.op + print(n.right, level + 1);
      return level < parentLevel ? `(${inner})` : inner;
    }
  }
}
