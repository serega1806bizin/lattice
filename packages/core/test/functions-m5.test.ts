import { describe, expect, it } from "vitest";
import { Workbook } from "../src/index";

describe("M5 reference functions", () => {
  it("ROW / COLUMN with no argument use the evaluating cell", () => {
    const s = Workbook.create().addSheet("S");
    s.set(4, 2, "=ROW()");
    s.set(4, 3, "=COLUMN()");
    expect(s.getValue(4, 2)).toBe(5);
    expect(s.getValue(4, 3)).toBe(4);
  });

  it("ROW / COLUMN of a reference", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "=ROW(B7)");
    s.set(0, 1, "=COLUMN(B7)");
    s.set(0, 2, "=ROW(C2:C9)");
    expect(s.getValue(0, 0)).toBe(7);
    expect(s.getValue(0, 1)).toBe(2);
    expect(s.getValue(0, 2)).toBe(2);
  });

  it("ADDRESS builds A1 strings with the abs modes", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "=ADDRESS(5,3)");
    s.set(0, 1, "=ADDRESS(5,3,4)");
    s.set(0, 2, "=ADDRESS(1,1,2)");
    expect(s.getValue(0, 0)).toBe("$C$5");
    expect(s.getValue(0, 1)).toBe("C5");
    expect(s.getValue(0, 2)).toBe("A$1");
  });

  it("INDIRECT resolves a cell or range string", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "10");
    s.set(1, 0, "20");
    s.set(2, 0, "30");
    s.set(0, 1, '=INDIRECT("A2")');
    s.set(1, 1, '=SUM(INDIRECT("A1:A3"))');
    expect(s.getValue(0, 1)).toBe(20);
    expect(s.getValue(1, 1)).toBe(60);
  });

  it("OFFSET reads a cell or a block relative to a base reference", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "1");
    s.set(1, 0, "2");
    s.set(2, 0, "3");
    s.set(0, 1, "=OFFSET(A1,1,0)");
    s.set(1, 1, "=SUM(OFFSET(A1,0,0,3,1))");
    expect(s.getValue(0, 1)).toBe(2);
    expect(s.getValue(1, 1)).toBe(6);
  });

  it("OFFSET is volatile — it follows edits to its target", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "1");
    s.set(0, 1, "=OFFSET(A1,1,0)");
    s.set(1, 0, "99");
    expect(s.getValue(0, 1)).toBe(99);
  });
});
