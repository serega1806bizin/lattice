import { describe, expect, it } from "vitest";
import { CURRENT_VERSION, Workbook } from "../src/index";

describe("JSON persistence", () => {
  it("round-trips raw inputs and recomputes formulas on load", () => {
    const wb = Workbook.create();
    const sheet = wb.addSheet("Data", { rows: 100, cols: 10 });
    sheet.set(0, 0, "1");
    sheet.set(0, 1, "2");
    sheet.set(0, 2, "=A1+B1");
    sheet.set(1, 0, "hello");

    const doc = wb.serialize();
    expect(doc.version).toBe(CURRENT_VERSION);
    expect(doc.sheets[0]?.name).toBe("Data");

    const json = JSON.stringify(doc);
    const restored = Workbook.deserialize(json);
    const r = restored.getSheet(0)!;
    expect(r.getValue(0, 2)).toBe(3);
    expect(r.getValue(1, 0)).toBe("hello");
    expect(r.get(0, 2)?.raw).toBe("=A1+B1");
  });

  it("rejects a document from a newer version", () => {
    expect(() => Workbook.deserialize({ version: 999, sheets: [] })).toThrow(
      /newer than supported/,
    );
  });

  it("rejects a malformed document", () => {
    expect(() => Workbook.deserialize("{}")).toThrow();
  });
});
