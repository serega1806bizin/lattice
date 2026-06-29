import { describe, expect, it } from "vitest";
import { BLANK, compileFormat, err, formatValue, Workbook } from "../src/index";

describe("compileFormat", () => {
  it("formats fixed decimals, percent, thousands and currency", () => {
    expect(compileFormat("0")(3.7)).toBe("4");
    expect(compileFormat("0.00")(3.5)).toBe("3.50");
    expect(compileFormat("0%")(0.25)).toBe("25%");
    expect(compileFormat("0.0%")(0.125)).toBe("12.5%");
    expect(compileFormat("#,##0")(1234567)).toBe("1,234,567");
    expect(compileFormat("#,##0.00")(1234.5)).toBe("1,234.50");
    expect(compileFormat("$#,##0.00")(1234.5)).toBe("$1,234.50");
  });

  it("formats dates from serial numbers", () => {
    const serial = 43966;
    expect(compileFormat("dd.mm.yyyy")(serial)).toBe("15.05.2020");
    expect(compileFormat("yyyy-mm-dd")(serial)).toBe("2020-05-15");
    expect(compileFormat("m/d/yyyy")(serial)).toBe("5/15/2020");
  });
});

describe("formatValue", () => {
  it("applies a format only to numbers; general otherwise", () => {
    expect(formatValue(0.25, "0%")).toBe("25%");
    expect(formatValue(3.14159)).toBe("3.14159");
    expect(formatValue(true, "0%")).toBe("TRUE");
    expect(formatValue(BLANK, "0%")).toBe("");
    expect(formatValue(err("#DIV/0!"), "0%")).toBe("#DIV/0!");
    expect(formatValue("hi", "0%")).toBe("hi");
  });
});

describe("Sheet number formats", () => {
  it("stores a format and renders display text without changing the value", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "0.25");
    s.setNumberFormat(0, 0, "0%");
    expect(s.getValue(0, 0)).toBe(0.25);
    expect(s.displayText(s.get(0, 0)!)).toBe("25%");
    expect(s.numberFormatAt(0, 0)).toBe("0%");
  });

  it("dedups formats via the shared FormatTable", () => {
    const wb = Workbook.create();
    const a = wb.addSheet("A");
    a.set(0, 0, "1");
    a.setNumberFormat(0, 0, "0.00");
    a.set(1, 0, "2");
    a.setNumberFormat(1, 0, "0.00");
    expect(a.get(0, 0)?.numFmtId).toBe(a.get(1, 0)?.numFmtId);
  });
});
