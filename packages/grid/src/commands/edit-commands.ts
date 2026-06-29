import { FormulaError, translateFormula, type CellStyle, type Sheet } from "@lattice/core";
import type { SelRect } from "../input/selection";
import { compositeCommand, type Command } from "./command-bus";

export function setStyleCommand(sheet: Sheet, row: number, col: number, style: CellStyle): Command {
  const old = sheet.styleAt(row, col);
  return {
    label: "style",
    do: () => sheet.setStyle(row, col, style),
    undo: () => sheet.setStyle(row, col, old),
  };
}

export function setNumberFormatCommand(
  sheet: Sheet,
  row: number,
  col: number,
  format: string,
): Command {
  const old = sheet.numberFormatAt(row, col);
  return {
    label: "number format",
    do: () => sheet.setNumberFormat(row, col, format),
    undo: () => sheet.setNumberFormat(row, col, old),
  };
}

function shiftRaw(raw: string, dRow: number, dCol: number): string {
  if (!raw.startsWith("=")) return raw;
  try {
    return translateFormula(raw, dRow, dCol);
  } catch (e) {
    if (e instanceof FormulaError) return raw;
    throw e;
  }
}

export function setCellCommand(sheet: Sheet, row: number, col: number, raw: string): Command {
  const oldRaw = sheet.get(row, col)?.raw ?? "";
  return {
    label: "edit cell",
    do: () => {
      sheet.set(row, col, raw);
    },
    undo: () => {
      sheet.set(row, col, oldRaw);
    },
  };
}

export function clearRangeCommand(sheet: Sheet, rect: SelRect): Command {
  const commands: Command[] = [];
  for (let r = rect.r0; r <= rect.r1; r++) {
    for (let c = rect.c0; c <= rect.c1; c++) {
      if (sheet.get(r, c)) commands.push(setCellCommand(sheet, r, c, ""));
    }
  }
  return compositeCommand("clear", commands);
}

export function pasteCommand(
  sheet: Sheet,
  rows: string[][],
  src: SelRect,
  targetRow: number,
  targetCol: number,
  maxRow: number,
  maxCol: number,
): Command {
  const dRow = targetRow - src.r0;
  const dCol = targetCol - src.c0;
  const commands: Command[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    for (let j = 0; j < row.length; j++) {
      const tr = targetRow + i;
      const tc = targetCol + j;
      if (tr > maxRow || tc > maxCol) continue;
      commands.push(setCellCommand(sheet, tr, tc, shiftRaw(row[j]!, dRow, dCol)));
    }
  }
  return compositeCommand("paste", commands);
}

export function structuralCommand(sheet: Sheet, label: string, apply: () => void): Command {
  let before: Array<[number, string]> | null = null;
  return {
    label,
    do: () => {
      before = sheet.snapshot();
      apply();
    },
    undo: () => {
      if (before) sheet.loadCells(before);
    },
  };
}

export function fillCommand(sheet: Sheet, rect: SelRect, dir: "down" | "right"): Command {
  const commands: Command[] = [];
  if (dir === "down") {
    for (let c = rect.c0; c <= rect.c1; c++) {
      const src = sheet.get(rect.r0, c)?.raw ?? "";
      for (let r = rect.r0 + 1; r <= rect.r1; r++) {
        commands.push(setCellCommand(sheet, r, c, shiftRaw(src, r - rect.r0, 0)));
      }
    }
  } else {
    for (let r = rect.r0; r <= rect.r1; r++) {
      const src = sheet.get(r, rect.c0)?.raw ?? "";
      for (let c = rect.c0 + 1; c <= rect.c1; c++) {
        commands.push(setCellCommand(sheet, r, c, shiftRaw(src, 0, c - rect.c0)));
      }
    }
  }
  return compositeCommand(`fill ${dir}`, commands);
}
