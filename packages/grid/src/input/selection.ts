export interface Selection {
  row: number;
  col: number;
  anchorRow: number;
  anchorCol: number;
}

export interface SelRect {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

const clamp = (v: number, max: number): number => (v < 0 ? 0 : v > max ? max : v);

export function selectionRect(s: Selection): SelRect {
  return {
    r0: Math.min(s.row, s.anchorRow),
    c0: Math.min(s.col, s.anchorCol),
    r1: Math.max(s.row, s.anchorRow),
    c1: Math.max(s.col, s.anchorCol),
  };
}

export function setActiveCell(row: number, col: number): Selection {
  return { row, col, anchorRow: row, anchorCol: col };
}

export function moveActive(
  s: Selection,
  dRow: number,
  dCol: number,
  maxRow: number,
  maxCol: number,
): Selection {
  const row = clamp(s.row + dRow, maxRow);
  const col = clamp(s.col + dCol, maxCol);
  return { row, col, anchorRow: row, anchorCol: col };
}

export function extendActive(
  s: Selection,
  dRow: number,
  dCol: number,
  maxRow: number,
  maxCol: number,
): Selection {
  return {
    row: clamp(s.row + dRow, maxRow),
    col: clamp(s.col + dCol, maxCol),
    anchorRow: s.anchorRow,
    anchorCol: s.anchorCol,
  };
}

export function selectTo(
  s: Selection,
  row: number,
  col: number,
  maxRow: number,
  maxCol: number,
): Selection {
  return {
    row: clamp(row, maxRow),
    col: clamp(col, maxCol),
    anchorRow: s.anchorRow,
    anchorCol: s.anchorCol,
  };
}
