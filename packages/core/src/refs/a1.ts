import { columnIndex, columnName } from "../column-name";
import { MAX_ROW } from "../contracts";
import type { RawCellRef } from "../contracts";

const CELL_RE = /^(\$?)([A-Za-z]{1,3})(\$?)([0-9]+)$/;

export function parseA1(text: string): RawCellRef | null {
  const m = CELL_RE.exec(text);
  if (!m) return null;
  const col = columnIndex(m[2]!);
  if (col === null) return null;
  const row = Number(m[4]) - 1;
  if (row < 0 || row > MAX_ROW) return null;
  return { col, row, absCol: m[1] === "$", absRow: m[3] === "$" };
}

export function formatA1Cell(row: number, col: number, absRow = false, absCol = false): string {
  return `${absCol ? "$" : ""}${columnName(col)}${absRow ? "$" : ""}${row + 1}`;
}

export function formatA1Range(r0: number, c0: number, r1: number, c1: number): string {
  const a = formatA1Cell(r0, c0);
  if (r0 === r1 && c0 === c1) return a;
  return `${a}:${formatA1Cell(r1, c1)}`;
}

function nextAnchor(absRow: boolean, absCol: boolean): { absRow: boolean; absCol: boolean } {
  if (!absRow && !absCol) return { absRow: true, absCol: true };
  if (absRow && absCol) return { absRow: true, absCol: false };
  if (absRow && !absCol) return { absRow: false, absCol: true };
  return { absRow: false, absCol: false }; // $A1 → A1
}

export function cycleAbsolute(refText: string): string {
  const parts = refText.split(":");
  const parsed = parts.map((p) => parseA1(p));
  if (parsed.some((p) => p === null)) return refText;
  const first = parsed[0]!;
  const { absRow, absCol } = nextAnchor(first.absRow, first.absCol);
  return parsed.map((p) => formatA1Cell(p!.row, p!.col, absRow, absCol)).join(":");
}
