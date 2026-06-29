import { describe, expect, it } from "vitest";
import { barBoxes, linePoints, pieSlices, valueSpan } from "../src/index";

describe("chart geometry", () => {
  it("valueSpan includes zero as a baseline", () => {
    expect(valueSpan([1, 2, 3])).toEqual({ lo: 0, hi: 3, span: 3 });
    expect(valueSpan([-1, 2])).toEqual({ lo: -1, hi: 2, span: 3 });
    expect(valueSpan([0, 0])).toMatchObject({ span: 1 });
  });

  it("barBoxes scales a single value to the full plot height", () => {
    const [b] = barBoxes([10], 100, 100);
    expect(b).toMatchObject({ h: 100, y: 0 });
    expect(b!.x).toBeCloseTo(15, 6);
    expect(b!.w).toBeCloseTo(70, 6);
  });

  it("linePoints spans the plot area", () => {
    const pts = linePoints([0, 10], 100, 100);
    expect(pts[0]).toEqual({ x: 0, y: 100 });
    expect(pts[1]).toEqual({ x: 100, y: 0 });
  });

  it("pieSlices sum to a full circle", () => {
    const s = pieSlices([1, 1, 2]);
    expect(s.map((x) => x.fraction)).toEqual([0.25, 0.25, 0.5]);
    expect(s[0]!.start).toBeCloseTo(-Math.PI / 2, 6);
    expect(s[2]!.end - s[0]!.start).toBeCloseTo(2 * Math.PI, 6);
  });
});
