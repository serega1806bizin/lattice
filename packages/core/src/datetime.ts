const EPOCH = Date.UTC(1899, 11, 30);
const DAY_MS = 86_400_000;

export function serialFromYMD(year: number, month: number, day: number): number {
  return Math.round((Date.UTC(year, month - 1, day) - EPOCH) / DAY_MS);
}

export interface YMD {
  year: number;
  month: number;
  day: number;
}

export function ymdFromSerial(serial: number): YMD {
  const dt = new Date(EPOCH + Math.floor(serial) * DAY_MS);
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1, day: dt.getUTCDate() };
}

export function weekdayIndex(serial: number): number {
  return new Date(EPOCH + Math.floor(serial) * DAY_MS).getUTCDay();
}

export function addMonths(serial: number, months: number): number {
  const { year, month, day } = ymdFromSerial(serial);
  const total = year * 12 + (month - 1) + months;
  const ty = Math.floor(total / 12);
  const tm = (((total % 12) + 12) % 12) + 1;
  const lastDay = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  return serialFromYMD(ty, tm, Math.min(day, lastDay));
}

export function endOfMonth(serial: number, months: number): number {
  const { year, month } = ymdFromSerial(serial);
  return Math.round((Date.UTC(year, month + months, 0) - EPOCH) / DAY_MS);
}

export function nowSerial(nowMs: number): number {
  return (nowMs - EPOCH) / DAY_MS;
}
