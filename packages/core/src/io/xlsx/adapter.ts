import * as XLSX from "xlsx";

export interface XlsxCellIn {
  row: number;
  col: number;
  raw: string;
}
export interface XlsxSheetIn {
  name: string;
  rows: number;
  cols: number;
  cells: XlsxCellIn[];
}

export type XlsxCellType = "n" | "s" | "b" | "e";
export interface XlsxCellOut {
  row: number;
  col: number;
  t: XlsxCellType;
  v: number | string | boolean;
  f?: string;
}
export interface XlsxSheetOut {
  name: string;
  cells: XlsxCellOut[];
}

export function parseXlsx(data: ArrayBuffer | Uint8Array): XlsxSheetIn[] {
  const wb = XLSX.read(data, { type: "array" });
  const sheets: XlsxSheetIn[] = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const ref = ws?.["!ref"];
    if (!ws || !ref) {
      sheets.push({ name, rows: 1, cols: 1, cells: [] });
      continue;
    }
    const range = XLSX.utils.decode_range(ref);
    const cells: XlsxCellIn[] = [];
    for (let r = range.s.r; r <= range.e.r; r++) {
      for (let c = range.s.c; c <= range.e.c; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
        if (!cell) continue;
        let raw: string;
        if (cell.f) raw = `=${cell.f}`;
        else if (cell.t === "n") raw = String(cell.v);
        else if (cell.t === "b") raw = cell.v ? "TRUE" : "FALSE";
        else raw = String(cell.v ?? "");
        if (raw !== "") cells.push({ row: r, col: c, raw });
      }
    }
    sheets.push({ name, rows: range.e.r + 1, cols: range.e.c + 1, cells });
  }
  return sheets;
}

export function buildXlsx(sheets: XlsxSheetOut[]): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws: XLSX.WorkSheet = {};
    let maxR = 0;
    let maxC = 0;
    for (const cell of sheet.cells) {
      const obj: XLSX.CellObject = { t: cell.t, v: cell.v };
      if (cell.f !== undefined) obj.f = cell.f;
      ws[XLSX.utils.encode_cell({ r: cell.row, c: cell.col })] = obj;
      if (cell.row > maxR) maxR = cell.row;
      if (cell.col > maxC) maxC = cell.col;
    }
    ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
    XLSX.utils.book_append_sheet(wb, ws, sheet.name);
  }

  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
}
