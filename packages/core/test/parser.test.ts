import { describe, expect, it } from "vitest";
import { columnName } from "../src/column-name";
import type { Ast, RawCellRef } from "../src/contracts";
import { parseFormula } from "../src/formula/parser";

function ref(r: RawCellRef): string {
  return `${r.absCol ? "$" : ""}${columnName(r.col)}${r.absRow ? "$" : ""}${r.row + 1}`;
}

function sexpr(a: Ast): string {
  switch (a.kind) {
    case "num":
      return String(a.value);
    case "str":
      return JSON.stringify(a.value);
    case "bool":
      return a.value ? "TRUE" : "FALSE";
    case "err":
      return a.code;
    case "empty":
      return "_";
    case "cell":
      return ref(a.ref);
    case "range":
      return `(: ${ref(a.from)} ${ref(a.to)})`;
    case "name":
      return a.name;
    case "unary":
      return `(${a.op} ${sexpr(a.arg)})`;
    case "binary":
      return `(${a.op} ${sexpr(a.left)} ${sexpr(a.right)})`;
    case "call":
      return `(${a.name} ${a.args.map(sexpr).join(" ")})`;
  }
}

const parse = (s: string): string => sexpr(parseFormula(s));

describe("parser precedence & associativity (Excel)", () => {
  it("^ is left-associative (2^3^2 = (2^3)^2)", () => {
    expect(parse("=2^3^2")).toBe("(^ (^ 2 3) 2)");
  });
  it("unary minus binds tighter than ^ (-2^2 = (-2)^2)", () => {
    expect(parse("=-2^2")).toBe("(^ (- 2) 2)");
  });
  it("% binds tighter than ^ (2^3% = 2^(3%))", () => {
    expect(parse("=2^3%")).toBe("(^ 2 (% 3))");
  });
  it("unary minus as the exponent (2^-2)", () => {
    expect(parse("=2^-2")).toBe("(^ 2 (- 2))");
  });
  it("arithmetic over concatenation over comparison", () => {
    expect(parse("=1+2&3")).toBe("(& (+ 1 2) 3)");
    expect(parse("=1<2<3")).toBe("(< (< 1 2) 3)");
    expect(parse("=A1+B2*2")).toBe("(+ A1 (* B2 2))");
  });
  it("postfix percent on a negated value", () => {
    expect(parse("=-3%")).toBe("(% (- 3))");
  });
});

describe("parser references, calls, ranges", () => {
  it("parses ranges and $-anchors", () => {
    expect(parse("=SUM($A$1:B2)")).toBe("(SUM (: $A$1 B2))");
  });
  it("parses calls with empty arguments", () => {
    expect(parse("=SUM(1,,2)")).toBe("(SUM 1 _ 2)");
    expect(parse("=COUNT()")).toBe("(COUNT )");
  });
  it("classifies non-ref idents as names", () => {
    expect(parse("=Revenue+1")).toBe("(+ Revenue 1)");
  });
});

describe("parser errors", () => {
  it("reports a trailing operator", () => {
    expect(() => parseFormula("=1+")).toThrowError();
  });
  it("reports unbalanced parens", () => {
    expect(() => parseFormula("=(1")).toThrowError();
  });
  it("reports a bad range", () => {
    expect(() => parseFormula("=A1:5")).toThrowError(/range/);
  });
});
