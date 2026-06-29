import { SparseDims } from "@lattice/core";
import { describe, expect, it } from "vitest";
import { cellScreenStart, computeWindow, indexAtScreen } from "../src/render/viewport";

describe("computeWindow", () => {
  it("finds the visible window with overscan and sub-pixel offset", () => {
    const cols = new SparseDims(100, 100);
    const rows = new SparseDims(1000, 20);
    const win = computeWindow(250, 130, 300, 100, cols, rows, 1);

    expect(win.firstCol).toBe(1);
    expect(win.lastCol).toBe(6);
    expect(win.offsetX).toBe(-150);

    expect(win.firstRow).toBe(5);
    expect(win.lastRow).toBe(12);
    expect(win.offsetY).toBe(-30);
  });

  it("clamps to the grid bounds", () => {
    const cols = new SparseDims(5, 100);
    const rows = new SparseDims(5, 20);
    const win = computeWindow(0, 0, 10_000, 10_000, cols, rows, 1);
    expect(win).toMatchObject({ firstCol: 0, lastCol: 4, firstRow: 0, lastRow: 4 });
  });
});

describe("frozen-pane coordinates", () => {
  const dims = new SparseDims(100, 20);
  it("cellScreenStart keeps frozen items fixed and scrolls the rest", () => {
    expect(cellScreenStart(0, dims, 2, 100, 48)).toBe(48);
    expect(cellScreenStart(1, dims, 2, 100, 48)).toBe(68);
    expect(cellScreenStart(7, dims, 2, 100, 48)).toBe(88);
  });
  it("indexAtScreen inverts cellScreenStart across the freeze line", () => {
    expect(indexAtScreen(48, dims, 2, 100, 48)).toBe(0);
    expect(indexAtScreen(60, dims, 2, 100, 48)).toBe(0);
    expect(indexAtScreen(88, dims, 2, 100, 48)).toBe(7);
  });
});
