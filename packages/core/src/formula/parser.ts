import { MAX_COL, MAX_ROW } from "../contracts";
import type { Ast, BinOp } from "../contracts";
import { columnIndex } from "../column-name";
import { parseA1 } from "../refs/a1";
import { FormulaError } from "./errors";
import { tokenize } from "./lexer";
import type { Token } from "./tokens";

const PREFIX_BP = 13;
const PERCENT_BP = 11;
const MAX_DEPTH = 256;

function infixBp(kind: Token["kind"]): [number, number] | null {
  switch (kind) {
    case "=":
    case "<>":
    case "<":
    case ">":
    case "<=":
    case ">=":
      return [1, 2];
    case "&":
      return [3, 4];
    case "+":
    case "-":
      return [5, 6];
    case "*":
    case "/":
      return [7, 8];
    case "^":
      return [9, 10];
    case ":":
      return [15, 16];
    default:
      return null;
  }
}

export function parseFormula(input: string): Ast {
  const body = input.startsWith("=") ? input.slice(1) : input;
  const parser = new Parser(tokenize(body));
  const ast = parser.parseExpr(0);
  parser.expectEof();
  return ast;
}

class Parser {
  private pos = 0;
  private depth = 0;

  constructor(private readonly tokens: Token[]) {}

  parseExpr(minBp: number): Ast {
    if (++this.depth > MAX_DEPTH) {
      throw new FormulaError("formula too deeply nested", this.peek().span.start);
    }
    try {
      let left = this.nud();
      for (;;) {
        const t = this.peek();
        if (t.kind === "%") {
          if (PERCENT_BP < minBp) break;
          this.next();
          left = {
            kind: "unary",
            op: "%",
            arg: left,
            span: { start: left.span.start, end: t.span.end },
          };
          continue;
        }
        const bp = infixBp(t.kind);
        if (!bp || bp[0] < minBp) break;
        this.next();
        const right = this.parseExpr(bp[1]);
        left = this.makeInfix(t, left, right);
      }
      return left;
    } finally {
      this.depth--;
    }
  }

  expectEof(): void {
    const t = this.peek();
    if (t.kind !== "eof") throw new FormulaError("unexpected token", t.span.start);
  }

  private peek(): Token {
    return this.tokens[this.pos]!;
  }

  private next(): Token {
    return this.tokens[this.pos++]!;
  }

  private expect(kind: Token["kind"]): Token {
    const t = this.next();
    if (t.kind !== kind) throw new FormulaError(`expected '${kind}'`, t.span.start);
    return t;
  }

  private nud(): Ast {
    const t = this.next();
    switch (t.kind) {
      case "num":
        return { kind: "num", value: t.value, span: t.span };
      case "str":
        return { kind: "str", value: t.value, span: t.span };
      case "bool":
        return { kind: "bool", value: t.value, span: t.span };
      case "err":
        return { kind: "err", code: t.code, span: t.span };
      case "(": {
        const inner = this.parseExpr(0);
        this.expect(")");
        return inner;
      }
      case "+":
      case "-": {
        const arg = this.parseExpr(PREFIX_BP);
        return { kind: "unary", op: t.kind, arg, span: { start: t.span.start, end: arg.span.end } };
      }
      case "ident":
        return this.identNode(t);
      default:
        throw new FormulaError("unexpected token", t.span.start);
    }
  }

  private identNode(t: Extract<Token, { kind: "ident" }>): Ast {
    if (this.peek().kind === "!") {
      this.next();
      const refTok = this.next();
      if (refTok.kind !== "ident") {
        throw new FormulaError("expected a reference after '!'", refTok.span.start);
      }
      const ref = parseA1(refTok.name);
      if (!ref) throw new FormulaError("invalid cross-sheet reference", refTok.span.start);
      return {
        kind: "cell",
        ref: { ...ref, sheet: t.name },
        span: { start: t.span.start, end: refTok.span.end },
      };
    }
    if (this.peek().kind === "(") {
      this.next();
      const args: Ast[] = [];
      if (this.peek().kind !== ")") {
        for (;;) {
          const pk = this.peek();
          if (pk.kind === "," || pk.kind === ")") {
            args.push({ kind: "empty", span: { start: pk.span.start, end: pk.span.start } });
          } else {
            args.push(this.parseExpr(0));
          }
          if (this.peek().kind === ",") {
            this.next();
            continue;
          }
          break;
        }
      }
      const close = this.expect(")");
      return {
        kind: "call",
        name: t.name,
        args,
        span: { start: t.span.start, end: close.span.end },
      };
    }
    const ref = parseA1(t.name);
    if (ref) return { kind: "cell", ref, span: t.span };
    return { kind: "name", name: t.name, span: t.span };
  }

  private makeInfix(op: Token, left: Ast, right: Ast): Ast {
    const span = { start: left.span.start, end: right.span.end };
    if (op.kind === ":") {
      if (left.kind === "name" && right.kind === "name") {
        const lc = columnIndex(left.name);
        const rc = columnIndex(right.name);
        if (lc !== null && rc !== null) {
          return {
            kind: "range",
            from: { col: Math.min(lc, rc), row: 0, absCol: false, absRow: false },
            to: { col: Math.max(lc, rc), row: MAX_ROW, absCol: false, absRow: false },
            span,
          };
        }
      }

      if (left.kind === "num" && right.kind === "num") {
        const lr = Math.trunc(left.value) - 1;
        const rr = Math.trunc(right.value) - 1;
        if (lr >= 0 && rr >= 0) {
          return {
            kind: "range",
            from: { col: 0, row: Math.min(lr, rr), absCol: false, absRow: false },
            to: { col: MAX_COL, row: Math.max(lr, rr), absCol: false, absRow: false },
            span,
          };
        }
      }
      if (left.kind !== "cell" || right.kind !== "cell") {
        throw new FormulaError("range operator needs cell references", op.span.start);
      }
      const sheet = left.ref.sheet ?? right.ref.sheet;
      return sheet
        ? { kind: "range", from: left.ref, to: right.ref, sheet, span }
        : { kind: "range", from: left.ref, to: right.ref, span };
    }
    return { kind: "binary", op: op.kind as BinOp, left, right, span };
  }
}
