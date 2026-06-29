import type { Scalar } from "./contracts";

const DOW_ABBR = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DOW_FULL = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MON_ABBR = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const MON_FULL = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
const LISTS = [DOW_ABBR, DOW_FULL, MON_ABBR, MON_FULL];

function matchList(s: string): { list: string[]; index: number } | null {
  const lower = s.toLowerCase();
  for (const list of LISTS) {
    const index = list.indexOf(lower);
    if (index >= 0) return { list, index };
  }
  return null;
}

function applyCase(word: string, sample: string): string {
  if (sample === sample.toUpperCase()) return word.toUpperCase();
  if (sample[0] === sample[0]?.toUpperCase()) return word[0]!.toUpperCase() + word.slice(1);
  return word;
}

export function detectSeries(seed: Scalar[], count: number): Scalar[] {
  if (count <= 0 || seed.length === 0) return [];

  if (seed.every((v) => typeof v === "number")) {
    const ns = seed as number[];
    const step = ns.length >= 2 ? ns[ns.length - 1]! - ns[ns.length - 2]! : 1;
    const out: Scalar[] = [];
    let last = ns[ns.length - 1]!;
    for (let i = 0; i < count; i++) {
      last += step;
      out.push(last);
    }
    return out;
  }

  if (seed.every((v) => typeof v === "string")) {
    const lastStr = seed[seed.length - 1] as string;
    const lm = matchList(lastStr);
    if (lm) {
      const out: Scalar[] = [];
      let idx = lm.index;
      for (let i = 0; i < count; i++) {
        idx = (idx + 1) % lm.list.length;
        out.push(applyCase(lm.list[idx]!, lastStr));
      }
      return out;
    }
    const m = /^(.*?)(\d+)$/.exec(lastStr);
    if (m) {
      const prefix = m[1]!;
      let n = Number(m[2]);
      let step = 1;
      if (seed.length >= 2) {
        const prev = /^(.*?)(\d+)$/.exec(seed[seed.length - 2] as string);
        if (prev && prev[1] === prefix) step = n - Number(prev[2]);
      }
      const out: Scalar[] = [];
      for (let i = 0; i < count; i++) {
        n += step;
        out.push(prefix + n);
      }
      return out;
    }
  }

  const out: Scalar[] = [];
  for (let i = 0; i < count; i++) out.push(seed[i % seed.length]!);
  return out;
}
