import { encodeCellId } from "@lattice/core";
import type { CellDelta, CellId, SerializableValue, SheetId } from "@lattice/core";
import type { FromWorker, Port, ToWorker, WorkbookOp } from "./protocol";

export class WorkbookProxy {
  private readonly mirror = new Map<SheetId, Map<CellId, SerializableValue>>();
  private readonly pending = new Map<number, () => void>();
  private seq = 0;
  private changeCb: ((sheetId: SheetId) => void) | null = null;

  constructor(private readonly port: Port) {
    port.onMessage((m) => this.receive(m as FromWorker));
  }

  onChange(cb: (sheetId: SheetId) => void): void {
    this.changeCb = cb;
  }

  setCell(sheetId: SheetId, row: number, col: number, raw: string): void {
    this.op({ kind: "set", sheetId, row, col, raw });
  }
  insertRows(sheetId: SheetId, index: number, count = 1): void {
    this.op({ kind: "insertRows", sheetId, index, count });
  }
  deleteRows(sheetId: SheetId, index: number, count = 1): void {
    this.op({ kind: "deleteRows", sheetId, index, count });
  }
  insertCols(sheetId: SheetId, index: number, count = 1): void {
    this.op({ kind: "insertCols", sheetId, index, count });
  }
  deleteCols(sheetId: SheetId, index: number, count = 1): void {
    this.op({ kind: "deleteCols", sheetId, index, count });
  }

  getValue(sheetId: SheetId, row: number, col: number): SerializableValue {
    return this.mirror.get(sheetId)?.get(encodeCellId(row, col)) ?? null;
  }

  fetch(sheetId: SheetId, ids: CellId[]): Promise<void> {
    const seq = ++this.seq;

    const done = new Promise<void>((resolve) => this.pending.set(seq, resolve));
    this.port.postMessage({ t: "getValues", seq, sheetId, ids } satisfies ToWorker);
    return done;
  }

  private op(op: WorkbookOp): void {
    this.port.postMessage({ t: "op", seq: ++this.seq, op } satisfies ToWorker);
  }

  private receive(msg: FromWorker): void {
    if (msg.t === "delta") {
      this.applyEntries(msg.changed);
      this.changeCb?.(msg.sheetId);
    } else {
      this.applyEntries(msg.entries);
      this.pending.get(msg.seq)?.();
      this.pending.delete(msg.seq);
    }
  }

  private applyEntries(entries: CellDelta[]): void {
    for (const e of entries) {
      let m = this.mirror.get(e.sheetId);
      if (!m) {
        m = new Map();
        this.mirror.set(e.sheetId, m);
      }
      m.set(e.id, e.value);
    }
  }
}
