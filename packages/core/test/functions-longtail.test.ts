import { describe, expect, it } from "vitest";
import { Workbook } from "../src/index";

function sheet(cells: Record<string, string>) {
  const s = Workbook.create().addSheet("S");
  s.batch(() => {
    for (const [a1, raw] of Object.entries(cells)) {
      const m = /^([A-Z]+)(\d+)$/.exec(a1)!;
      const col = m[1]!.charCodeAt(0) - 65;
      const row = Number(m[2]) - 1;
      s.set(row, col, raw);
    }
  });
  return s;
}
const val = (s: ReturnType<typeof sheet>, formula: string): unknown => {
  s.set(20, 20, formula);
  const v = s.getValue(20, 20);
  return typeof v === "object" && v && "code" in v ? (v as { code: string }).code : v;
};

describe("M15 long-tail functions", () => {
  const data = sheet({ A1: "1", A2: "2", A3: "3", B1: "2", B2: "4", B3: "6" });

  it("SUBTOTAL / AGGREGATE", () => {
    expect(val(data, "=SUBTOTAL(9,A1:A3)")).toBe(6);
    expect(val(data, "=SUBTOTAL(1,A1:A3)")).toBe(2);
    expect(val(data, "=AGGREGATE(9,0,A1:A3)")).toBe(6);
    expect(val(data, "=AGGREGATE(14,0,A1:A3,1)")).toBe(3);
  });

  it("normal distribution", () => {
    expect(val(data, "=NORM.S.DIST(0,TRUE)")).toBeCloseTo(0.5, 4);
    expect(val(data, "=NORM.DIST(0,0,1,FALSE)")).toBeCloseTo(0.39894, 4);
    expect(val(data, "=NORM.INV(0.5,0,1)")).toBeCloseTo(0, 4);
  });

  it("regression", () => {
    expect(val(data, "=CORREL(A1:A3,B1:B3)")).toBeCloseTo(1, 6);
    expect(val(data, "=SLOPE(B1:B3,A1:A3)")).toBeCloseTo(2, 6);
    expect(val(data, "=INTERCEPT(B1:B3,A1:A3)")).toBeCloseTo(0, 6);
    expect(val(data, "=RSQ(B1:B3,A1:A3)")).toBeCloseTo(1, 6);
    expect(val(data, "=FORECAST(4,B1:B3,A1:A3)")).toBeCloseTo(8, 6);
  });

  it("descriptive + combinatorics", () => {
    expect(val(data, "=DEVSQ(2,4,6)")).toBe(8);
    expect(val(data, "=AVEDEV(2,4,6)")).toBeCloseTo(1.3333, 3);
    expect(val(data, "=MULTINOMIAL(2,1)")).toBe(3);
  });

  it("text formatting", () => {
    expect(val(data, "=FIXED(1234.5,1)")).toBe("1,234.5");
    expect(val(data, "=DOLLAR(-5)")).toBe("($5.00)");
  });

  it("depreciation", () => {
    expect(val(data, "=SLN(1000,100,5)")).toBe(180);
    expect(val(data, "=SYD(1000,100,5,1)")).toBe(300);
  });
});

describe("M15 full-column / full-row references", () => {
  it("SUM over a whole column and row (bounded to used range)", () => {
    const s = sheet({ A1: "1", A2: "2", A3: "3", B1: "10", C1: "20" });
    expect(val(s, "=SUM(A:A)")).toBe(6);
    expect(val(s, "=COUNT(A:A)")).toBe(3);
    expect(val(s, "=SUM(1:1)")).toBe(31);
  });
});
