import { BLANK, err, isError } from "../contracts";
import type { Ast, BinOp, Scalar, UnaryOp, Value } from "../contracts";
import { getFunction } from "../functions/registry";
import { finite, pow } from "./arith";
import { compare, toNumber, toText } from "./coerce";
import type { ArgThunk, EvalContext } from "./context";
import { FormulaError } from "./errors";
import { parseFormula } from "./parser";

export function evaluate(ast: Ast, ctx: EvalContext): Value {
  switch (ast.kind) {
    case "num":
      return ast.value;
    case "str":
      return ast.value;
    case "bool":
      return ast.value;
    case "err":
      return err(ast.code);
    case "empty":
      return BLANK;
    case "cell":
      return ast.ref.sheet !== undefined
        ? (ctx.getSheetCell?.(ast.ref.sheet, ast.ref.col, ast.ref.row) ?? err("#REF!"))
        : ctx.getCell(ast.ref.col, ast.ref.row);
    case "range": {
      const c0 = Math.min(ast.from.col, ast.to.col);
      const c1 = Math.max(ast.from.col, ast.to.col);
      const r0 = Math.min(ast.from.row, ast.to.row);
      const r1 = Math.max(ast.from.row, ast.to.row);
      return ast.sheet !== undefined
        ? (ctx.getSheetRange?.(ast.sheet, c0, r0, c1, r1) ?? [[err("#REF!")]])
        : ctx.getRange(c0, r0, c1, r1);
    }
    case "name":
      return ctx.resolveName?.(ast.name) ?? err("#NAME?");
    case "unary":
      return evalUnary(ast.op, evaluate(ast.arg, ctx));
    case "binary":
      return evalBinary(ast.op, ast.left, ast.right, ctx);
    case "call":
      return evalCall(ast.name, ast.args, ctx);
  }
}

function evalUnary(op: UnaryOp, v: Value): Value {
  if (isError(v)) return v;
  const n = toNumber(v);
  if (isError(n)) return n;
  switch (op) {
    case "-":
      return -n;
    case "+":
      return n;
    case "%":
      return n / 100;
  }
}

function evalBinary(op: BinOp, leftAst: Ast, rightAst: Ast, ctx: EvalContext): Value {
  const a = evaluate(leftAst, ctx);
  if (isError(a)) return a;
  const b = evaluate(rightAst, ctx);
  if (isError(b)) return b;

  if (op === "&") {
    const x = toText(a);
    if (isError(x)) return x;
    const y = toText(b);
    if (isError(y)) return y;
    return x + y;
  }

  if (op === "=" || op === "<>" || op === "<" || op === ">" || op === "<=" || op === ">=") {
    if (Array.isArray(a) || Array.isArray(b)) return err("#VALUE!");
    return compareOp(op, a, b);
  }

  const x = toNumber(a);
  if (isError(x)) return x;
  const y = toNumber(b);
  if (isError(y)) return y;
  switch (op) {
    case "+":
      return finite(x + y);
    case "-":
      return finite(x - y);
    case "*":
      return finite(x * y);
    case "/":
      return y === 0 ? err("#DIV/0!") : finite(x / y);
    case "^":
      return pow(x, y);
  }
}

function compareOp(op: BinOp, a: Scalar, b: Scalar): Value {
  const c = compare(a, b);
  if (isError(c)) return c;
  switch (op) {
    case "=":
      return c === 0;
    case "<>":
      return c !== 0;
    case "<":
      return c < 0;
    case ">":
      return c > 0;
    case "<=":
      return c <= 0;
    case ">=":
      return c >= 0;
    default:
      return err("#VALUE!");
  }
}

export function evaluateFormula(formula: string, ctx: EvalContext): Value {
  let ast: Ast;
  try {
    ast = parseFormula(formula);
  } catch (e) {
    if (e instanceof FormulaError) return err("#ERROR!");
    throw e;
  }
  return evaluate(ast, ctx);
}

function evalCall(name: string, argAsts: Ast[], ctx: EvalContext): Value {
  const def = getFunction(name);
  if (!def) return err("#NAME?");
  if (argAsts.length < def.minArgs || argAsts.length > def.maxArgs) return err("#VALUE!");

  if (def.raw) {
    return def.raw(argAsts, ctx, (a: Ast) => evaluate(a, ctx));
  }

  if (def.lazy) {
    const thunks: ArgThunk[] = argAsts.map((a) => () => evaluate(a, ctx));
    return def.lazy(thunks, ctx);
  }

  const values = argAsts.map((a) => evaluate(a, ctx));
  if (!def.passErrors) {
    for (const v of values) if (isError(v)) return v;
  }
  return def.eager!(values, ctx);
}
