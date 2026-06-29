import { describe, expect, it } from "vitest";
import {
  BLANK,
  cellOfG,
  colOf,
  encodeCellId,
  encodeGCellId,
  err,
  fromSerializable,
  isBlank,
  isError,
  MAX_COL,
  MAX_ROW,
  rowOf,
  sheetOfG,
  toSerializable,
  ValueType,
  valueType,
} from "../src/index";

describe("cell-id packing (mixed-radix, never bit-shift)", () => {
  it("round-trips the corners of the Excel grid as safe integers", () => {
    const corners: Array<[number, number]> = [
      [0, 0],
      [0, MAX_COL],
      [MAX_ROW, 0],
      [MAX_ROW, MAX_COL],
      [2047, 1],
      [2048, 1],
    ];
    for (const [r, c] of corners) {
      const id = encodeCellId(r, c);
      expect(Number.isSafeInteger(id)).toBe(true);
      expect(rowOf(id)).toBe(r);
      expect(colOf(id)).toBe(c);
    }
  });

  it("does not collide where a 14-bit shift would (row >= 2048 regression)", () => {
    const a = encodeCellId(2048, 1);
    const b = encodeCellId(0, 1);
    expect(a).not.toBe(b);
    expect(rowOf(a)).toBe(2048);
  });

  it("round-trips global ids across sheets", () => {
    const gid = encodeGCellId(7, encodeCellId(MAX_ROW, MAX_COL));
    expect(Number.isSafeInteger(gid)).toBe(true);
    expect(sheetOfG(gid)).toBe(7);
    expect(rowOf(cellOfG(gid))).toBe(MAX_ROW);
    expect(colOf(cellOfG(gid))).toBe(MAX_COL);
  });
});

describe("value helpers", () => {
  it("interns errors and detects them", () => {
    expect(err("#DIV/0!")).toBe(err("#DIV/0!"));
    expect(isError(err("#REF!"))).toBe(true);
    expect(isError(BLANK)).toBe(false);
    expect(isBlank(BLANK)).toBe(true);
  });

  it("serializes to a clone-safe wire format and back", () => {
    expect(toSerializable(BLANK)).toBe(null);
    expect(toSerializable(err("#NAME?"))).toEqual({ __err: "#NAME?" });
    expect(toSerializable(42)).toBe(42);
    expect(fromSerializable(null)).toBe(BLANK);
    expect(fromSerializable({ __err: "#N/A" })).toBe(err("#N/A"));
    expect(fromSerializable("x")).toBe("x");
  });

  it("classifies scalar value types", () => {
    expect(valueType(1)).toBe(ValueType.Number);
    expect(valueType("a")).toBe(ValueType.String);
    expect(valueType(true)).toBe(ValueType.Boolean);
    expect(valueType(BLANK)).toBe(ValueType.Empty);
    expect(valueType(err("#NUM!"))).toBe(ValueType.Error);
  });
});
