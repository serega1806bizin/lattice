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

const ctx = ctxFrom({});
const ev = (f: string, c: EvalContext = ctx): unknown => {
  const v = evaluateFormula(f, c);
  return isError(v) ? v.code : v;
};
const near = (f: string, expected: number, eps = 1e-6, c: EvalContext = ctx): void =>
  expect(Math.abs((ev(f, c) as number) - expected)).toBeLessThan(eps);

describe("M4 math", () => {
  it("rounding family", () => {
    expect(ev("=TRUNC(3.7)")).toBe(3);
    expect(ev("=TRUNC(3.14159,2)")).toBe(3.14);
    expect(ev("=CEILING(2.1,1)")).toBe(3);
    expect(ev("=FLOOR(2.9,1)")).toBe(2);
    expect(ev("=MROUND(10,3)")).toBe(9);
    expect(ev("=QUOTIENT(7,2)")).toBe(3);
    expect(ev("=EVEN(3)")).toBe(4);
    expect(ev("=ODD(2)")).toBe(3);
  });
  it("number theory + combinatorics", () => {
    expect(ev("=GCD(12,18)")).toBe(6);
    expect(ev("=LCM(4,6)")).toBe(12);
    expect(ev("=SUMSQ(3,4)")).toBe(25);
    expect(ev("=FACT(5)")).toBe(120);
    expect(ev("=COMBIN(5,2)")).toBe(10);
    expect(ev("=PERMUT(5,2)")).toBe(20);
  });
  it("trig + logs", () => {
    near("=SIN(0)", 0);
    near("=COS(0)", 1);
    near("=PI()", Math.PI);
    near("=DEGREES(PI())", 180);
    near("=RADIANS(180)", Math.PI);
    near("=LN(EXP(1))", 1);
    near("=LOG10(1000)", 3);
    near("=LOG(8,2)", 3);
    expect(ev("=LN(-1)")).toBe("#NUM!");
  });
  it("RANDBETWEEN stays in range", () => {
    for (let i = 0; i < 20; i++) {
      const v = ev("=RANDBETWEEN(1,6)") as number;
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
    }
  });
});

describe("M4 stats", () => {
  const data = ctxFrom({ A1: 2, A2: 4, A3: 4, A4: 4, A5: 5, A6: 5, A7: 7, A8: 9 });
  it("variance + stdev (sample/population)", () => {
    expect(ev("=VAR.P(A1:A8)", data)).toBeCloseTo(4, 6);
    expect(ev("=STDEV.P(A1:A8)", data)).toBeCloseTo(2, 6);
    expect(ev("=VAR.S(A1:A8)", data)).toBeCloseTo(4.571428, 4);
  });
  it("LARGE / SMALL / RANK / MODE / MEDIAN", () => {
    expect(ev("=LARGE(A1:A8,1)", data)).toBe(9);
    expect(ev("=SMALL(A1:A8,1)", data)).toBe(2);
    expect(ev("=RANK(9,A1:A8)", data)).toBe(1);
    expect(ev("=RANK(2,A1:A8,1)", data)).toBe(1);
    expect(ev("=MODE(A1:A8)", data)).toBe(4);
    expect(ev("=MEDIAN(A1:A8)", data)).toBe(4.5);
  });
  it("PERCENTILE / QUARTILE", () => {
    expect(ev("=PERCENTILE.INC(A1:A8,0)", data)).toBe(2);
    expect(ev("=PERCENTILE.INC(A1:A8,1)", data)).toBe(9);
    expect(ev("=QUARTILE(A1:A8,2)", data)).toBe(4.5);
  });
  it("COUNTBLANK", () => {
    expect(ev("=COUNTBLANK(A1:A3)", ctxFrom({ A1: 1 }))).toBe(2);
  });
});

describe("M4 text", () => {
  it("TEXT applies a number format", () => {
    expect(ev('=TEXT(0.25,"0%")')).toBe("25%");
    expect(ev('=TEXT(1234.5,"#,##0.00")')).toBe("1,234.50");
  });
  it("TEXTJOIN / REPLACE / EXACT / CHAR / CODE", () => {
    expect(ev('=TEXTJOIN("-",TRUE,"a","b","c")')).toBe("a-b-c");
    expect(ev('=REPLACE("abcdef",2,3,"XY")')).toBe("aXYef");
    expect(ev('=EXACT("a","A")')).toBe(false);
    expect(ev("=CHAR(65)")).toBe("A");
    expect(ev('=CODE("A")')).toBe(65);
  });
});

describe("M4 logical + info", () => {
  it("IFS / SWITCH", () => {
    expect(ev("=IFS(FALSE,1,TRUE,2)")).toBe(2);
    expect(ev("=IFS(FALSE,1,FALSE,2)")).toBe("#N/A");
    expect(ev('=SWITCH(2,1,"a",2,"b","z")')).toBe("b");
    expect(ev('=SWITCH(9,1,"a",2,"b","z")')).toBe("z");
  });
  it("ISEVEN / ISODD / TYPE / ERROR.TYPE", () => {
    expect(ev("=ISEVEN(4)")).toBe(true);
    expect(ev("=ISODD(3)")).toBe(true);
    expect(ev('=TYPE("x")')).toBe(2);
    expect(ev("=ERROR.TYPE(NA())")).toBe(7);
  });
});

describe("M4 lookup + condagg", () => {
  const t = ctxFrom({
    A1: "x",
    A2: "y",
    A3: "z",
    B1: 10,
    B2: 20,
    B3: 30,
    C1: 1,
    C2: 2,
    C3: 1,
  });
  it("XLOOKUP exact + not-found", () => {
    expect(ev('=XLOOKUP("y",A1:A3,B1:B3)', t)).toBe(20);
    expect(ev('=XLOOKUP("q",A1:A3,B1:B3,"none")', t)).toBe("none");
  });
  it("ROWS / COLUMNS / LOOKUP", () => {
    expect(ev("=ROWS(A1:B3)", t)).toBe(3);
    expect(ev("=COLUMNS(A1:B3)", t)).toBe(2);
  });
  it("SUMIFS / COUNTIFS / AVERAGEIFS / MAXIFS / MINIFS", () => {
    expect(ev("=SUMIFS(B1:B3,C1:C3,1)", t)).toBe(40);
    expect(ev("=COUNTIFS(C1:C3,1)", t)).toBe(2);
    expect(ev("=AVERAGEIFS(B1:B3,C1:C3,1)", t)).toBe(20);
    expect(ev("=MAXIFS(B1:B3,C1:C3,1)", t)).toBe(30);
    expect(ev("=MINIFS(B1:B3,C1:C3,1)", t)).toBe(10);
  });
});

describe("M4 date", () => {
  const d = ctxFrom({ A1: 44197, A2: 44561 });
  it("DAYS / DATEDIF", () => {
    expect(ev("=DAYS(A2,A1)", d)).toBe(364);
    expect(ev('=DATEDIF(A1,A2,"M")', d)).toBe(11);
    expect(ev('=DATEDIF(A1,A2,"Y")', d)).toBe(0);
  });
  it("HOUR / MINUTE / SECOND from TIME", () => {
    expect(ev("=HOUR(TIME(13,30,15))")).toBe(13);
    expect(ev("=MINUTE(TIME(13,30,15))")).toBe(30);
    expect(ev("=SECOND(TIME(13,30,15))")).toBe(15);
  });
  it("NETWORKDAYS over a known week", () => {
    expect(ev("=NETWORKDAYS(44200,44204)")).toBe(5);
    expect(ev("=ISOWEEKNUM(44197)")).toBe(53); // 2021-01-01 is ISO week 53 of 2020
  });
});

describe("M4 financial", () => {
  it("PMT / FV / PV", () => {
    near("=PMT(0.1/12,12,1000)", -87.915886, 1e-4);
    near("=FV(0.1/12,12,-100)", 1256.5568, 1e-2);
    near("=PV(0.1/12,12,-100)", 1137.4549, 1e-2);
  });
  it("NPV / IRR", () => {
    near("=NPV(0.1,-100,50,60)", -4.50789, 1e-4);
    near("=IRR(A1:A3)", 0.063972, 1e-3, ctxFrom({ A1: -100, A2: 50, A3: 60 }));
  });
  it("NPER", () => {
    near("=NPER(0.05,-100,1000)", 14.2067, 1e-3);
  });
});
