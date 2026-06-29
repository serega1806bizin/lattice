import { describe, expect, it } from "vitest";
import { tokenize } from "../src/formula/lexer";
import { parseA1 } from "../src/refs/a1";

describe("lexer", () => {
  it("tokenizes numbers, strings, booleans and operators", () => {
    const t = tokenize('1.5e2 + "a""b" * TRUE');
    expect(t.map((x) => x.kind)).toEqual(["num", "+", "str", "*", "bool", "eof"]);
    expect(t[0]).toMatchObject({ kind: "num", value: 150 });
    expect(t[2]).toMatchObject({ kind: "str", value: 'a"b' });
    expect(t[4]).toMatchObject({ kind: "bool", value: true });
  });

  it("emits idents for refs/names and recognizes error literals", () => {
    const t = tokenize("SUM($A$1:B2)+#DIV/0!");
    expect(t.map((x) => x.kind)).toEqual([
      "ident",
      "(",
      "ident",
      ":",
      "ident",
      ")",
      "+",
      "err",
      "eof",
    ]);
    expect(t[7]).toMatchObject({ kind: "err", code: "#DIV/0!" });
  });

  it("handles the two-char comparison operators", () => {
    expect(tokenize("1<=2<>3>=4").map((x) => x.kind)).toEqual([
      "num",
      "<=",
      "num",
      "<>",
      "num",
      ">=",
      "num",
      "eof",
    ]);
  });

  it("throws on an unterminated string", () => {
    expect(() => tokenize('"abc')).toThrowError(/unterminated/);
  });
});

describe("parseA1", () => {
  it("parses refs with $ anchors (0-based)", () => {
    expect(parseA1("A1")).toEqual({ col: 0, row: 0, absCol: false, absRow: false });
    expect(parseA1("$A$1")).toEqual({ col: 0, row: 0, absCol: true, absRow: true });
    expect(parseA1("B$10")).toEqual({ col: 1, row: 9, absCol: false, absRow: true });
    expect(parseA1("XFD1048576")).toEqual({
      col: 16383,
      row: 1048575,
      absCol: false,
      absRow: false,
    });
  });

  it("rejects non-refs and out-of-range refs", () => {
    expect(parseA1("Revenue")).toBeNull();
    expect(parseA1("A0")).toBeNull();
    expect(parseA1("ZZZ1")).toBeNull();
  });
});
