import { describe, expect, it } from "vitest";
import { BLANK, isError, StyleTable, ValueType, Workbook } from "../src/index";

describe("Workbook / Sheet", () => {
  it("assigns stable dense sheet ids", () => {
    const wb = Workbook.create();
    const s1 = wb.addSheet("Sheet1");
    const s2 = wb.addSheet("Sheet2");
    expect(s1.id).toBe(0);
    expect(s2.id).toBe(1);
    expect(wb.getSheet(0)).toBe(s1);
    expect(wb.getSheet(99)).toBeUndefined();
    expect(wb.sheetCount).toBe(2);
  });

  it("parses literal values by type", () => {
    const sheet = Workbook.create().addSheet("S");
    sheet.set(0, 0, "42");
    sheet.set(0, 1, "3.14e2");
    sheet.set(0, 2, "hello");
    sheet.set(0, 3, "TRUE");
    sheet.set(0, 4, "false");

    expect(sheet.get(0, 0)).toMatchObject({ value: 42, type: ValueType.Number });
    expect(sheet.getValue(0, 1)).toBe(314);
    expect(sheet.get(0, 2)).toMatchObject({ value: "hello", type: ValueType.String });
    expect(sheet.get(0, 3)).toMatchObject({ value: true, type: ValueType.Boolean });
    expect(sheet.get(0, 4)).toMatchObject({ value: false, type: ValueType.Boolean });
  });

  it("parses and evaluates formulas, retaining raw + AST", () => {
    const sheet = Workbook.create().addSheet("S");
    sheet.set(0, 0, "1");
    sheet.set(0, 1, "2");
    sheet.set(1, 0, "=A1+B1");
    const cell = sheet.get(1, 0);
    expect(cell?.raw).toBe("=A1+B1");
    expect(cell?.value).toBe(3);
    expect(cell?.ast?.kind).toBe("binary");
  });

  it("ranges, errors and syntax errors in formulas", () => {
    const sheet = Workbook.create().addSheet("S");
    sheet.set(0, 0, "1");
    sheet.set(0, 1, "2");
    sheet.set(0, 2, "4");
    sheet.set(1, 0, "=SUM(A1:C1)");
    expect(sheet.getValue(1, 0)).toBe(7);
    sheet.set(2, 0, "=1/0");
    expect(isError(sheet.getValue(2, 0))).toBe(true);
    sheet.set(3, 0, "=1+");
    expect(isError(sheet.getValue(3, 0))).toBe(true);
  });

  it("clears a cell on empty input and stays sparse", () => {
    const sheet = Workbook.create().addSheet("S");
    sheet.set(5, 5, "x");
    expect(sheet.cellCount).toBe(1);
    sheet.set(5, 5, "");
    expect(sheet.cellCount).toBe(0);
    expect(sheet.getValue(5, 5)).toBe(BLANK);
  });

  it("tracks the used bounding box and iterates only non-empty cells", () => {
    const sheet = Workbook.create().addSheet("S");
    sheet.set(0, 0, "a");
    sheet.set(9, 3, "b");
    expect(sheet.usedRowCount).toBe(10);
    expect(sheet.usedColCount).toBe(4);

    const seen: Array<[number, number]> = [];
    sheet.forEachCell((r, c) => seen.push([r, c]));
    expect(seen).toHaveLength(2);
    expect(seen).toContainEqual([0, 0]);
    expect(seen).toContainEqual([9, 3]);
  });

  it("exposes per-axis size indexes seeded from defaults", () => {
    const sheet = Workbook.create().addSheet("S", {
      rows: 1000,
      cols: 50,
      rowHeight: 24,
      colWidth: 100,
    });
    expect(sheet.rowHeights.totalSize()).toBe(24_000);
    expect(sheet.colWidths.offsetOf(3)).toBe(300);
    sheet.rowHeights.setSize(0, 50);
    expect(sheet.rowHeights.offsetOf(1)).toBe(50);
  });
});

describe("StyleTable flyweight", () => {
  it("dedups identical styles and reserves id 0 for default", () => {
    const table = new StyleTable();
    expect(table.size).toBe(1);
    const a = table.intern({ bold: true, align: "right" });
    const b = table.intern({ bold: true, align: "right" });
    const c = table.intern({ italic: true });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(table.size).toBe(3);
    expect(table.get(a)).toMatchObject({ bold: true, align: "right" });
  });
});
