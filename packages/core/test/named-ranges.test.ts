import { describe, expect, it } from "vitest";
import { Workbook } from "../src/index";

describe("named ranges", () => {
  it("resolves a single-cell name in a formula", () => {
    const wb = Workbook.create();
    const s = wb.addSheet("S");
    wb.defineName("Rate", { r0: 0, c0: 1, r1: 0, c1: 1 });
    s.set(0, 1, "0.2");
    s.set(0, 0, "=100*Rate");
    expect(s.getValue(0, 0)).toBe(20);
  });

  it("resolves a range name and tracks it as a dependency", () => {
    const wb = Workbook.create();
    const s = wb.addSheet("S");
    wb.defineName("Data", { r0: 0, c0: 0, r1: 2, c1: 0 });
    s.set(0, 0, "1");
    s.set(1, 0, "2");
    s.set(2, 0, "4");
    s.set(0, 1, "=SUM(Data)");
    expect(s.getValue(0, 1)).toBe(7);

    s.set(1, 0, "20");
    expect(s.getValue(0, 1)).toBe(25);
  });

  it("yields #NAME? for an unknown name", () => {
    const s = Workbook.create().addSheet("S");
    const cell = (() => {
      s.set(0, 0, "=Missing+1");
      return s.get(0, 0);
    })();
    expect(cell?.value).toMatchObject({ code: "#NAME?" });
  });
});
