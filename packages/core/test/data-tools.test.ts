import { describe, expect, it } from "vitest";
import { validateValue, Workbook } from "../src/index";

function sheetWith(rows: string[][]) {
  const s = Workbook.create().addSheet("S");
  s.batch(() => {
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < rows[r]!.length; c++) s.set(r, c, rows[r]![c]!);
    }
  });
  return s;
}

describe("multi-key sort", () => {
  it("sorts by a primary then a secondary key", () => {
    const s = sheetWith([
      ["b", "2"],
      ["a", "2"],
      ["a", "1"],
      ["b", "1"],
    ]);
    s.sortRangeBy({ r0: 0, c0: 0, r1: 3, c1: 1 }, [
      { col: 0, ascending: true },
      { col: 1, ascending: true },
    ]);
    expect([0, 1, 2, 3].map((r) => `${s.getValue(r, 0)}${s.getValue(r, 1)}`)).toEqual([
      "a1",
      "a2",
      "b1",
      "b2",
    ]);
  });
});

describe("find & replace", () => {
  it("finds matches and replaces across the sheet", () => {
    const s = sheetWith([
      ["cat", "dog"],
      ["catfish", "CAT"],
    ]);
    expect(s.findAll("cat").length).toBe(3);
    const { count } = s.replaceAll("cat", "fox", { matchCase: false });
    expect(count).toBeGreaterThanOrEqual(2);
    expect(s.getValue(0, 0)).toBe("fox");
    expect(s.getValue(1, 0)).toBe("foxfish");
  });

  it("whole-cell + case-sensitive replace", () => {
    const s = sheetWith([["Cat"], ["cat"]]);
    const { count } = s.replaceAll("cat", "x", { matchCase: true, wholeCell: true });
    expect(count).toBe(1);
    expect(s.getValue(1, 0)).toBe("x");
    expect(s.getValue(0, 0)).toBe("Cat");
  });
});

describe("remove duplicates", () => {
  it("keeps the first occurrence of each row", () => {
    const s = sheetWith([["a"], ["b"], ["a"], ["c"], ["b"]]);
    const { removed } = s.removeDuplicates({ r0: 0, c0: 0, r1: 4, c1: 0 });
    expect(removed).toBe(2);
    expect([0, 1, 2].map((r) => s.getValue(r, 0))).toEqual(["a", "b", "c"]);
    expect(s.get(3, 0)).toBeUndefined();
  });
});

describe("text to columns", () => {
  it("splits delimited text across columns", () => {
    const s = sheetWith([["a,b,c"], ["x,y"]]);
    s.textToColumns(0, 0, 1, ",");
    expect([s.getValue(0, 0), s.getValue(0, 1), s.getValue(0, 2)]).toEqual(["a", "b", "c"]);
    expect([s.getValue(1, 0), s.getValue(1, 1)]).toEqual(["x", "y"]);
  });
});

describe("data validation", () => {
  it("validateValue checks list / whole / textLength", () => {
    expect(validateValue({ kind: "list", values: ["yes", "no"] }, "yes", "yes")).toBe(true);
    expect(validateValue({ kind: "list", values: ["yes", "no"] }, "maybe", "maybe")).toBe(false);
    expect(validateValue({ kind: "whole", min: 1, max: 10 }, 5, "5")).toBe(true);
    expect(validateValue({ kind: "whole", min: 1, max: 10 }, 5.5, "5.5")).toBe(false);
    expect(validateValue({ kind: "textLength", max: 3 }, "abcd", "abcd")).toBe(false);
  });

  it("Sheet.isValidAt reflects the rule over a range", () => {
    const s = sheetWith([["yes"], ["maybe"]]);
    s.setValidation({ r0: 0, c0: 0, r1: 1, c1: 0 }, { kind: "list", values: ["yes", "no"] });
    expect(s.isValidAt(0, 0)).toBe(true);
    expect(s.isValidAt(1, 0)).toBe(false);
    expect(s.listOptionsAt(0, 0)).toEqual(["yes", "no"]);
  });
});
