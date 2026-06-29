import { describe, expect, it } from "vitest";
import { colorScaleAt, computeStats, Workbook } from "../src/index";

function col(values: number[]) {
  const s = Workbook.create().addSheet("S");
  s.batch(() => values.forEach((v, r) => s.set(r, 0, String(v))));
  return s;
}

describe("colorScaleAt", () => {
  it("interpolates 2- and 3-stop scales", () => {
    expect(colorScaleAt(["#000000", "#ffffff"], 0)).toBe("#000000");
    expect(colorScaleAt(["#000000", "#ffffff"], 1)).toBe("#ffffff");
    expect(colorScaleAt(["#000000", "#ffffff"], 0.5)).toBe("#808080");
    expect(colorScaleAt(["#ff0000", "#ffff00", "#00ff00"], 0.5)).toBe("#ffff00");
  });
});

describe("computeStats", () => {
  it("computes min/max/mean and counts", () => {
    const s = computeStats([1, 2, 3], ["a", "a", "b"]);
    expect(s.min).toBe(1);
    expect(s.max).toBe(3);
    expect(s.mean).toBe(2);
    expect(s.counts.get("a")).toBe(2);
  });
});

describe("conditional formatting rules", () => {
  it("color scale maps min→max to interpolated backgrounds", () => {
    const s = col([0, 5, 10]);
    s.addCfRule({
      kind: "colorScale",
      range: { r0: 0, c0: 0, r1: 2, c1: 0 },
      colors: ["#000000", "#ffffff"],
    });
    expect(s.effectiveStyleAt(0, 0)?.background).toBe("#000000");
    expect(s.effectiveStyleAt(1, 0)?.background).toBe("#808080");
    expect(s.effectiveStyleAt(2, 0)?.background).toBe("#ffffff");
  });

  it("data bars expose a fraction within the range", () => {
    const s = col([0, 5, 10]);
    s.addCfRule({ kind: "dataBar", range: { r0: 0, c0: 0, r1: 2, c1: 0 }, color: "#638ec6" });
    expect(s.conditionalDecorationAt(1, 0)?.dataBar?.fraction).toBeCloseTo(0.5, 6);
  });

  it("icon sets bucket by value", () => {
    const s = col([0, 5, 10]);
    s.addCfRule({ kind: "iconSet", range: { r0: 0, c0: 0, r1: 2, c1: 0 }, set: "3arrows" });
    expect(s.conditionalDecorationAt(0, 0)?.icon).toBe("↓");
    expect(s.conditionalDecorationAt(2, 0)?.icon).toBe("↑");
  });

  it("top-N highlights the largest values", () => {
    const s = col([1, 9, 5]);
    s.addCfRule({
      kind: "top",
      range: { r0: 0, c0: 0, r1: 2, c1: 0 },
      n: 1,
      style: { background: "#ffd0d0" },
    });
    expect(s.effectiveStyleAt(1, 0)?.background).toBe("#ffd0d0");
    expect(s.effectiveStyleAt(0, 0)).toBeUndefined();
  });

  it("formula rules evaluate relative to the range origin", () => {
    const s = col([2, 5, 8]);
    s.addCfRule({
      kind: "formula",
      range: { r0: 0, c0: 0, r1: 2, c1: 0 },
      formula: "=A1>3",
      style: { background: "#d0ffd0" },
    });
    expect(s.effectiveStyleAt(0, 0)).toBeUndefined();
    expect(s.effectiveStyleAt(1, 0)?.background).toBe("#d0ffd0");
    expect(s.effectiveStyleAt(2, 0)?.background).toBe("#d0ffd0");
  });

  it("stopIfTrue halts lower-priority rules", () => {
    const s = col([10]);
    s.addCfRule({
      kind: "cellIs",
      range: { r0: 0, c0: 0, r1: 0, c1: 0 },
      test: { op: ">", value: 5 },
      style: { bold: true },
      stopIfTrue: true,
    });
    s.addCfRule({
      kind: "cellIs",
      range: { r0: 0, c0: 0, r1: 0, c1: 0 },
      test: { op: ">", value: 1 },
      style: { background: "#eee" },
    });
    const eff = s.effectiveStyleAt(0, 0);
    expect(eff?.bold).toBe(true);
    expect(eff?.background).toBeUndefined();
  });
});
