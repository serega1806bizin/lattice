import { describe, expect, it } from "vitest";
import { Workbook } from "../src/index";

describe("M14 persistence round-trip", () => {
  it("round-trips styles, number formats, CF rules, validations, merges, comments", () => {
    const wb = Workbook.create();
    const s = wb.addSheet("S");
    s.set(0, 0, "10");
    s.set(0, 1, "0.25");
    s.set(1, 0, "yes");
    s.setStyle(0, 0, { bold: true, background: "#ffeeaa" });
    s.setNumberFormat(0, 1, "0%");
    s.addCfRule({
      kind: "colorScale",
      range: { r0: 0, c0: 0, r1: 2, c1: 0 },
      colors: ["#000000", "#ffffff"],
    });
    s.setValidation({ r0: 1, c0: 0, r1: 1, c1: 0 }, { kind: "list", values: ["yes", "no"] });
    s.mergeCells({ r0: 3, c0: 0, r1: 3, c1: 2 });
    s.setComment(0, 0, "a note");

    const json = JSON.stringify(wb.serialize());
    const wb2 = Workbook.deserialize(json);
    const s2 = wb2.getSheet(s.id)!;

    expect(s2.getValue(0, 0)).toBe(10);
    expect(s2.styleAt(0, 0)).toMatchObject({ bold: true, background: "#ffeeaa" });
    expect(s2.numberFormatAt(0, 1)).toBe("0%");
    expect(s2.effectiveStyleAt(0, 0)?.background).toBe("#000000");
    expect(s2.isValidAt(1, 0)).toBe(true);
    expect(s2.listConditionalRules().length).toBe(1);
    expect(s2.listValidations().length).toBe(1);
    expect(s2.mergedAt(3, 1)).toMatchObject({ r0: 3, c0: 0, r1: 3, c1: 2 });
    expect(s2.commentAt(0, 0)).toBe("a note");
  });

  it("still loads a v1 document (no formatting fields)", () => {
    const v1 = JSON.stringify({
      version: 1,
      sheets: [
        {
          id: 0,
          name: "Old",
          rowCount: 100,
          colCount: 26,
          rowHeight: 24,
          colWidth: 100,
          cells: [[0, "=1+1"]],
        },
      ],
    });
    const wb = Workbook.deserialize(v1);
    expect(wb.getSheet(0)!.getValue(0, 0)).toBe(2);
  });
});

describe("merged regions", () => {
  it("tracks and clears merges", () => {
    const s = Workbook.create().addSheet("S");
    s.mergeCells({ r0: 0, c0: 0, r1: 1, c1: 2 });
    expect(s.mergedAt(1, 2)).toBeDefined();
    expect(s.mergedAt(2, 0)).toBeUndefined();
    expect(s.hasMerges).toBe(true);
    s.unmergeCells({ r0: 0, c0: 0, r1: 0, c1: 0 });
    expect(s.hasMerges).toBe(false);
  });
});
