import { MAX_COL } from "./contracts";

export function columnName(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index > MAX_COL) {
    throw new RangeError(`column index out of range: ${index}`);
  }
  let n = index;
  let name = "";
  do {
    name = String.fromCharCode(65 + (n % 26)) + name;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return name;
}

export function columnIndex(name: string): number | null {
  if (!/^[A-Za-z]{1,3}$/.test(name)) return null;
  let n = 0;
  for (const ch of name.toUpperCase()) {
    n = n * 26 + (ch.charCodeAt(0) - 64);
  }
  const index = n - 1;
  return index > MAX_COL ? null : index;
}
