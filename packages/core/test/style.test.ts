import { describe, expect, it } from "vitest";
import { BLANK, Workbook } from "../src/index";

describe("cell styles (flyweight)", () => {
  it("applies a style to a cell and reads it back", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "x");
    s.setStyle(0, 0, { bold: true, background: "#fff3a3" });
    expect(s.styleAt(0, 0)).toMatchObject({ bold: true, background: "#fff3a3" });
    expect(s.get(0, 0)?.styleId).toBeGreaterThan(0);
  });

  it("can style an empty cell without giving it a value", () => {
    const s = Workbook.create().addSheet("S");
    s.setStyle(3, 3, { italic: true });
    expect(s.styleAt(3, 3)).toMatchObject({ italic: true });
    expect(s.getValue(3, 3)).toBe(BLANK);
  });

  it("dedups identical styles to one id across cells (and across sheets)", () => {
    const wb = Workbook.create();
    const a = wb.addSheet("A");
    const b = wb.addSheet("B");
    a.set(0, 0, "1");
    a.setStyle(0, 0, { bold: true });
    a.set(1, 0, "2");
    a.setStyle(1, 0, { bold: true });
    b.set(0, 0, "3");
    b.setStyle(0, 0, { bold: true });
    expect(a.get(0, 0)?.styleId).toBe(a.get(1, 0)?.styleId);
    expect(a.get(0, 0)?.styleId).toBe(b.get(0, 0)?.styleId);
  });
});
