import { describe, expect, it } from "vitest";
import { rangeContains, testMatches, Workbook } from "../src/index";

describe("conditional formatting", () => {
  it("testMatches covers comparisons and between", () => {
    expect(testMatches({ op: ">", value: 50 }, 60)).toBe(true);
    expect(testMatches({ op: ">", value: 50 }, 50)).toBe(false);
    expect(testMatches({ op: "<=", value: 5 }, 5)).toBe(true);
    expect(testMatches({ op: "<>", value: 0 }, 0)).toBe(false);
    expect(testMatches({ op: "between", min: 10, max: 20 }, 15)).toBe(true);
    expect(testMatches({ op: "between", min: 10, max: 20 }, 25)).toBe(false);
  });

  it("rangeContains checks the rectangle", () => {
    expect(rangeContains({ r0: 0, c0: 0, r1: 2, c1: 2 }, 1, 1)).toBe(true);
    expect(rangeContains({ r0: 0, c0: 0, r1: 2, c1: 2 }, 3, 1)).toBe(false);
  });

  it("applies a rule only to matching numeric cells", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "60");
    s.set(1, 0, "40");
    s.set(2, 0, "text");
    s.addConditionalRule({
      range: { r0: 0, c0: 0, r1: 2, c1: 0 },
      test: { op: ">", value: 50 },
      style: { background: "#ffd0d0" },
    });
    expect(s.effectiveStyleAt(0, 0)).toMatchObject({ background: "#ffd0d0" });
    expect(s.effectiveStyleAt(1, 0)).toBeUndefined();
    expect(s.effectiveStyleAt(2, 0)).toBeUndefined();
  });

  it("merges the conditional style over the base cell style", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "60");
    s.setStyle(0, 0, { bold: true, background: "#eeeeee" });
    s.addConditionalRule({
      range: { r0: 0, c0: 0, r1: 0, c1: 0 },
      test: { op: ">", value: 50 },
      style: { background: "#ffd0d0" },
    });
    expect(s.effectiveStyleAt(0, 0)).toMatchObject({ bold: true, background: "#ffd0d0" });
  });
});
