import { describe, expect, it } from "vitest";
import { argTipAt, funcPrefixAt } from "../src/index";

describe("funcPrefixAt", () => {
  it("returns the function word being typed at an operand position", () => {
    expect(funcPrefixAt("=SU", 3)).toBe("SU");
    expect(funcPrefixAt("=1+AV", 5)).toBe("AV");
    expect(funcPrefixAt("=SUM(A1,SU", 10)).toBe("SU");
  });

  it("is empty when a name is not allowed at the caret", () => {
    expect(funcPrefixAt("=SUM(", 5)).toBe("");
    expect(funcPrefixAt("=SUM", 4)).toBe("SUM");
    expect(funcPrefixAt("=SUM(", 4)).toBe("");
  });

  it("does not offer completion right after a value", () => {
    expect(funcPrefixAt("=1SU", 4)).toBe("");
  });
});

describe("argTipAt", () => {
  it("finds the enclosing function call", () => {
    expect(argTipAt("=SUM(A1,", 8)).toBe("SUM");
    expect(argTipAt("=SUM(A1,AVERAGE(B1,", 19)).toBe("AVERAGE");
    expect(argTipAt("=SUM(A1)", 8)).toBe("");
    expect(argTipAt("=1+2", 4)).toBe("");
  });
});
