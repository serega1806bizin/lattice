import { describe, expect, it } from "vitest";
import { BLANK, columnName, evaluateFormula, isError } from "../src/index";
import type { EvalContext, Scalar } from "../src/index";

function ctxFrom(cells: Record<string, Scalar>): EvalContext {
  const map = new Map<string, Scalar>();
  for (const [k, v] of Object.entries(cells)) map.set(k.toUpperCase(), v);
  const key = (c: number, r: number): string => `${columnName(c)}${r + 1}`;
  return {
    getCell: (c, r) => map.get(key(c, r)) ?? BLANK,
    getRange: (c0, r0, c1, r1) => {
      const out: Scalar[][] = [];
      for (let r = r0; r <= r1; r++) {
        const row: Scalar[] = [];
        for (let c = c0; c <= c1; c++) row.push(map.get(key(c, r)) ?? BLANK);
        out.push(row);
      }
      return out;
    },
  };
}

const ctx = ctxFrom({
  A1: 3,
  A2: 1,
  A3: 2,
  A4: 3,
  A5: 1,
  B1: "x",
  B2: "y",
  B3: "z",
  B4: "p",
  B5: "q",
});
const ev = (f: string): unknown => {
  const v = evaluateFormula(f, ctx);
  return isError(v) ? v.code : v;
};

describe("dynamic array functions", () => {
  it("feed array results into aggregations", () => {
    expect(ev("=SUM(UNIQUE(A1:A5))")).toBe(6);
    expect(ev("=COUNT(UNIQUE(A1:A5))")).toBe(3);
    expect(ev("=SUM(SEQUENCE(2,3))")).toBe(21);
    expect(ev("=SUM(FILTER(A1:A5,A1:A5))")).toBe(10); // all truthy (no zeros)
  });

  it("SEQUENCE shape + values", () => {
    expect(ev("=INDEX(SEQUENCE(3,1,10,5),1,1)")).toBe(10);
    expect(ev("=SUM(SEQUENCE(3,1,10,5))")).toBe(45);
  });

  it("SORT / SORTBY", () => {
    expect(ev("=INDEX(SORT(A1:A5),1)")).toBe(1);
    expect(ev("=INDEX(SORT(A1:A5,1,-1),1)")).toBe(3); // descending → first is 3
  });

  it("UNIQUE exactly-once", () => {
    expect(ev("=SUM(UNIQUE(A1:A5,FALSE,TRUE))")).toBe(2); // appears once: only 2
  });

  it("TRANSPOSE swaps dimensions", () => {
    expect(ev("=INDEX(TRANSPOSE(A1:A2),1,2)")).toBe(1);
  });

  it("RANDARRAY stays within bounds", () => {
    for (let i = 0; i < 10; i++) {
      const v = ev("=INDEX(RANDARRAY(2,2,1,6,TRUE),1,1)") as number;
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
    }
  });
});
