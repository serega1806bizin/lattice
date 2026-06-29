import { describe, expect, it } from "vitest";
import { encodeCellId, err, isError, Workbook } from "../src/index";

const id = encodeCellId;

describe("incremental recalc (M4)", () => {
  it("worked example §8.3 — an edit recomputes only its descendants", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "10");
    s.set(0, 1, "=A1+5");
    s.set(0, 2, "=B1*2");
    s.set(0, 3, "99");
    expect(s.getValue(0, 1)).toBe(15);
    expect(s.getValue(0, 2)).toBe(30);

    const r = s.set(0, 0, "20");
    expect(s.getValue(0, 1)).toBe(25);
    expect(s.getValue(0, 2)).toBe(50);
    expect(r.evaluated).toBe(2);
    expect(r.changed).toEqual([id(0, 1), id(0, 2)]);
  });

  it("evaluates a diamond's join cell exactly once", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "1");
    s.set(0, 1, "=A1");
    s.set(0, 2, "=A1");
    s.set(0, 3, "=B1+C1");
    const r = s.set(0, 0, "5");
    expect(s.getValue(0, 3)).toBe(10);
    expect(r.evaluated).toBe(3);
  });

  it("cut-on-no-change (variant B): a stable value stops the cascade", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "5");
    s.set(0, 1, "=A1*0");
    s.set(0, 2, "=B1+1");
    const r = s.set(0, 0, "7");
    expect(r.evaluated).toBe(1);
    expect(r.changed).toEqual([]);
    expect(s.getValue(0, 2)).toBe(1);
  });

  it("does not raise a false cycle for =A1+SUM(A1:A3) (FIX-7)", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "1");
    s.set(1, 0, "2");
    s.set(2, 0, "4");
    s.set(0, 1, "=A1+SUM(A1:A3)");
    expect(s.getValue(0, 1)).toBe(8);
    const r = s.set(0, 0, "10");
    expect(s.getValue(0, 1)).toBe(26);
    expect(r.cyclic).toEqual([]);
  });

  it("range dependencies find the edit without exploding (only the SUM recomputes)", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 1, "=SUM(A1:A100000)");
    const first = s.set(49_999, 0, "7");
    expect(s.getValue(0, 1)).toBe(7);
    expect(first.evaluated).toBe(1);
    const second = s.set(49_999, 0, "10");
    expect(s.getValue(0, 1)).toBe(10);
    expect(second.evaluated).toBe(1);
  });
});

describe("cycle detection", () => {
  it("flags a self-reference", () => {
    const s = Workbook.create().addSheet("S");
    const r = s.set(0, 0, "=A1+1");
    expect(s.getValue(0, 0)).toEqual(err("#CYCLE!"));
    expect(r.cyclic).toEqual([id(0, 0)]);
  });

  it("flags a cycle through a range", () => {
    const s = Workbook.create().addSheet("S");
    const r = s.set(0, 0, "=SUM(A1:A3)");
    expect(isError(s.getValue(0, 0))).toBe(true);
    expect(s.getValue(0, 0)).toEqual(err("#CYCLE!"));
    expect(r.cyclic).toEqual([id(0, 0)]);
  });

  it("recovers when the cycle is broken", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "=A1+1");
    s.set(0, 1, "=A1+100");
    expect(isError(s.getValue(0, 1))).toBe(true);
    s.set(0, 0, "5");
    expect(s.getValue(0, 0)).toBe(5);
    expect(s.getValue(0, 1)).toBe(105);
  });
});

describe("batch + events", () => {
  it("defers recalc and recomputes once, order-independently", () => {
    const s = Workbook.create().addSheet("S");
    s.batch(() => {
      s.set(0, 2, "=A1+B1");
      s.set(0, 0, "3");
      s.set(0, 1, "4");
    });
    expect(s.getValue(0, 2)).toBe(7);
  });

  it("notifies recalc subscribers on a change", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "1");
    s.set(0, 1, "=A1+1");
    let fired = 0;
    const off = s.onRecalc(() => (fired += 1));
    s.set(0, 0, "2");
    expect(fired).toBe(1);
    off();
    s.set(0, 0, "3");
    expect(fired).toBe(1);
  });
});
