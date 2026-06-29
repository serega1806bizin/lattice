import { describe, expect, it } from "vitest";
import { BLANK, columnName, evaluateFormula, isBlank, isError } from "../src/index";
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

const CTX = ctxFrom({ A1: 1, A2: 2, A3: 4, B1: 9, C1: 0, D1: "x", E1: true });

function norm(v: unknown): unknown {
  if (isError(v)) return v.code;
  if (isBlank(v)) return null;
  return v;
}
const ev = (f: string): unknown => norm(evaluateFormula(f, CTX));

const GOLDEN: Array<[string, unknown]> = [
  ["=2^3^2", 64],
  ["=-2^2", 4],
  ["=2^-2", 0.25],
  ["=1+2*3", 7],
  ["=(1+2)*3", 9],
  ["=10/4", 2.5],
  ["=10/0", "#DIV/0!"],
  ["=2&3", "23"],
  ["=1+2&3", "33"],
  ["=1=1", true],
  ["=2<=2", true],
  ["=1<>1", false],
  ["=1<2<3", false],

  ['="5"+3', 8],
  ["=TRUE+1", 2],
  ['=""&"a"', "a"],
  ["=A1+A2", 3],

  ["=SUM(1,2,3)", 6],
  ["=SUM(A1:A3)", 7],
  ["=PRODUCT(2,3,4)", 24],
  ["=ABS(-5)", 5],
  ["=INT(-2.5)", -3],
  ["=MOD(-3,2)", 1],
  ["=ROUND(3.14159,2)", 3.14],
  ["=ROUNDUP(3.1,0)", 4],
  ["=ROUNDDOWN(3.9,0)", 3],
  ["=SQRT(16)", 4],
  ["=POWER(2,10)", 1024],
  ["=SIGN(-3)", -1],

  ["=AVERAGE(2,4,6)", 4],
  ['=COUNT(1,"x",2,TRUE)', 3],
  ['=COUNTA(1,"x","",2)', 4],
  ["=MAX(A1:B1)", 9],
  ["=MIN(3,1,2)", 1],
  ["=MEDIAN(1,2,3,4)", 2.5],

  ['=IF(1>2,"a","b")', "b"],
  ["=IF(C1=0,0,1/C1)", 0],
  ['=IFERROR(1/0,"n/a")', "n/a"],
  ["=IFERROR(5,0)", 5],
  ["=AND(TRUE,1=1)", true],
  ["=AND(TRUE,FALSE)", false],
  ["=OR(FALSE,1)", true],
  ["=NOT(TRUE)", false],
  ["=XOR(TRUE,TRUE,TRUE)", true],

  ['=LEN("hello")', 5],
  ['=LEFT("hello",2)', "he"],
  ['=RIGHT("hello",2)', "lo"],
  ['=MID("hello",2,3)', "ell"],
  ['=UPPER("aB")', "AB"],
  ['=LOWER("aB")', "ab"],
  ['=PROPER("hello world")', "Hello World"],
  ['=TRIM("  a   b ")', "a b"],
  ['=CONCAT("a",1,"b")', "a1b"],
  ['=SUBSTITUTE("a-b-c","-","+")', "a+b+c"],
  ['=SUBSTITUTE("a-b-c","-","+",2)', "a-b+c"],
  ['=FIND("b","abc")', 2],
  ['=SEARCH("B","abc")', 2],
  ['=REPT("ab",3)', "ababab"],
  ['=VALUE("3.5")', 3.5],

  ["=ISNUMBER(1)", true],
  ['=ISTEXT("a")', true],
  ["=ISBLANK(Z9)", true],
  ["=ISBLANK(C1)", false],
  ["=ISERROR(1/0)", true],
  ["=ISNA(NA())", true],
  ["=ISERR(NA())", false],
  ["=NA()", "#N/A"],
  ["=N(TRUE)", 1],
  ["=1+#REF!", "#REF!"],
  ["=SQRT(-1)", "#NUM!"],
  ["=NOPE(1)", "#NAME?"],
  ['=FIND("x","abc")', "#VALUE!"],
  ["=1+", "#ERROR!"],
  ["=Z9+1", 1], // blank reference coerces to 0
];

describe("golden formula evaluation (vs Excel)", () => {
  for (const [formula, expected] of GOLDEN) {
    it(`${formula} → ${String(expected)}`, () => {
      expect(ev(formula)).toEqual(expected);
    });
  }
});

describe("float policy (round-15 like Excel)", () => {
  it("2^3% ≈ 1.0210 (% binds tighter than ^)", () => {
    expect(evaluateFormula("=2^3%", CTX)).toBeCloseTo(1.021, 3);
  });
  it("0.1+0.2 stores the binary float but compares/display rounds to 15 digits", () => {
    expect(evaluateFormula("=0.1+0.2", CTX)).toBeCloseTo(0.3, 12);
    expect(evaluateFormula("=0.1+0.2=0.3", CTX)).toBe(true);
    expect(evaluateFormula('=(0.1+0.2)&""', CTX)).toBe("0.3");
  });
});
