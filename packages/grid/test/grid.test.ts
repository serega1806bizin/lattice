import { Workbook } from "@lattice/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Grid } from "../src/index";

function recordingContext(texts: string[]): CanvasRenderingContext2D {
  const noop = (): void => {};
  const target: Record<string, unknown> = {
    measureText: (t: string): TextMetrics => ({ width: t.length * 7 }) as TextMetrics,
    fillText: (t: string): void => {
      texts.push(t);
    },
  };
  return new Proxy(target, {
    get(obj, prop) {
      if (typeof prop === "string" && prop in obj) return obj[prop];
      return noop;
    },
    set(obj, prop, value) {
      if (typeof prop === "string") obj[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

type GetContext = HTMLCanvasElement["getContext"];

function stub(texts: string[] = []): void {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    recordingContext(texts) as unknown as ReturnType<GetContext>,
  );
}

function makeWorkbook(): Workbook {
  const wb = Workbook.create();
  const sheet = wb.addSheet("S", { rows: 1000, cols: 50, rowHeight: 20, colWidth: 60 });
  sheet.set(0, 0, "hello");
  sheet.set(0, 1, "42");
  return wb;
}

function key(target: EventTarget, k: string, opts: KeyboardEventInit = {}): void {
  target.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, ...opts }));
}

describe("Grid (M1/M2)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("mounts and paints headers + visible content", () => {
    const texts: string[] = [];
    stub(texts);
    const container = document.createElement("div");
    document.body.appendChild(container);
    const grid = new Grid(container, makeWorkbook());
    grid.render();

    expect(container.querySelector("canvas")).not.toBeNull();
    expect(texts).toContain("A");
    expect(texts).toContain("1");
    expect(texts).toContain("hello");

    grid.destroy();
    expect(container.querySelector("canvas")).toBeNull();
    container.remove();
  });

  it("maps viewport coordinates to a cell and ignores headers", () => {
    stub();
    const container = document.createElement("div");
    container.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        right: 800,
        bottom: 600,
        width: 800,
        height: 600,
        x: 0,
        y: 0,
      }) as DOMRect;
    document.body.appendChild(container);
    const grid = new Grid(container, makeWorkbook());
    expect(grid.cellAt(118, 49)).toEqual({ row: 1, col: 1 });
    expect(grid.cellAt(10, 10)).toBeNull();
    grid.destroy();
    container.remove();
  });

  it("edits a cell via keyboard and moves down on Enter, with undo/redo", () => {
    stub();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const wb = makeWorkbook();
    const grid = new Grid(container, wb);
    const sheet = wb.getSheet(0)!;

    key(container, "5");
    const input = container.querySelector("input");
    expect(input).not.toBeNull();
    expect(input!.value).toBe("5");

    key(input!, "Enter");
    expect(sheet.getValue(0, 0)).toBe(5);
    expect(grid.getActive()).toEqual({ row: 1, col: 0 });

    grid.undo();
    expect(sheet.getValue(0, 0)).toBe("hello");
    grid.redo();
    expect(sheet.getValue(0, 0)).toBe(5);

    grid.destroy();
    container.remove();
  });

  it("renders with frozen panes and hit-tests the frozen strip", () => {
    stub();
    const container = document.createElement("div");
    container.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        right: 800,
        bottom: 600,
        width: 800,
        height: 600,
        x: 0,
        y: 0,
      }) as DOMRect;
    document.body.appendChild(container);
    const grid = new Grid(container, makeWorkbook(), { frozenRows: 1, frozenCols: 1 });
    grid.render();

    expect(grid.cellAt(60, 30)).toEqual({ row: 0, col: 0 });
    expect(grid.cellAt(60, 49)).toEqual({ row: 1, col: 0 });
    grid.destroy();
    container.remove();
  });

  it("copies and pastes through the grid clipboard (undoable)", () => {
    stub();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const wb = makeWorkbook();
    const grid = new Grid(container, wb);
    const sheet = wb.getSheet(0)!;

    grid.copy();
    key(container, "ArrowDown");
    key(container, "ArrowDown");
    grid.paste();
    expect(sheet.getValue(2, 0)).toBe("hello");
    grid.undo();
    expect(sheet.get(2, 0)).toBeUndefined();

    grid.destroy();
    container.remove();
  });

  it("applies and undoes a cell style", () => {
    stub();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const wb = makeWorkbook();
    const grid = new Grid(container, wb);
    const sheet = wb.getSheet(0)!;

    grid.applyStyle({ bold: true });
    expect(sheet.styleAt(0, 0).bold).toBe(true);
    grid.undo();
    expect(sheet.styleAt(0, 0).bold).toBeFalsy();

    grid.destroy();
    container.remove();
  });

  it("exposes a formula-bar / name-box API", () => {
    stub();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const wb = makeWorkbook();
    const grid = new Grid(container, wb);
    const sheet = wb.getSheet(0)!;

    expect(grid.activeAddress()).toBe("A1");
    expect(grid.getActiveRaw()).toBe("hello");

    grid.gotoAddress("C5");
    expect(grid.getActive()).toEqual({ row: 4, col: 2 });
    expect(grid.activeAddress()).toBe("C5");

    grid.commitActiveRaw("=1+2");
    expect(sheet.getValue(4, 2)).toBe(3);
    expect(grid.getActiveRaw()).toBe("=1+2");
    grid.undo();
    expect(sheet.get(4, 2)).toBeUndefined();

    grid.destroy();
    container.remove();
  });

  it("edits a formula in-cell and tracks references for highlighting", () => {
    stub();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const wb = makeWorkbook();
    const grid = new Grid(container, wb);
    const sheet = wb.getSheet(0)!;

    key(container, "=");
    const input = container.querySelector("input")!;
    expect(input.value).toBe("=");

    input.value = "=B1+1";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    key(input, "Enter");
    expect(sheet.getValue(0, 0)).toBe(43);

    grid.destroy();
    container.remove();
  });

  it("point-mode: arrow keys insert/extend a reference while editing a formula", () => {
    stub();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const grid = new Grid(container, makeWorkbook());
    const edits: (string | null)[] = [];
    grid.onEditingChange((t) => edits.push(t));

    key(container, "=");
    const input = container.querySelector("input")!;
    expect(input.value).toBe("=");

    key(input, "ArrowRight");
    expect(input.value).toBe("=B1");
    key(input, "ArrowDown");
    expect(input.value).toBe("=B2");
    key(input, "ArrowRight", { shiftKey: true });
    expect(input.value).toBe("=B2:C2");

    key(input, "+");
    input.value = "=B2:C2+";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    key(input, "ArrowDown");
    expect(input.value).toBe("=B2:C2+A2");

    expect(edits.length).toBeGreaterThan(0);

    grid.destroy();
    container.remove();
  });

  it("applies borders, clears formats, and runs the format painter", () => {
    stub();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const wb = makeWorkbook();
    const grid = new Grid(container, wb);
    const sheet = wb.getSheet(0)!;

    grid.setBorder("all");
    expect(sheet.styleAt(0, 0).borderTop?.style).toBe("thin");
    grid.applyStyle({ underline: true });
    expect(sheet.styleAt(0, 0).underline).toBe(true);

    grid.copyFormat();
    key(container, "ArrowRight");
    grid.pasteFormat();
    expect(sheet.styleAt(0, 1).underline).toBe(true);
    expect(sheet.styleAt(0, 1).borderTop?.style).toBe("thin");

    grid.clearFormats();
    expect(sheet.styleAt(0, 1).underline).toBeFalsy();
    expect(sheet.styleAt(0, 1).borderTop).toBeUndefined();
    grid.undo();
    expect(sheet.styleAt(0, 1).underline).toBe(true);

    grid.destroy();
    container.remove();
  });

  it("M8: resize, autofit, whole-row/col + select-all, view toggles", () => {
    stub();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const wb = makeWorkbook();
    const grid = new Grid(container, wb);
    const sheet = wb.getSheet(0)!;

    grid.setColumnWidth(0, 120);
    expect(sheet.colWidths.size(0)).toBe(120);
    grid.setRowHeight(0, 40);
    expect(sheet.rowHeights.size(0)).toBe(40);

    grid.autofitColumn(0);
    expect(sheet.colWidths.size(0)).toBe(45);

    grid.selectColumn(2);
    expect(grid.getActive()).toEqual({ row: 0, col: 2 });
    grid.selectRow(3);
    expect(grid.getActive()).toEqual({ row: 3, col: 0 });

    grid.selectAll();
    expect(grid.getActive()).toEqual({ row: 0, col: 0 });

    grid.setGridlines(false);
    grid.setHeadings(false);
    grid.render();

    grid.destroy();
    container.remove();
  });

  it("M11: AutoSum, fill handle series, paste-special values, cut", () => {
    stub();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const wb = makeWorkbook();
    const grid = new Grid(container, wb);
    const sheet = wb.getSheet(0)!;

    sheet.set(0, 4, "1");
    sheet.set(1, 4, "2");
    sheet.set(2, 4, "3");
    grid.gotoAddress("E4");
    grid.autoSum();
    expect(sheet.get(3, 4)?.raw).toBe("=SUM(E1:E3)");
    expect(sheet.getValue(3, 4)).toBe(6);

    sheet.set(0, 0, "1");
    sheet.set(1, 0, "2");
    grid.gotoAddress("A1");
    key(container, "ArrowDown", { shiftKey: true });
    grid.fillHandleTo(4, 0);
    expect([2, 3, 4].map((r) => sheet.getValue(r, 0))).toEqual([3, 4, 5]);

    sheet.set(0, 7, "=1+2");
    grid.gotoAddress("H1");
    grid.copy();
    grid.gotoAddress("H2");
    grid.pasteSpecial("values");
    expect(sheet.get(1, 7)?.raw).toBe("3");
    expect(sheet.getValue(1, 7)).toBe(3);

    sheet.set(0, 9, "moved");
    grid.gotoAddress("J1");
    grid.cut();
    grid.gotoAddress("J2");
    grid.paste();
    expect(sheet.getValue(1, 9)).toBe("moved");
    expect(sheet.get(0, 9)).toBeUndefined();

    grid.destroy();
    container.remove();
  });

  it("deletes the selection and notifies selection subscribers", () => {
    stub();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const wb = makeWorkbook();
    const grid = new Grid(container, wb);
    const sheet = wb.getSheet(0)!;

    let active = { row: -1, col: -1 };
    grid.onSelectionChange((p) => (active = p));

    key(container, "ArrowRight");
    expect(active).toEqual({ row: 0, col: 1 });
    expect(sheet.getValue(0, 1)).toBe(42);

    key(container, "Delete");
    expect(sheet.get(0, 1)).toBeUndefined();
    grid.undo();
    expect(sheet.getValue(0, 1)).toBe(42);

    grid.destroy();
    container.remove();
  });
});
