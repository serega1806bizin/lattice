import { describe, expect, it } from "vitest";
import {
  extendActive,
  moveActive,
  selectionRect,
  selectTo,
  setActiveCell,
} from "../src/input/selection";

describe("selection model", () => {
  it("collapses to a single active cell", () => {
    expect(setActiveCell(2, 3)).toEqual({ row: 2, col: 3, anchorRow: 2, anchorCol: 3 });
  });

  it("moveActive clamps to bounds and collapses the anchor", () => {
    const s = setActiveCell(0, 0);
    expect(moveActive(s, -1, -1, 9, 9)).toEqual({ row: 0, col: 0, anchorRow: 0, anchorCol: 0 });
    expect(moveActive(s, 5, 3, 9, 9)).toEqual({ row: 5, col: 3, anchorRow: 5, anchorCol: 3 });
  });

  it("extendActive keeps the anchor and grows the rectangle", () => {
    const e = extendActive(setActiveCell(2, 2), 2, 0, 9, 9);
    expect(e).toEqual({ row: 4, col: 2, anchorRow: 2, anchorCol: 2 });
    expect(selectionRect(e)).toEqual({ r0: 2, c0: 2, r1: 4, c1: 2 });
  });

  it("selectTo normalizes the rectangle regardless of direction", () => {
    const t = selectTo(setActiveCell(5, 5), 1, 2, 9, 9);
    expect(selectionRect(t)).toEqual({ r0: 1, c0: 2, r1: 5, c1: 5 });
  });
});
