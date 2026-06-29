import type { Scalar, Sheet } from "@lattice/core";
import { detectSeries, formatA1Cell, translateFormula } from "@lattice/core";
import type { Command } from "../commands/command-bus";
import { setCellCommand } from "../commands/edit-commands";
import { scalarToRaw } from "./raw";

export function autoSumFormula(sheet: Sheet, row: number, col: number): string | null {
  let r = row - 1;
  while (r >= 0 && typeof sheet.getValue(r, col) === "number") r -= 1;
  if (r < row - 1) return `=SUM(${formatA1Cell(r + 1, col)}:${formatA1Cell(row - 1, col)})`;
  let c = col - 1;
  while (c >= 0 && typeof sheet.getValue(row, c) === "number") c -= 1;
  if (c < col - 1) return `=SUM(${formatA1Cell(row, c + 1)}:${formatA1Cell(row, col - 1)})`;
  return null;
}

export function fillLineCommands(
  sheet: Sheet,
  fixed: number,
  lo: number,
  hi: number,
  extra: number,
  dir: "down" | "right",
  maxRow: number,
  maxCol: number,
): Command[] {
  const cell = (i: number): { raw: string; value: Scalar } => {
    const row = dir === "down" ? i : fixed;
    const col = dir === "down" ? fixed : i;
    return { raw: sheet.get(row, col)?.raw ?? "", value: sheet.getValue(row, col) };
  };
  const seed = [];
  for (let i = lo; i <= hi; i++) seed.push(cell(i));
  const len = seed.length;
  const allLiteral = seed.every((s) => s.raw === "" || !s.raw.startsWith("="));
  const series = allLiteral
    ? detectSeries(
        seed.map((s) => s.value),
        extra,
      )
    : null;
  const cmds: Command[] = [];
  for (let k = 0; k < extra; k++) {
    const targetIndex = hi + 1 + k;
    const row = dir === "down" ? targetIndex : fixed;
    const col = dir === "down" ? fixed : targetIndex;
    if (row > maxRow || col > maxCol) break;
    let raw: string;
    if (series) {
      raw = scalarToRaw(series[k]!);
    } else {
      const src = seed[k % len]!;
      const dRow = dir === "down" ? targetIndex - (lo + (k % len)) : 0;
      const dCol = dir === "right" ? targetIndex - (lo + (k % len)) : 0;
      raw = src.raw.startsWith("=") ? translateFormula(src.raw, dRow, dCol) : src.raw;
    }
    cmds.push(setCellCommand(sheet, row, col, raw));
  }
  return cmds;
}
