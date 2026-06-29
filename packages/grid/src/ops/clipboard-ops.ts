import type { CellStyle, Scalar, Sheet } from "@lattice/core";
import type { Command } from "../commands/command-bus";
import {
  clearRangeCommand,
  setCellCommand,
  setNumberFormatCommand,
  setStyleCommand,
} from "../commands/edit-commands";
import type { SelRect } from "../input/selection";
import { scalarToRaw } from "./raw";

export interface Clipboard {
  rect: SelRect;
  rows: string[][];
  values: Scalar[][];
  styles: (CellStyle | undefined)[][];
  fmts: string[][];
  cut: boolean;
}

export type PasteMode = "values" | "formulas" | "formats" | "transpose";

export function copySnapshot(
  sheet: Sheet,
  rect: SelRect,
  cut: boolean,
): { clip: Clipboard; tsv: string } {
  const rows: string[][] = [];
  const values: Scalar[][] = [];
  const styles: (CellStyle | undefined)[][] = [];
  const fmts: string[][] = [];
  for (let r = rect.r0; r <= rect.r1; r++) {
    const rawRow: string[] = [];
    const valRow: Scalar[] = [];
    const styleRow: (CellStyle | undefined)[] = [];
    const fmtRow: string[] = [];
    for (let c = rect.c0; c <= rect.c1; c++) {
      rawRow.push(sheet.get(r, c)?.raw ?? "");
      valRow.push(sheet.getValue(r, c));
      styleRow.push(sheet.styleAt(r, c));
      fmtRow.push(sheet.numberFormatAt(r, c));
    }
    rows.push(rawRow);
    values.push(valRow);
    styles.push(styleRow);
    fmts.push(fmtRow);
  }
  const tsv = rows.map((row) => row.join("\t")).join("\n");
  return { clip: { rect, rows, values, styles, fmts, cut }, tsv };
}

export function cutMoveCommands(
  sheet: Sheet,
  clip: Clipboard,
  row: number,
  col: number,
  maxRow: number,
  maxCol: number,
): Command[] {
  const cmds: Command[] = [];
  for (let r = 0; r < clip.rows.length; r++) {
    const line = clip.rows[r]!;
    for (let c = 0; c < line.length; c++) {
      const tr = row + r;
      const tc = col + c;
      if (tr <= maxRow && tc <= maxCol) cmds.push(setCellCommand(sheet, tr, tc, line[c]!));
    }
  }
  cmds.push(clearRangeCommand(sheet, clip.rect));
  return cmds;
}

export function pasteSpecialCommands(
  sheet: Sheet,
  clip: Clipboard,
  row: number,
  col: number,
  mode: Exclude<PasteMode, "formulas">,
  maxRow: number,
  maxCol: number,
): Command[] {
  const { rows, values, styles, fmts } = clip;
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const cmds: Command[] = [];
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const tr = mode === "transpose" ? row + c : row + r;
      const tc = mode === "transpose" ? col + r : col + c;
      if (tr > maxRow || tc > maxCol) continue;
      if (mode === "transpose") {
        cmds.push(setCellCommand(sheet, tr, tc, rows[r]![c]!));
      } else if (mode === "values") {
        cmds.push(setCellCommand(sheet, tr, tc, scalarToRaw(values[r]![c]!)));
      } else {
        cmds.push(setStyleCommand(sheet, tr, tc, { ...styles[r]![c] }));
        cmds.push(setNumberFormatCommand(sheet, tr, tc, fmts[r]![c]!));
      }
    }
  }
  return cmds;
}
