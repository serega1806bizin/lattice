import { describe, expect, it } from "vitest";
import { BLANK, evaluateFormula } from "../src/index";
import type { EvalContext, Scalar } from "../src/index";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CTX: EvalContext = {
  getCell: () => BLANK,
  getRange: (): Scalar[][] => [[BLANK]],
};

const CHARS = `0123456789+-*/^%&=<>(),:."ABCabc $#`;

describe("parser/evaluator fuzzing", () => {
  it("never throws on random input — only returns values or errors", () => {
    const rnd = mulberry32(0x1ab);
    for (let i = 0; i < 5000; i++) {
      const len = 1 + Math.floor(rnd() * 18);
      let s = "=";
      for (let j = 0; j < len; j++) s += CHARS[Math.floor(rnd() * CHARS.length)];
      expect(() => evaluateFormula(s, CTX)).not.toThrow();
    }
  });

  it("survives deep nesting without a stack overflow", () => {
    const deep = "=" + "(".repeat(5000) + "1" + ")".repeat(5000);
    expect(() => evaluateFormula(deep, CTX)).not.toThrow();
  });
});
