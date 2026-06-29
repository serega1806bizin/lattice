import type { Sheet } from "@lattice/core";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ["Ava", "Liam", "Noah", "Emma", "Olivia", "Ethan", "Mia", "Lucas", "Aria", "Leo"];
const CITY = [
  "Kyiv",
  "Lviv",
  "Odesa",
  "Berlin",
  "Paris",
  "Tokyo",
  "Madrid",
  "Rome",
  "Oslo",
  "Porto",
];

export function fillDemoSheet(sheet: Sheet, rows: number): void {
  const header = ["id", "name", "city", "age", "score", "active"];
  header.forEach((h, c) => sheet.set(0, c, h));

  const rnd = mulberry32(1806);
  for (let r = 1; r <= rows; r++) {
    const initial = String.fromCharCode(65 + Math.floor(rnd() * 26));
    sheet.set(r, 0, String(r));
    sheet.set(r, 1, `${FIRST[Math.floor(rnd() * FIRST.length)]!} ${initial}.`);
    sheet.set(r, 2, CITY[Math.floor(rnd() * CITY.length)]!);
    sheet.set(r, 3, String(18 + Math.floor(rnd() * 50)));
    sheet.set(r, 4, (rnd() * 100).toFixed(2));
    sheet.set(r, 5, rnd() > 0.5 ? "TRUE" : "FALSE");
  }
}
