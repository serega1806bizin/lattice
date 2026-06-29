import { describe, expect, it } from "vitest";
import { MIN_DIM_SIZE, SparseDims } from "../src/index";

describe("SparseDims", () => {
  it("uses the arithmetic fast path with no overrides", () => {
    const d = new SparseDims(1_000_000, 24);
    expect(d.totalSize()).toBe(24_000_000);
    expect(d.offsetOf(0)).toBe(0);
    expect(d.offsetOf(10)).toBe(240);
    expect(d.indexAt(0)).toBe(0);
    expect(d.indexAt(241)).toBe(10);
    expect(d.indexAt(24_000_000)).toBe(999_999);
  });

  it("materializes a Fenwick on first resize and stays exact", () => {
    const d = new SparseDims(100, 20);
    d.setSize(2, 60);
    d.setSize(5, 8);
    expect(d.size(2)).toBe(60);
    expect(d.size(5)).toBe(8);
    expect(d.size(0)).toBe(20);

    expect(d.offsetOf(2)).toBe(40);
    expect(d.offsetOf(3)).toBe(100);
    expect(d.offsetOf(5)).toBe(140);
    expect(d.offsetOf(6)).toBe(148);
  });

  it("keeps the offset↔index round trip after resizes", () => {
    const d = new SparseDims(50, 20);
    d.setSize(10, 5);
    d.setSize(11, 70);
    d.setSize(0, 33);
    for (let i = 0; i < 50; i++) {
      expect(d.indexAt(d.offsetOf(i))).toBe(i);
    }
  });

  it("clamps resizes to MIN_DIM_SIZE and rounds", () => {
    const d = new SparseDims(10, 20);
    d.setSize(3, 1);
    expect(d.size(3)).toBe(MIN_DIM_SIZE);
    d.setSize(4, 18.6);
    expect(d.size(4)).toBe(19);
  });

  it("rejects out-of-range indices", () => {
    const d = new SparseDims(10, 20);
    expect(() => d.setSize(-1, 30)).toThrow(RangeError);
    expect(() => d.setSize(10, 30)).toThrow(RangeError);
  });
});
