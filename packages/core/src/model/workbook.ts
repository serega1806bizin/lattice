import { colOf, isBlank, isError, rowOf } from "../contracts";
import type { Scalar, SheetId } from "../contracts";
import { decodeCsv } from "../io/csv/encoding";
import { detectDelimiter, parseCsv } from "../io/csv/parser";
import { CURRENT_VERSION, migrate, type SerializedWorkbook } from "../io/json/schema";
import { buildXlsx, parseXlsx, type XlsxCellOut } from "../io/xlsx/adapter";
import type { Cell } from "./cell";
import { FormatTable } from "./format-table";
import { NamedRanges, type NameTarget } from "./named-ranges";
import { Sheet } from "./sheet";
import { StyleTable } from "./style-table";

function toXlsxCell(row: number, col: number, cell: Cell): XlsxCellOut | null {
  const f = cell.ast ? cell.raw.slice(1) : undefined;
  const v: Scalar = cell.value;
  let out: XlsxCellOut;
  if (typeof v === "number") out = { row, col, t: "n", v };
  else if (typeof v === "boolean") out = { row, col, t: "b", v };
  else if (isError(v)) out = { row, col, t: "s", v: v.code };
  else if (isBlank(v)) {
    if (f === undefined) return null;
    out = { row, col, t: "s", v: "" };
  } else out = { row, col, t: "s", v };
  if (f !== undefined) out.f = f;
  return out;
}

export interface AddSheetOptions {
  rows?: number;
  cols?: number;
  rowHeight?: number;
  colWidth?: number;
}

export interface CsvImportOptions {
  delimiter?: string;
  sheetName?: string;
}

export class Workbook {
  readonly styles = new StyleTable();
  readonly numberFormats = new FormatTable();
  readonly names = new NamedRanges();
  private readonly sheets: Sheet[] = [];
  private nextSheetId = 0;
  private recalcing = false;

  defineName(name: string, target: NameTarget): void {
    this.names.define(name, target);
  }

  static create(): Workbook {
    return new Workbook();
  }

  static fromCSV(
    input: string | ArrayBuffer | Uint8Array,
    options: CsvImportOptions = {},
  ): Workbook {
    const text = decodeCsv(input);
    const delimiter = options.delimiter ?? detectDelimiter(text);
    const rows = parseCsv(text, delimiter);
    const wb = new Workbook();
    const sheet = wb.addSheet(options.sheetName ?? "Sheet1");
    sheet.batch(() => {
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r]!;
        for (let c = 0; c < row.length; c++) {
          const field = row[c]!;
          if (field !== "") sheet.set(r, c, field);
        }
      }
    });
    return wb;
  }

  static fromXLSX(data: ArrayBuffer | Uint8Array): Workbook {
    const wb = new Workbook();
    for (const sheetIn of parseXlsx(data)) {
      const sheet = wb.addSheet(sheetIn.name);
      sheet.batch(() => {
        for (const cell of sheetIn.cells) sheet.set(cell.row, cell.col, cell.raw);
      });
    }
    if (wb.sheets.length === 0) wb.addSheet("Sheet1");
    return wb;
  }

  toXLSX(): Uint8Array {
    return buildXlsx(
      this.sheets.map((s) => {
        const cells: XlsxCellOut[] = [];
        s.forEachCell((row, col, cell) => {
          const out = toXlsxCell(row, col, cell);
          if (out) cells.push(out);
        });
        return { name: s.name, cells };
      }),
    );
  }

  static deserialize(input: string | SerializedWorkbook): Workbook {
    const data = migrate(typeof input === "string" ? JSON.parse(input) : input);
    const wb = new Workbook();
    for (const sd of data.sheets) {
      const sheet = wb.add(
        new Sheet({
          id: sd.id,
          name: sd.name,
          rows: sd.rowCount,
          cols: sd.colCount,
          rowHeight: sd.rowHeight ?? 24,
          colWidth: sd.colWidth ?? 100,
          styles: wb.styles,
          formats: wb.numberFormats,
          names: wb.names,
          sheets: (n) => wb.getSheetByName(n),
        }),
      );
      if (sd.rowOverrides)
        for (const [i, size] of sd.rowOverrides) sheet.rowHeights.setSize(i, size);
      if (sd.colOverrides)
        for (const [i, size] of sd.colOverrides) sheet.colWidths.setSize(i, size);
      sheet.batch(() => {
        for (const [id, raw] of sd.cells) sheet.set(rowOf(id), colOf(id), raw);
      });

      if (sd.styles)
        for (const [id, style] of sd.styles) sheet.setStyle(rowOf(id), colOf(id), style);
      if (sd.numberFormats)
        for (const [id, fmt] of sd.numberFormats) sheet.setNumberFormat(rowOf(id), colOf(id), fmt);
      if (sd.conditionalRules) for (const rule of sd.conditionalRules) sheet.addCfRule(rule);
      if (sd.validations) for (const v of sd.validations) sheet.setValidation(v.range, v.rule);
      if (sd.merges) for (const m of sd.merges) sheet.mergeCells(m);
      if (sd.comments)
        for (const [id, text] of sd.comments) sheet.setComment(rowOf(id), colOf(id), text);
    }
    return wb;
  }

  addSheet(name: string, options: AddSheetOptions = {}): Sheet {
    return this.add(
      new Sheet({
        id: this.nextSheetId,
        name,
        styles: this.styles,
        formats: this.numberFormats,
        names: this.names,
        sheets: (n) => this.getSheetByName(n),
        ...options,
      }),
    );
  }

  private add(sheet: Sheet): Sheet {
    this.sheets.push(sheet);
    if (sheet.id >= this.nextSheetId) this.nextSheetId = sheet.id + 1;

    sheet.onRecalc(() => this.onSheetRecalc(sheet));
    return sheet;
  }

  private onSheetRecalc(source: Sheet): void {
    if (this.recalcing) return;
    this.recalcing = true;
    try {
      for (const s of this.sheets) {
        if (s !== source && s.hasCrossSheetRefs) s.recalcCrossSheet();
      }
    } finally {
      this.recalcing = false;
    }
  }

  getSheet(id: SheetId): Sheet | undefined {
    return this.sheets.find((s) => s.id === id);
  }

  getSheetByName(name: string): Sheet | undefined {
    const lower = name.toLowerCase();
    return this.sheets.find((s) => s.name.toLowerCase() === lower);
  }

  toCSV(id: SheetId, options: { delimiter?: string } = {}): string {
    const sheet = this.getSheet(id);
    if (!sheet) throw new Error(`sheet ${id} not found`);
    return sheet.toCSV(options);
  }

  serialize(): SerializedWorkbook {
    return {
      version: CURRENT_VERSION,
      sheets: this.sheets.map((s) => {
        const styles = s.exportStyles();
        const numberFormats = s.exportNumberFormats();
        const conditionalRules = s.listConditionalRules();
        const validations = s.listValidations();
        const merges = s.listMerges();
        const comments = s.listComments();
        return {
          id: s.id,
          name: s.name,
          rowCount: s.rowCount,
          colCount: s.colCount,
          rowHeight: s.rowHeights.defaultSize,
          colWidth: s.colWidths.defaultSize,
          cells: s.exportCells(),
          rowOverrides: s.rowHeights.overrideEntries(),
          colOverrides: s.colWidths.overrideEntries(),
          ...(styles.length ? { styles } : {}),
          ...(numberFormats.length ? { numberFormats } : {}),
          ...(conditionalRules.length ? { conditionalRules: [...conditionalRules] } : {}),
          ...(validations.length ? { validations: [...validations] } : {}),
          ...(merges.length ? { merges: [...merges] } : {}),
          ...(comments.length ? { comments } : {}),
        };
      }),
    };
  }

  get sheetCount(): number {
    return this.sheets.length;
  }

  listSheets(): readonly Sheet[] {
    return this.sheets;
  }
}
