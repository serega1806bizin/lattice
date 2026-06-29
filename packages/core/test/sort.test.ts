import { describe, expect, it } from "vitest";
import { Workbook } from "../src/index";

describe("Sheet.sortRange", () => {
  function sheet(): ReturnType<Workbook["addSheet"]> {
    const s = Workbook.create().addSheet("S");

    s.set(0, 0, "Bob");
    s.set(0, 1, "7");
    s.set(1, 0, "Ann");
    s.set(1, 1, "9");
    s.set(2, 0, "Cy");
    s.set(2, 1, "3");
    return s;
  }

  it("sorts ascending by a key column, moving whole rows", () => {
    const s = sheet();
    s.sortRange({ r0: 0, c0: 0, r1: 2, c1: 1 }, 1, true);
    expect([s.getValue(0, 0), s.getValue(1, 0), s.getValue(2, 0)]).toEqual(["Cy", "Bob", "Ann"]);
    expect([s.getValue(0, 1), s.getValue(1, 1), s.getValue(2, 1)]).toEqual([3, 7, 9]);
  });

  it("sorts descending by a text column", () => {
    const s = sheet();
    s.sortRange({ r0: 0, c0: 0, r1: 2, c1: 1 }, 0, false);
    expect([s.getValue(0, 0), s.getValue(1, 0), s.getValue(2, 0)]).toEqual(["Cy", "Bob", "Ann"]);
  });

  it("is stable for equal keys", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "x");
    s.set(0, 1, "1");
    s.set(1, 0, "x");
    s.set(1, 1, "2");
    s.set(2, 0, "x");
    s.set(2, 1, "3");
    s.sortRange({ r0: 0, c0: 0, r1: 2, c1: 1 }, 0, true);
    expect([s.getValue(0, 1), s.getValue(1, 1), s.getValue(2, 1)]).toEqual([1, 2, 3]);
  });

  it("rejects a key column outside the range", () => {
    const s = sheet();
    expect(() => s.sortRange({ r0: 0, c0: 0, r1: 2, c1: 1 }, 5, true)).toThrow(RangeError);
  });
});
