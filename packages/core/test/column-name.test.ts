import { describe, expect, it } from "vitest";
import { columnIndex, columnName } from "../src/index";

describe("base-26 column labels", () => {
  const cases: Array<[number, string]> = [
    [0, "A"],
    [25, "Z"],
    [26, "AA"],
    [27, "AB"],
    [51, "AZ"],
    [52, "BA"],
    [701, "ZZ"],
    [702, "AAA"],
    [16383, "XFD"],
  ];

  it("encodes index → label", () => {
    for (const [i, label] of cases) expect(columnName(i)).toBe(label);
  });

  it("decodes label → index, case-insensitively (round-trip)", () => {
    for (const [i, label] of cases) {
      expect(columnIndex(label)).toBe(i);
      expect(columnIndex(label.toLowerCase())).toBe(i);
    }
  });

  it("rejects malformed or out-of-range input", () => {
    expect(columnIndex("")).toBeNull();
    expect(columnIndex("A1")).toBeNull();
    expect(columnIndex("ZZZ")).toBeNull();
    expect(() => columnName(-1)).toThrow(RangeError);
    expect(() => columnName(16_384)).toThrow(RangeError);
  });
});
