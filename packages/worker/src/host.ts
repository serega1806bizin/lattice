import { colOf, encodeCellId, rowOf, toSerializable, valueType } from "@lattice/core";
import type { CellDelta, CellId, RecalcResult, SheetId, Workbook } from "@lattice/core";
import type { FromWorker, Port, ToWorker, WorkbookOp } from "./protocol";

const NO_RESULT: RecalcResult = { changed: [], cyclic: [], evaluated: 0 };

export class WorkbookHost {
  constructor(
    private readonly workbook: Workbook,
    private readonly port: Port,
  ) {
    port.onMessage((m) => this.handle(m as ToWorker));
  }

  private handle(msg: ToWorker): void {
    if (msg.t === "op") {
      const sheetId = msg.op.sheetId;
      const result = this.apply(msg.op);

      const ids = new Set<CellId>(result.changed);
      if (msg.op.kind === "set") ids.add(encodeCellId(msg.op.row, msg.op.col));
      this.port.postMessage({
        t: "delta",
        sheetId,
        changed: [...ids].map((id) => this.delta(sheetId, id)),
        cyclic: result.cyclic.map((id) => ({ sheetId, id })),
      } satisfies FromWorker);
    } else if (msg.t === "getValues") {
      this.port.postMessage({
        t: "values",
        seq: msg.seq,
        entries: msg.ids.map((id) => this.delta(msg.sheetId, id)),
      } satisfies FromWorker);
    }
  }

  private apply(op: WorkbookOp): RecalcResult {
    const sheet = this.workbook.getSheet(op.sheetId);
    if (!sheet) return NO_RESULT;
    switch (op.kind) {
      case "set":
        return sheet.set(op.row, op.col, op.raw);
      case "insertRows":
        return sheet.insertRows(op.index, op.count);
      case "deleteRows":
        return sheet.deleteRows(op.index, op.count);
      case "insertCols":
        return sheet.insertCols(op.index, op.count);
      case "deleteCols":
        return sheet.deleteCols(op.index, op.count);
    }
  }

  private delta(sheetId: SheetId, id: CellId): CellDelta {
    const sheet = this.workbook.getSheet(sheetId);
    const value = sheet ? sheet.getValue(rowOf(id), colOf(id)) : null;
    return value === null
      ? { sheetId, id, value: null, type: 0 }
      : { sheetId, id, value: toSerializable(value), type: valueType(value) };
  }
}
