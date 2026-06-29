import { describe, expect, it } from "vitest";
import { compileFormatString, formatValue, formatValueRich } from "../src/index";

const f = (fmt: string, n: number): string => compileFormatString(fmt)(n).text;

describe("number-format engine — numbers", () => {
  it("decimals, grouping, percent, currency", () => {
    expect(f("0", 3.7)).toBe("4");
    expect(f("0.00", 3.5)).toBe("3.50");
    expect(f("#,##0", 1234567)).toBe("1,234,567");
    expect(f("#,##0.00", 1234.5)).toBe("1,234.50");
    expect(f("0%", 0.25)).toBe("25%");
    expect(f("0.0%", 0.125)).toBe("12.5%");
    expect(f("$#,##0.00", 1234.5)).toBe("$1,234.50");
    expect(f("0.##", 1.5)).toBe("1.5");
    expect(f("0.##", 1.0)).toBe("1");
  });

  it("scientific notation", () => {
    expect(f("0.00E+00", 12345)).toBe("1.23E+04");
    expect(f("0.0E+0", 0.0042)).toBe("4.2E-3");
  });
});

describe("number-format engine — sections + color", () => {
  it("positive;negative;zero sections", () => {
    const fmt = '#,##0.00;(#,##0.00);"-"';
    expect(f(fmt, 1234.5)).toBe("1,234.50");
    expect(f(fmt, -1234.5)).toBe("(1,234.50)");
    expect(f(fmt, 0)).toBe("-");
  });

  it("auto minus when no negative section", () => {
    expect(f("0.00", -3.5)).toBe("-3.50");
  });

  it("[Red] color on the negative section", () => {
    const r = compileFormatString("0.00;[Red]-0.00")(-5);
    expect(r.text).toBe("-5.00");
    expect(r.color).toBe("#ff0000");
    expect(compileFormatString("0.00;[Red]-0.00")(5).color).toBeUndefined();
  });
});

describe("number-format engine — date / time", () => {
  const serial = 43966.5625;

  it("date tokens", () => {
    expect(f("dd.mm.yyyy", serial)).toBe("15.05.2020");
    expect(f("yyyy-mm-dd", serial)).toBe("2020-05-15");
    expect(f("d mmm yyyy", serial)).toBe("15 May 2020");
    expect(f("mmmm", serial)).toBe("May");
  });

  it("time tokens incl. month-vs-minute disambiguation + AM/PM", () => {
    expect(f("hh:mm:ss", serial)).toBe("13:30:00");
    expect(f("h:mm AM/PM", serial)).toBe("1:30 PM");
    expect(f("mm", serial)).toBe("05");
  });
});

describe("formatValue / formatValueRich", () => {
  it("non-numbers ignore numeric formats; @ text section applies", () => {
    expect(formatValue(true, "0.00")).toBe("TRUE");
    expect(formatValue("hi", "0.00")).toBe("hi");
    expect(formatValue("hi", '@" (note)"')).toBe("hi (note)");
    expect(formatValueRich(-5, "0;[Red]0").color).toBe("#ff0000");
  });
});
