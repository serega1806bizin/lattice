import { describe, expect, it } from "vitest";
import { Workbook } from "../src/index";

describe("XLSX interop (SheetJS)", () => {
  it("round-trips values and formulas", () => {
    const wb = Workbook.create();
    const s = wb.addSheet("Data");
    s.set(0, 0, "id");
    s.set(0, 1, "score");
    s.set(1, 0, "1");
    s.set(1, 1, "9.5");
    s.set(2, 0, "=A2+1");
    s.set(2, 1, "=B2*2");

    const bytes = wb.toXLSX();
    expect(bytes.length).toBeGreaterThan(0);

    const back = Workbook.fromXLSX(bytes);
    const r = back.getSheet(0)!;
    expect(r.getValue(0, 0)).toBe("id");
    expect(r.getValue(1, 1)).toBe(9.5);
    expect(r.get(2, 0)?.raw).toBe("=A2+1");
    expect(r.getValue(2, 0)).toBe(2);
    expect(r.getValue(2, 1)).toBe(19);
  });
});
