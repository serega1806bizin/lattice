import { describe, expect, it } from "vitest";
import { Workbook } from "../src/index";

describe("cross-sheet references", () => {
  it("reads a cell and a range from another sheet", () => {
    const wb = Workbook.create();
    const a = wb.addSheet("Data");
    const b = wb.addSheet("Calc");
    a.set(0, 0, "10");
    a.set(1, 0, "20");
    a.set(2, 0, "30");
    b.set(0, 0, "=Data!A1");
    b.set(0, 1, "=SUM(Data!A1:A3)");
    expect(b.getValue(0, 0)).toBe(10);
    expect(b.getValue(0, 1)).toBe(60);
  });

  it("handles quoted sheet names with spaces", () => {
    const wb = Workbook.create();
    const a = wb.addSheet("My Data");
    const b = wb.addSheet("Calc");
    a.set(0, 0, "42");
    b.set(0, 0, "='My Data'!A1");
    expect(b.getValue(0, 0)).toBe(42);
  });

  it("propagates edits across sheets (workbook recalc fan-out)", () => {
    const wb = Workbook.create();
    const a = wb.addSheet("Src");
    const b = wb.addSheet("Dst");
    a.set(0, 0, "5");
    b.set(0, 0, "=Src!A1*2");
    expect(b.getValue(0, 0)).toBe(10);
    a.set(0, 0, "7");
    expect(b.getValue(0, 0)).toBe(14);
  });

  it("yields #REF! for an unknown sheet", () => {
    const wb = Workbook.create();
    const b = wb.addSheet("Calc");
    b.set(0, 0, "=Nope!A1");
    expect(b.get(0, 0)?.value).toMatchObject({ code: "#REF!" });
  });
});
