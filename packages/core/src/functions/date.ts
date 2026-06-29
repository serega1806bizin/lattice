import { err, isError } from "../contracts";
import type { CellError, Value } from "../contracts";
import { addMonths, endOfMonth, serialFromYMD, weekdayIndex, ymdFromSerial } from "../datetime";
import { toNumber } from "../formula/coerce";
import type { EagerFn, FunctionDef } from "./types";
import { flatten } from "./util";

function arg(args: Value[], i: number): number | CellError {
  const n = toNumber(args[i]!);
  return isError(n) ? n : Math.trunc(n);
}

function numArg(args: Value[], i: number): number | CellError {
  return toNumber(args[i]!);
}

function isWeekend(serial: number): boolean {
  const wd = weekdayIndex(serial);
  return wd === 0 || wd === 6;
}

function holidaySet(arg: Value | undefined): Set<number> {
  const set = new Set<number>();
  if (arg === undefined) return set;
  for (const v of flatten(arg)) if (typeof v === "number") set.add(Math.floor(v));
  return set;
}

function days360(start: number, end: number, european: boolean): number {
  const s = ymdFromSerial(start);
  const e = ymdFromSerial(end);
  let d1 = s.day;
  let d2 = e.day;
  if (european) {
    if (d1 === 31) d1 = 30;
    if (d2 === 31) d2 = 30;
  } else {
    if (d1 === 31) d1 = 30;
    if (d2 === 31 && d1 === 30) d2 = 30;
  }
  return (e.year - s.year) * 360 + (e.month - s.month) * 30 + (d2 - d1);
}

function serialField(fn: (serial: number) => number): EagerFn {
  return (args) => {
    const s = arg(args, 0);
    return isError(s) ? s : fn(s);
  };
}

export const DATE_FUNCTIONS: FunctionDef[] = [
  {
    name: "DATE",
    minArgs: 3,
    maxArgs: 3,
    eager: (args) => {
      const y = arg(args, 0);
      if (isError(y)) return y;
      const m = arg(args, 1);
      if (isError(m)) return m;
      const d = arg(args, 2);
      if (isError(d)) return d;
      const serial = serialFromYMD(y, m, d);
      return serial < 0 ? err("#NUM!") : serial;
    },
  },
  { name: "YEAR", minArgs: 1, maxArgs: 1, eager: serialField((s) => ymdFromSerial(s).year) },
  { name: "MONTH", minArgs: 1, maxArgs: 1, eager: serialField((s) => ymdFromSerial(s).month) },
  { name: "DAY", minArgs: 1, maxArgs: 1, eager: serialField((s) => ymdFromSerial(s).day) },
  {
    name: "WEEKDAY",
    minArgs: 1,
    maxArgs: 2,
    eager: (args) => {
      const s = arg(args, 0);
      if (isError(s)) return s;
      const type = args.length > 1 ? arg(args, 1) : 1;
      if (isError(type)) return type;
      const dow = weekdayIndex(s);
      if (type === 1) return dow + 1;
      if (type === 2) return ((dow + 6) % 7) + 1;
      if (type === 3) return (dow + 6) % 7;
      return err("#NUM!");
    },
  },
  {
    name: "EDATE",
    minArgs: 2,
    maxArgs: 2,
    eager: (args) => {
      const s = arg(args, 0);
      if (isError(s)) return s;
      const m = arg(args, 1);
      return isError(m) ? m : addMonths(s, m);
    },
  },
  {
    name: "EOMONTH",
    minArgs: 2,
    maxArgs: 2,
    eager: (args) => {
      const s = arg(args, 0);
      if (isError(s)) return s;
      const m = arg(args, 1);
      return isError(m) ? m : endOfMonth(s, m);
    },
  },
  {
    name: "TODAY",
    minArgs: 0,
    maxArgs: 0,
    volatile: true,
    eager: (_args, ctx) => (ctx.now ? Math.floor(ctx.now()) : err("#N/A")),
  },
  {
    name: "NOW",
    minArgs: 0,
    maxArgs: 0,
    volatile: true,
    eager: (_args, ctx) => (ctx.now ? ctx.now() : err("#N/A")),
  },
  {
    name: "DAYS",
    minArgs: 2,
    maxArgs: 2,
    eager: (args) => {
      const end = arg(args, 0);
      if (isError(end)) return end;
      const start = arg(args, 1);
      return isError(start) ? start : end - start;
    },
  },
  {
    name: "TIME",
    minArgs: 3,
    maxArgs: 3,
    eager: (args) => {
      const h = arg(args, 0);
      if (isError(h)) return h;
      const m = arg(args, 1);
      if (isError(m)) return m;
      const s = arg(args, 2);
      if (isError(s)) return s;
      const frac = (h * 3600 + m * 60 + s) / 86400;
      return frac - Math.floor(frac);
    },
  },
  {
    name: "HOUR",
    minArgs: 1,
    maxArgs: 1,
    eager: timeField((sec) => Math.floor(sec / 3600) % 24),
  },
  {
    name: "MINUTE",
    minArgs: 1,
    maxArgs: 1,
    eager: timeField((sec) => Math.floor(sec / 60) % 60),
  },
  { name: "SECOND", minArgs: 1, maxArgs: 1, eager: timeField((sec) => sec % 60) },
  {
    name: "DATEDIF",
    minArgs: 3,
    maxArgs: 3,
    eager: (args) => {
      const start = arg(args, 0);
      if (isError(start)) return start;
      const end = arg(args, 1);
      if (isError(end)) return end;
      const unit = args[2];
      if (typeof unit !== "string") return err("#VALUE!");
      return datedif(start, end, unit.toUpperCase());
    },
  },
  {
    name: "NETWORKDAYS",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      const start = arg(args, 0);
      if (isError(start)) return start;
      const end = arg(args, 1);
      if (isError(end)) return end;
      const hol = holidaySet(args[2]);
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      let count = 0;
      for (let d = lo; d <= hi; d++) if (!isWeekend(d) && !hol.has(d)) count += 1;
      return start <= end ? count : -count;
    },
  },
  {
    name: "WORKDAY",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      let d = arg(args, 0);
      if (isError(d)) return d;
      const days = arg(args, 1);
      if (isError(days)) return days;
      const hol = holidaySet(args[2]);
      const step = days >= 0 ? 1 : -1;
      let remaining = Math.abs(days);
      while (remaining > 0) {
        d += step;
        if (!isWeekend(d) && !hol.has(d)) remaining -= 1;
      }
      return d;
    },
  },
  {
    name: "YEARFRAC",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      const start = numArg(args, 0);
      if (isError(start)) return start;
      const end = numArg(args, 1);
      if (isError(end)) return end;
      let basis = 0;
      if (args.length > 2) {
        const b = arg(args, 2);
        if (isError(b)) return b;
        basis = b;
      }
      const a = Math.floor(Math.min(start, end));
      const z = Math.floor(Math.max(start, end));
      switch (basis) {
        case 0:
          return days360(a, z, false) / 360;
        case 1:
          return (z - a) / 365.25;
        case 2:
          return (z - a) / 360;
        case 3:
          return (z - a) / 365;
        case 4:
          return days360(a, z, true) / 360;
        default:
          return err("#NUM!");
      }
    },
  },
  {
    name: "WEEKNUM",
    minArgs: 1,
    maxArgs: 2,
    eager: (args) => {
      const s = arg(args, 0);
      if (isError(s)) return s;
      const type = args.length > 1 ? arg(args, 1) : 1;
      if (isError(type)) return type;
      const startDow = type === 2 ? 1 : 0;
      const { year } = ymdFromSerial(s);
      const jan1 = serialFromYMD(year, 1, 1);
      const offset = (weekdayIndex(jan1) - startDow + 7) % 7;
      return Math.floor((s - jan1 + offset) / 7) + 1;
    },
  },
  {
    name: "ISOWEEKNUM",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const s = arg(args, 0);
      if (isError(s)) return s;
      const dow = (weekdayIndex(s) + 6) % 7;
      const thursday = s - dow + 3;
      const { year } = ymdFromSerial(thursday);
      const jan1 = serialFromYMD(year, 1, 1);
      return Math.floor((thursday - jan1) / 7) + 1;
    },
  },
  {
    name: "DAYS360",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      const start = arg(args, 0);
      if (isError(start)) return start;
      const end = arg(args, 1);
      if (isError(end)) return end;
      let european = false;
      if (args.length > 2) {
        const m = args[2];
        european = typeof m === "boolean" ? m : m !== 0 && m !== "" && m !== undefined;
      }
      return days360(start, end, european);
    },
  },
];

function timeField(fn: (secOfDay: number) => number): EagerFn {
  return (args) => {
    const s = toNumber(args[0]!);
    if (isError(s)) return s;
    const sec = Math.round((s - Math.floor(s)) * 86400);
    return fn(sec);
  };
}

function datedif(start: number, end: number, unit: string): number | CellError {
  if (end < start) return err("#NUM!");
  const s = ymdFromSerial(start);
  const e = ymdFromSerial(end);
  switch (unit) {
    case "D":
      return end - start;
    case "Y": {
      let y = e.year - s.year;
      if (e.month < s.month || (e.month === s.month && e.day < s.day)) y -= 1;
      return y;
    }
    case "M": {
      let m = (e.year - s.year) * 12 + (e.month - s.month);
      if (e.day < s.day) m -= 1;
      return m;
    }
    case "MD": {
      if (e.day >= s.day) return e.day - s.day;
      const prevMonthDays = new Date(Date.UTC(e.year, e.month - 1, 0)).getUTCDate();
      return prevMonthDays - s.day + e.day;
    }
    case "YM": {
      let m = (e.month - s.month + 12) % 12;
      if (e.day < s.day) m = (m - 1 + 12) % 12;
      return m;
    }
    case "YD": {
      const anniversary = serialFromYMD(
        e.month < s.month || (e.month === s.month && e.day < s.day) ? e.year - 1 : e.year,
        s.month,
        s.day,
      );
      return end - anniversary;
    }
    default:
      return err("#NUM!");
  }
}
