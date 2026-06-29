import { describe, expect, it } from "vitest";
import { BLANK, err, isError } from "../src/contracts";
import { compare, toBool, toNumber, toText } from "../src/formula/coerce";

describe("toNumber", () => {
  it("coerces by Excel rules", () => {
    expect(toNumber(5)).toBe(5);
    expect(toNumber(true)).toBe(1);
    expect(toNumber(false)).toBe(0);
    expect(toNumber(BLANK)).toBe(0);
    expect(toNumber("5")).toBe(5);
    expect(toNumber(" 5 ")).toBe(5);
    expect(toNumber("1e3")).toBe(1000);
  });
  it("rejects non-numeric strings and arrays", () => {
    expect(toNumber("")).toEqual(err("#VALUE!"));
    expect(toNumber("x")).toEqual(err("#VALUE!"));
    expect(toNumber([[1]])).toEqual(err("#VALUE!"));
  });
  it("propagates errors", () => {
    expect(toNumber(err("#REF!"))).toEqual(err("#REF!"));
  });
});

describe("toText", () => {
  it("formats numbers with shortest round-trip and booleans upper-case", () => {
    expect(toText(1.5)).toBe("1.5");
    expect(toText(1 / 3)).toBe("0.333333333333333");
    expect(toText(true)).toBe("TRUE");
    expect(toText(BLANK)).toBe("");
    expect(toText("a")).toBe("a");
  });
});

describe("toBool", () => {
  it("coerces numbers, blanks and TRUE/FALSE strings", () => {
    expect(toBool(0)).toBe(false);
    expect(toBool(5)).toBe(true);
    expect(toBool(BLANK)).toBe(false);
    expect(toBool("true")).toBe(true);
    expect(isError(toBool("x"))).toBe(true);
  });
});

describe("compare (Excel semantics)", () => {
  it("compares within a type", () => {
    expect(compare(1, 2)).toBe(-1);
    expect(compare("b", "a")).toBe(1);
    expect(compare("a", "A")).toBe(0);
    expect(compare(false, true)).toBe(-1);
  });
  it("orders across types: number < string < boolean", () => {
    expect(compare(1, "a")).toBe(-1);
    expect(compare("a", true)).toBe(-1);
    expect(compare(true, 1)).toBe(1);
  });
  it("resolves blanks by the other operand's type (FIX-4)", () => {
    expect(compare(BLANK, 0)).toBe(0);
    expect(compare(BLANK, "")).toBe(0);
    expect(compare(0, "")).toBe(-1);
    expect(compare(BLANK, BLANK)).toBe(0);
  });
  it("propagates errors", () => {
    expect(compare(err("#DIV/0!"), 1)).toEqual(err("#DIV/0!"));
  });
});
