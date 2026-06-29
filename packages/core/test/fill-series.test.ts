import { describe, expect, it } from "vitest";
import { detectSeries } from "../src/index";

describe("detectSeries", () => {
  it("extends a numeric arithmetic progression", () => {
    expect(detectSeries([1, 2], 3)).toEqual([3, 4, 5]);
    expect(detectSeries([2, 4], 2)).toEqual([6, 8]);
    expect(detectSeries([1], 2)).toEqual([2, 3]);
    expect(detectSeries([10, 7], 2)).toEqual([4, 1]);
  });

  it("continues weekday / month names cyclically, matching case + length", () => {
    expect(detectSeries(["Mon"], 2)).toEqual(["Tue", "Wed"]);
    expect(detectSeries(["Sat"], 1)).toEqual(["Sun"]);
    expect(detectSeries(["January"], 1)).toEqual(["February"]);
    expect(detectSeries(["DEC"], 1)).toEqual(["JAN"]);
  });

  it("increments a trailing number in text", () => {
    expect(detectSeries(["Item1"], 2)).toEqual(["Item2", "Item3"]);
    expect(detectSeries(["Q1", "Q3"], 1)).toEqual(["Q5"]);
  });

  it("copy-fills anything else (cycling the seed)", () => {
    expect(detectSeries(["x", "y"], 3)).toEqual(["x", "y", "x"]);
    expect(detectSeries([true], 2)).toEqual([true, true]);
  });
});
