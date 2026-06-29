import { describe, expect, it } from "vitest";
import { parseFormula } from "../src/formula/parser";
import { printAst } from "../src/formula/print";
import { translateFormula } from "../src/formula/translate";

const roundtrip = (s: string): string => `=${printAst(parseFormula(s))}`;

describe("AST printer (minimal parens, semantics preserved)", () => {
  it("keeps and omits parentheses correctly", () => {
    expect(roundtrip("=1+2*3")).toBe("=1+2*3");
    expect(roundtrip("=(1+2)*3")).toBe("=(1+2)*3");
    expect(roundtrip("=2^3^2")).toBe("=2^3^2");
    expect(roundtrip("=-2^2")).toBe("=-2^2");
    expect(roundtrip("=A1-(B1-C1)")).toBe("=A1-(B1-C1)");
    expect(roundtrip('=SUM(A1:B2,"x")')).toBe('=SUM(A1:B2,"x")');
  });
});

describe("reference translation (copy/paste/fill)", () => {
  it("shifts relative refs and keeps $-anchored parts", () => {
    expect(translateFormula("=A1+B$2", 1, 1)).toBe("=B2+C$2");
    expect(translateFormula("=$A$1*2", 5, 5)).toBe("=$A$1*2");
    expect(translateFormula("=SUM(A1:A3)", 0, 2)).toBe("=SUM(C1:C3)");
    expect(translateFormula("=$A1+A$1", 2, 0)).toBe("=$A3+A$1");
  });

  it("produces #REF! when a reference is pushed off the grid", () => {
    expect(translateFormula("=A1", -1, 0)).toBe("=#REF!");
    expect(translateFormula("=A1+B1", 0, -1)).toBe("=#REF!+A1");
  });
});
