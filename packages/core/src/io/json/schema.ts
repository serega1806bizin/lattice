import type { CellId } from "../../contracts";
import type { CfRule } from "../../model/conditional";
import type { NameTarget } from "../../model/named-ranges";
import type { CellStyle } from "../../model/style-table";
import type { ValidationEntry } from "../../model/validation";

export interface SerializedSheet {
  id: number;
  name: string;
  rowCount: number;
  colCount: number;
  rowHeight: number;
  colWidth: number;
  cells: Array<[CellId, string]>;
  rowOverrides?: Array<[number, number]>;
  colOverrides?: Array<[number, number]>;

  styles?: Array<[CellId, CellStyle]>;
  numberFormats?: Array<[CellId, string]>;
  conditionalRules?: CfRule[];
  validations?: ValidationEntry[];
  merges?: NameTarget[];
  comments?: Array<[CellId, string]>;
}

export interface SerializedWorkbook {
  version: number;
  sheets: SerializedSheet[];
}

export const CURRENT_VERSION = 2;

function isInt(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v);
}

function validateSheet(s: unknown, i: number): void {
  if (!s || typeof s !== "object") throw new Error(`sheet ${i} is not an object`);
  const sheet = s as Partial<SerializedSheet>;
  if (typeof sheet.name !== "string") throw new Error(`sheet ${i} has no name`);
  if (!isInt(sheet.id) || sheet.id < 0) throw new Error(`sheet ${i} has an invalid id`);
  if (!isInt(sheet.rowCount) || sheet.rowCount < 1)
    throw new Error(`sheet ${i} has invalid rowCount`);
  if (!isInt(sheet.colCount) || sheet.colCount < 1)
    throw new Error(`sheet ${i} has invalid colCount`);
  if (!Array.isArray(sheet.cells)) throw new Error(`sheet ${i} has no cells array`);
  for (const cell of sheet.cells) {
    if (
      !Array.isArray(cell) ||
      cell.length !== 2 ||
      !isInt(cell[0]) ||
      typeof cell[1] !== "string"
    ) {
      throw new Error(`sheet ${i} has a malformed cell entry`);
    }
  }
}

export function migrate(raw: unknown): SerializedWorkbook {
  if (!raw || typeof raw !== "object") throw new Error("invalid workbook document");
  const data = raw as Partial<SerializedWorkbook>;
  if (!isInt(data.version) || data.version < 1)
    throw new Error("workbook document has no valid version");
  if (data.version > CURRENT_VERSION) {
    throw new Error(
      `workbook version ${data.version} is newer than supported (${CURRENT_VERSION})`,
    );
  }
  if (!Array.isArray(data.sheets)) throw new Error("workbook document is missing sheets");
  data.sheets.forEach(validateSheet);
  return data as SerializedWorkbook;
}
