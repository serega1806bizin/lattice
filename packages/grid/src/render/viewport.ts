import type { SparseDims } from "@lattice/core";

export interface VisibleWindow {
  firstRow: number;
  lastRow: number;
  firstCol: number;
  lastCol: number;

  offsetX: number;

  offsetY: number;
}

export function computeWindow(
  scrollX: number,
  scrollY: number,
  bodyWidth: number,
  bodyHeight: number,
  cols: SparseDims,
  rows: SparseDims,
  overscan = 1,
): VisibleWindow {
  const firstCol = Math.max(0, cols.indexAt(scrollX) - overscan);
  const firstRow = Math.max(0, rows.indexAt(scrollY) - overscan);
  const lastCol = Math.min(cols.count - 1, cols.indexAt(scrollX + bodyWidth) + overscan);
  const lastRow = Math.min(rows.count - 1, rows.indexAt(scrollY + bodyHeight) + overscan);
  return {
    firstRow,
    lastRow,
    firstCol,
    lastCol,
    offsetX: cols.offsetOf(firstCol) - scrollX,
    offsetY: rows.offsetOf(firstRow) - scrollY,
  };
}

export function cellScreenStart(
  index: number,
  dims: SparseDims,
  frozenCount: number,
  scroll: number,
  header: number,
): number {
  return header + dims.offsetOf(index) - (index < frozenCount ? 0 : scroll);
}

export function indexAtScreen(
  pixel: number,
  dims: SparseDims,
  frozenCount: number,
  scroll: number,
  header: number,
): number {
  const local = pixel - header;
  const frozenSize = dims.offsetOf(frozenCount);
  return local < frozenSize ? dims.indexAt(local) : dims.indexAt(local + scroll);
}
