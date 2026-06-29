import { describe, expect, it } from "vitest";
import { BLANK, encodeCellId, evaluateFormula, isError, parseCsv, Workbook } from "../src/index";
import type { EvalContext, Scalar } from "../src/index";

const EMPTY: EvalContext = { getCell: () => BLANK, getRange: () => [[BLANK]] };
const norm = (v: unknown): unknown => (isError(v) ? v.code : v);

describe("review regressions", () => {
  it("MIN/MAX over a 200k range do not overflow the argument stack (blocker)", () => {
    const ctx: EvalContext = {
      getCell: () => BLANK,
      getRange: (_c0, r0, _c1, r1) => {
        const out: Scalar[][] = [];
        for (let r = r0; r <= r1; r++) out.push([r]);
        return out;
      },
    };
    expect(evaluateFormula("=MIN(A1:A200000)", ctx)).toBe(0);
    expect(evaluateFormula("=MAX(A1:A200000)", ctx)).toBe(199_999);
  });

  it("0 ^ negative is #DIV/0! (Excel), not #NUM!", () => {
    expect(norm(evaluateFormula("=0^-1", EMPTY))).toBe("#DIV/0!");
    expect(norm(evaluateFormula("=(-8)^(1/3)", EMPTY))).toBe("#NUM!");
  });

  it("ROUND cancels binary drift (2.675 → 2.68)", () => {
    expect(evaluateFormula("=ROUND(2.675,2)", EMPTY)).toBe(2.68);
    expect(evaluateFormula("=ROUNDUP(1.1,0)", EMPTY)).toBe(2);
  });

  it("FIND/SEARCH reject a start position beyond the string", () => {
    expect(norm(evaluateFormula('=FIND("","abc",5)', EMPTY))).toBe("#VALUE!");
    expect(norm(evaluateFormula('=SEARCH("a","abc",9)', EMPTY))).toBe("#VALUE!");
  });

  it("COUNT does not count JS-only numeric text like 0x1f", () => {
    expect(evaluateFormula('=COUNT("0x1f","10","x")', EMPTY)).toBe(1);
  });

  it("a standing cycle is not re-reported as changed on an unrelated edit", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "1");
    s.set(0, 1, "=A1*0");
    s.set(0, 2, "=D1+B1");
    s.set(0, 3, "=C1");
    const r = s.set(0, 0, "9");
    expect(r.changed).toEqual([]);
    expect(r.cyclic).toEqual([encodeCellId(0, 2), encodeCellId(0, 3)]);
  });

  it("CSV parser drops blank lines instead of emitting an empty record", () => {
    expect(parseCsv("a,b\n\n", ",")).toEqual([["a", "b"]]);
    expect(parseCsv("a,b\r\nc,d\r\n", ",")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });

  it("JSON round-trip preserves sheet ids and dimension overrides", () => {
    const wb = Workbook.create();
    wb.addSheet("First", { rows: 100, cols: 10 });
    const second = wb.addSheet("Second", { rows: 100, cols: 10 });
    second.rowHeights.setSize(2, 60);
    second.colWidths.setSize(1, 220);
    second.set(0, 0, "x");

    const back = Workbook.deserialize(JSON.stringify(wb.serialize()));
    const bs = back.getSheet(second.id);
    expect(bs).toBeDefined();
    expect(bs!.id).toBe(second.id);
    expect(bs!.rowHeights.size(2)).toBe(60);
    expect(bs!.colWidths.size(1)).toBe(220);
  });
});
