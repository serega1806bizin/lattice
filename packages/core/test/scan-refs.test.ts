import { describe, expect, it } from "vitest";
import {
  cycleAbsolute,
  formatA1Cell,
  formatA1Range,
  matchFunctions,
  scanFormulaRefs,
} from "../src/index";

describe("scanFormulaRefs", () => {
  it("finds single cells and ranges with spans, skipping function names", () => {
    const refs = scanFormulaRefs("SUM(A1:B2)+C3");
    expect(refs).toHaveLength(2);
    expect(refs[0]).toMatchObject({ text: "A1:B2", r0: 0, c0: 0, r1: 1, c1: 1, single: false });
    expect(refs[1]).toMatchObject({ text: "C3", r0: 2, c0: 2, r1: 2, c1: 2, single: true });

    expect("SUM(A1:B2)+C3".slice(refs[0]!.start, refs[0]!.end)).toBe("A1:B2");
    expect("SUM(A1:B2)+C3".slice(refs[1]!.start, refs[1]!.end)).toBe("C3");
  });

  it("does not treat a ref-looking function name as a reference", () => {
    const refs = scanFormulaRefs("LOG10(A1)");
    expect(refs.map((r) => r.text)).toEqual(["A1"]);
  });

  it("returns [] for un-tokenizable input mid-typing", () => {
    expect(scanFormulaRefs('"unterminated')).toEqual([]);
  });
});

describe("A1 formatting + F4", () => {
  it("formats cells and ranges", () => {
    expect(formatA1Cell(0, 0)).toBe("A1");
    expect(formatA1Cell(9, 2, true, true)).toBe("$C$10");
    expect(formatA1Range(0, 0, 1, 1)).toBe("A1:B2");
    expect(formatA1Range(4, 2, 4, 2)).toBe("C5");
  });

  it("cycles absolute/relative like Excel F4", () => {
    expect(cycleAbsolute("A1")).toBe("$A$1");
    expect(cycleAbsolute("$A$1")).toBe("A$1");
    expect(cycleAbsolute("A$1")).toBe("$A1");
    expect(cycleAbsolute("$A1")).toBe("A1");
    expect(cycleAbsolute("A1:B2")).toBe("$A$1:$B$2");
  });
});

describe("matchFunctions", () => {
  it("matches by prefix, case-insensitive", () => {
    const m = matchFunctions("su");
    expect(m).toContain("SUM");
    expect(m).toContain("SUMIF");
    expect(matchFunctions("")).toEqual([]);
  });
});
