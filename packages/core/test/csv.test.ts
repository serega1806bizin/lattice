import { describe, expect, it } from "vitest";
import { decodeCsv, detectDelimiter, parseCsv, Workbook } from "../src/index";

describe("CSV parser (RFC 4180)", () => {
  it("parses quoted fields with embedded delimiters, quotes and newlines", () => {
    const text = 'a,"b,c","he said ""hi""","line1\nline2"\n1,2,3,4';
    expect(parseCsv(text, ",")).toEqual([
      ["a", "b,c", 'he said "hi"', "line1\nline2"],
      ["1", "2", "3", "4"],
    ]);
  });

  it("handles CRLF and a trailing newline without an empty record", () => {
    expect(parseCsv("a,b\r\nc,d\r\n", ",")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });

  it("keeps empty fields", () => {
    expect(parseCsv("a,,c", ",")).toEqual([["a", "", "c"]]);
  });

  it("detects the delimiter from the first line", () => {
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(detectDelimiter("a\tb\tc")).toBe("\t");
    expect(detectDelimiter("a,b,c")).toBe(",");
  });
});

describe("CSV encoding", () => {
  it("passes strings through and strips a UTF-8 BOM from bytes", () => {
    expect(decodeCsv("a,b")).toBe("a,b");
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, 0x61, 0x2c, 0x62]);
    expect(decodeCsv(withBom)).toBe("a,b");
  });
});

describe("Workbook CSV round-trip", () => {
  it("imports typed values and exports them back", () => {
    const wb = Workbook.fromCSV("id,name,score\n1,Ann,9.5\n2,Bob,7");
    const sheet = wb.getSheet(0)!;
    expect(sheet.getValue(0, 0)).toBe("id");
    expect(sheet.getValue(1, 0)).toBe(1);
    expect(sheet.getValue(1, 2)).toBe(9.5);
    expect(sheet.cellCount).toBe(9);

    const out = wb.toCSV(0);
    expect(out).toBe("id,name,score\r\n1,Ann,9.5\r\n2,Bob,7");
  });

  it("quotes fields that need it on export", () => {
    const wb = Workbook.create();
    const sheet = wb.addSheet("S");
    sheet.set(0, 0, "a,b");
    sheet.set(0, 1, 'say "hi"');
    expect(wb.toCSV(0)).toBe('"a,b","say ""hi"""');
  });

  it("evaluates imported formulas", () => {
    const wb = Workbook.fromCSV("1,2,=A1+B1");
    expect(wb.getSheet(0)!.getValue(0, 2)).toBe(3);
  });
});
