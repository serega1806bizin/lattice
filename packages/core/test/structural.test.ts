import { describe, expect, it } from "vitest";
import { transformFormula, type StructuralOp } from "../src/formula/structural";
import { isError, Workbook } from "../src/index";

const insRow = (index: number, count = 1): StructuralOp => ({
  axis: "row",
  kind: "insert",
  index,
  count,
});
const delRow = (index: number, count = 1): StructuralOp => ({
  axis: "row",
  kind: "delete",
  index,
  count,
});
const insCol = (index: number, count = 1): StructuralOp => ({
  axis: "col",
  kind: "insert",
  index,
  count,
});
const delCol = (index: number, count = 1): StructuralOp => ({
  axis: "col",
  kind: "delete",
  index,
  count,
});

describe("structural reference rewriting", () => {
  it("shifts refs at/after an inserted row (absolute too)", () => {
    expect(transformFormula("=A1", insRow(0))).toBe("=A2");
    expect(transformFormula("=$A$1", insRow(0))).toBe("=$A$2");
    expect(transformFormula("=A1", insRow(5))).toBe("=A1");
    expect(transformFormula("=A10", insRow(5))).toBe("=A11");
  });

  it("shifts and #REF!s on row deletion", () => {
    expect(transformFormula("=A5", delRow(1))).toBe("=A4");
    expect(transformFormula("=A1", delRow(0))).toBe("=#REF!");
  });

  it("shrinks ranges that straddle a deletion and #REF!s ranges fully inside it", () => {
    expect(transformFormula("=SUM(A1:A8)", delRow(3, 2))).toBe("=SUM(A1:A6)");
    expect(transformFormula("=SUM(A4:A5)", delRow(3, 2))).toBe("=SUM(#REF!)");
    expect(transformFormula("=A4:A5", delRow(3, 2))).toBe("=#REF!");
    expect(transformFormula("=SUM(A1:A8)", insRow(3))).toBe("=SUM(A1:A9)");
  });

  it("handles the column axis symmetrically", () => {
    expect(transformFormula("=A1", insCol(0))).toBe("=B1");
    expect(transformFormula("=B1", delCol(0))).toBe("=A1");
    expect(transformFormula("=A1", delCol(0))).toBe("=#REF!");
  });
});

describe("Sheet structural operations", () => {
  it("insertRows shifts data and dependent references", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "1");
    s.set(1, 0, "2");
    s.set(0, 1, "=A1+A2");
    s.insertRows(1, 1);
    expect(s.getValue(0, 1)).toBe(3);
    expect(s.get(0, 1)?.raw).toBe("=A1+A3");
    expect(s.getValue(2, 0)).toBe(2);
    expect(s.get(1, 0)).toBeUndefined();
  });

  it("deleteRows shrinks ranges and recomputes", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "1");
    s.set(1, 0, "2");
    s.set(2, 0, "3");
    s.set(0, 1, "=SUM(A1:A3)");
    s.deleteRows(1, 1);
    expect(s.get(0, 1)?.raw).toBe("=SUM(A1:A2)");
    expect(s.getValue(0, 1)).toBe(4);
  });

  it("turns a reference into #REF! when its target row is deleted", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "5");
    s.set(1, 1, "=A1");
    s.deleteRows(0, 1);
    expect(s.get(0, 1)?.raw).toBe("=#REF!");
    expect(isError(s.getValue(0, 1))).toBe(true);
  });

  it("snapshot + loadCells round-trips content", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "1");
    s.set(0, 1, "=A1+9");
    const snap = s.snapshot();
    s.set(0, 0, "100");
    expect(s.getValue(0, 1)).toBe(109);
    s.loadCells(snap);
    expect(s.getValue(0, 0)).toBe(1);
    expect(s.getValue(0, 1)).toBe(10);
  });
});
