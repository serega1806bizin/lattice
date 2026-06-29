import { describe, expect, it } from "vitest";
import { Workbook } from "../src/index";

describe("volatile recalc", () => {
  it("re-evaluates a volatile formula on every recalc (even unrelated edits)", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "=RAND()");
    const first = s.getValue(0, 0);
    expect(typeof first).toBe("number");

    let changed = false;
    for (let i = 0; i < 12; i++) {
      s.set(1, 0, String(i));
      if (s.getValue(0, 0) !== first) {
        changed = true;
        break;
      }
    }
    expect(changed).toBe(true);
  });

  it("stops re-evaluating once the volatile formula is replaced", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "=RANDBETWEEN(1,1000000)");
    s.set(0, 0, "=2+2");
    expect(s.getValue(0, 0)).toBe(4);
    const v = s.getValue(0, 0);
    for (let i = 0; i < 5; i++) s.set(1, 0, String(i));
    expect(s.getValue(0, 0)).toBe(v);
  });

  it("a non-volatile formula is not disturbed by unrelated edits", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "=1+1");
    expect(s.getValue(0, 0)).toBe(2);
    s.set(5, 5, "hello");
    expect(s.getValue(0, 0)).toBe(2);
  });
});
