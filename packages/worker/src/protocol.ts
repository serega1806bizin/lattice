import type { CellDelta, CellId, SheetId } from "@lattice/core";

export type WorkbookOp =
  | { kind: "set"; sheetId: SheetId; row: number; col: number; raw: string }
  | { kind: "insertRows"; sheetId: SheetId; index: number; count: number }
  | { kind: "deleteRows"; sheetId: SheetId; index: number; count: number }
  | { kind: "insertCols"; sheetId: SheetId; index: number; count: number }
  | { kind: "deleteCols"; sheetId: SheetId; index: number; count: number };

export type ToWorker =
  | { t: "op"; seq: number; op: WorkbookOp }
  | { t: "getValues"; seq: number; sheetId: SheetId; ids: CellId[] };

export type FromWorker =
  | {
      t: "delta";
      sheetId: SheetId;
      changed: CellDelta[];
      cyclic: Array<{ sheetId: SheetId; id: CellId }>;
    }
  | { t: "values"; seq: number; entries: CellDelta[] };

export interface Port {
  postMessage(message: unknown): void;
  onMessage(handler: (message: unknown) => void): void;
}
