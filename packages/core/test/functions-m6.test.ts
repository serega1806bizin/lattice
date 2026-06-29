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
    now: () => 45000, // fixed serial for deterministic TODAY/NOW
  };
}

const TABLE = ctxFrom({
  A1: 1,
  B1: "a",
  C1: 10,
  A2: 2,
  B2: "b",
  C2: 20,
  A3: 3,
  B3: "c",
  C3: 30,
});
const ev = (f: string, ctx: EvalContext = TABLE): unknown => {
  const v = evaluateFormula(f, ctx);
  return isError(v) ? v.code : v;
};

describe("lookup functions", () => {
  it("VLOOKUP exact and approximate", () => {
    expect(ev("=VLOOKUP(2,A1:C3,2,FALSE)")).toBe("b");
    expect(ev("=VLOOKUP(2,A1:C3,3,FALSE)")).toBe(20);
    expect(ev("=VLOOKUP(5,A1:C3,2,FALSE)")).toBe("#N/A");
    expect(ev("=VLOOKUP(2.5,A1:C3,3,TRUE)")).toBe(20);
    expect(ev("=VLOOKUP(2,A1:C3,9,FALSE)")).toBe("#REF!");
  });
  it("HLOOKUP across the first row", () => {
    expect(ev("=HLOOKUP(1,A1:C3,2,FALSE)")).toBe(2); // key 1 in A1 → A2
  });
  it("INDEX with one and two indices", () => {
    expect(ev("=INDEX(A1:C3,2,3)")).toBe(20);
    expect(ev("=INDEX(A1:A3,2)")).toBe(2);
    expect(ev("=INDEX(A1:C3,9,9)")).toBe("#REF!");
  });
  it("MATCH exact and approximate", () => {
    expect(ev("=MATCH(2,A1:A3,0)")).toBe(2);
    expect(ev('=MATCH("b",B1:B3,0)')).toBe(2);
    expect(ev("=MATCH(2.5,A1:A3,1)")).toBe(2);
    expect(ev("=MATCH(9,A1:A3,0)")).toBe("#N/A");
  });
  it("CHOOSE is lazy (does not evaluate unpicked args)", () => {
    expect(ev('=CHOOSE(2,"x","y","z")')).toBe("y");
    expect(ev("=CHOOSE(1,5,1/0)")).toBe(5);
  });
});

describe("conditional aggregation", () => {
  const NUMS = ctxFrom({
    A1: 5,
    A2: 12,
    A3: 3,
    A4: 20,
    A5: "x",
    B1: 1,
    B2: 2,
    B3: 3,
    B4: 4,
    B5: 5,
  });
  it("COUNTIF with operators and wildcards", () => {
    expect(ev('=COUNTIF(A1:A5,">5")', NUMS)).toBe(2);
    expect(ev('=COUNTIF(A1:A5,"x")', NUMS)).toBe(1);
    expect(ev('=COUNTIF(A1:A5,"<>x")', NUMS)).toBe(4);
  });
  it("SUMIF and AVERAGEIF with a separate value range", () => {
    expect(ev('=SUMIF(A1:A5,">=12")', NUMS)).toBe(32);
    expect(ev('=SUMIF(A1:A5,">5",B1:B5)', NUMS)).toBe(6);
    expect(ev('=AVERAGEIF(A1:A5,"<10")', NUMS)).toBe(4);
    expect(ev('=AVERAGEIF(A1:A5,">100")', NUMS)).toBe("#DIV/0!");
  });
});

describe("date/time functions", () => {
  it("DATE round-trips with YEAR/MONTH/DAY", () => {
    expect(ev("=DATE(2020,5,15)")).toBe(43966);
    expect(ev("=YEAR(DATE(2020,5,15))")).toBe(2020);
    expect(ev("=MONTH(DATE(2020,5,15))")).toBe(5);
    expect(ev("=DAY(DATE(2020,5,15))")).toBe(15);
  });
  it("WEEKDAY, EDATE (day-clamped) and EOMONTH", () => {
    expect(ev("=WEEKDAY(DATE(2020,5,15))")).toBe(6);
    expect(ev("=DAY(EDATE(DATE(2020,1,31),1))")).toBe(29);
    expect(ev("=DAY(EOMONTH(DATE(2020,2,10),0))")).toBe(29);
    expect(ev("=MONTH(EOMONTH(DATE(2020,1,15),1))")).toBe(2);
  });
  it("TODAY/NOW use the context clock", () => {
    expect(ev("=TODAY()")).toBe(45000);
    expect(ev("=NOW()")).toBe(45000);
  });
});
