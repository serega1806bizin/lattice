import { describe, expect, it } from "vitest";
import { encodeCellId } from "../src/contracts";
import { DependencyGraph } from "../src/graph/dep-graph";
import { extractDeps } from "../src/graph/extract-deps";
import { RangeDependencyIndex } from "../src/graph/range-index";
import { parseFormula } from "../src/formula/parser";

describe("RangeDependencyIndex", () => {
  it("does not explode on a huge range and answers containment via buckets", () => {
    const idx = new RangeDependencyIndex();
    const dependent = encodeCellId(0, 5);
    idx.register({ r0: 0, c0: 0, r1: 99_999, c1: 0 }, dependent);
    expect(idx.size).toBe(1);

    const hits: number[] = [];
    idx.queryCell(50_000, 0, (d) => hits.push(d));
    expect(hits).toEqual([dependent]);

    const miss: number[] = [];
    idx.queryCell(50_000, 1, (d) => miss.push(d));
    expect(miss).toEqual([]);
  });

  it("unregisters cleanly", () => {
    const idx = new RangeDependencyIndex();
    const id = idx.register({ r0: 0, c0: 0, r1: 10, c1: 10 }, 42);
    idx.unregister(id);
    expect(idx.size).toBe(0);
    const hits: number[] = [];
    idx.queryCell(5, 5, (d) => hits.push(d));
    expect(hits).toEqual([]);
  });
});

describe("extractDeps", () => {
  it("collects point cells and range rectangles", () => {
    const deps = extractDeps(parseFormula("=A1 + SUM(B2:C4) * D1"));
    expect(deps.cells).toContain(encodeCellId(0, 0));
    expect(deps.cells).toContain(encodeCellId(0, 3));
    expect(deps.ranges).toEqual([{ r0: 1, c0: 1, r1: 3, c1: 2 }]);
    expect(deps.hasName).toBe(false);
  });
  it("flags named references", () => {
    expect(extractDeps(parseFormula("=Revenue*2")).hasName).toBe(true);
  });
});

describe("DependencyGraph", () => {
  it("tracks point dependents and diffs edges on re-point", () => {
    const g = new DependencyGraph();
    const a1 = encodeCellId(0, 0);
    const b1 = encodeCellId(0, 1);
    const c1 = encodeCellId(0, 2);

    g.setDependencies(c1, { cells: [a1], ranges: [], hasName: false, hasCrossSheet: false });
    let deps: number[] = [];
    g.collectDependents(a1, (d) => deps.push(d));
    expect(deps).toEqual([c1]);

    g.setDependencies(c1, { cells: [b1], ranges: [], hasName: false, hasCrossSheet: false });
    deps = [];
    g.collectDependents(a1, (d) => deps.push(d));
    expect(deps).toEqual([]);
    deps = [];
    g.collectDependents(b1, (d) => deps.push(d));
    expect(deps).toEqual([c1]);
  });
});
