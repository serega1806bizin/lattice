import { describe, expect, it } from "vitest";
import { Fenwick } from "../src/index";

function prefixesAreExact(sizes: number[]): void {
  const f = Fenwick.fromSizes(sizes);
  let acc = 0;
  for (let i = 0; i < sizes.length; i++) {
    expect(f.prefix(i)).toBe(acc);
    acc += sizes[i]!;
  }
  expect(f.prefix(sizes.length)).toBe(acc);
  expect(f.total).toBe(acc);
}

describe("Fenwick", () => {
  it("computes exact prefix sums for uniform and varied sizes", () => {
    prefixesAreExact([10, 10, 10, 10]);
    prefixesAreExact([5, 1, 9, 3, 7, 2]);
    prefixesAreExact([24]);
  });

  it("holds the offset↔index round-trip invariant indexAt(prefix(i)) === i (FIX-8)", () => {
    const sizes = [20, 5, 40, 8, 13, 30, 4, 100];
    const f = Fenwick.fromSizes(sizes);
    for (let i = 0; i < sizes.length; i++) {
      const start = f.prefix(i);
      const end = f.prefix(i + 1);
      expect(f.indexAt(start)).toBe(i);
      expect(f.indexAt(end - 1)).toBe(i);
      expect(f.indexAt(Math.floor((start + end) / 2))).toBe(i);
    }
  });

  it("clamps queries outside the content", () => {
    const f = Fenwick.fromSizes([10, 10, 10]);
    expect(f.indexAt(-100)).toBe(0);
    expect(f.indexAt(0)).toBe(0);
    expect(f.indexAt(30)).toBe(2);
    expect(f.indexAt(1000)).toBe(2);
  });

  it("supports O(log n) point updates that keep prefixes exact", () => {
    const f = Fenwick.fromSizes([10, 10, 10, 10]);
    f.add(1, 15);
    expect(f.prefix(1)).toBe(10);
    expect(f.prefix(2)).toBe(35);
    expect(f.total).toBe(55);
    expect(f.indexAt(10)).toBe(1);
    expect(f.indexAt(34)).toBe(1);
    expect(f.indexAt(35)).toBe(2);
  });

  it("handles power-of-two and off-by-one sizes (bit-lifting edges)", () => {
    for (const n of [1, 2, 3, 7, 8, 15, 16, 17]) {
      const sizes = Array.from({ length: n }, (_, i) => 1 + (i % 5));
      const f = Fenwick.fromSizes(sizes);
      for (let i = 0; i < n; i++) {
        expect(f.indexAt(f.prefix(i))).toBe(i);
      }
    }
  });
});
