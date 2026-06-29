import { ymdFromSerial } from "./datetime";

export interface FormattedValue {
  text: string;
  color?: string;
}

function round15(n: number): number {
  return Number.isFinite(n) ? Number(n.toPrecision(15)) : n;
}

const COLORS: Record<string, string> = {
  BLACK: "#000000",
  WHITE: "#ffffff",
  RED: "#ff0000",
  GREEN: "#008000",
  BLUE: "#0000ff",
  YELLOW: "#ffff00",
  MAGENTA: "#ff00ff",
  CYAN: "#00ffff",
};

interface Section {
  pattern: string;
  color?: string;
}

function splitSections(fmt: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (let i = 0; i < fmt.length; i++) {
    const c = fmt[i]!;
    if (c === '"') {
      const end = fmt.indexOf('"', i + 1);
      const j = end < 0 ? fmt.length : end;
      cur += fmt.slice(i, j + 1);
      i = j;
    } else if (c === "[") {
      const end = fmt.indexOf("]", i + 1);
      const j = end < 0 ? fmt.length : end;
      cur += fmt.slice(i, j + 1);
      i = j;
    } else if (c === "\\") {
      cur += c + (fmt[i + 1] ?? "");
      i += 1;
    } else if (c === ";") {
      out.push(cur);
      cur = "";
    } else {
      cur += c;
    }
  }
  out.push(cur);
  return out;
}

function parseSection(raw: string): Section {
  let pattern = raw;
  let color: string | undefined;
  const re = /\[([^\]]*)\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const inner = m[1]!.toUpperCase();
    if (COLORS[inner]) {
      color = COLORS[inner];
      pattern = pattern.replace(m[0], "");
    } else if (/^COLOR\d+$/.test(inner)) {
      pattern = pattern.replace(m[0], "");
    } else if (/^[<>=]/.test(inner)) {
      pattern = pattern.replace(m[0], "");
    }
  }
  const sec: Section = { pattern };
  if (color) sec.color = color;
  return sec;
}

function literal(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === '"') {
      const end = s.indexOf('"', i + 1);
      const j = end < 0 ? s.length : end;
      out += s.slice(i + 1, j);
      i = j;
    } else if (c === "\\") {
      out += s[i + 1] ?? "";
      i += 1;
    } else if (c === "_") {
      out += " ";
      i += 1;
    } else if (c === "*") {
      i += 1;
    } else {
      out += c;
    }
  }
  return out;
}

const PLACEHOLDER = /[0#?]/;

function formatNumeric(absVal: number, run: string, scale: number): string {
  const v = round15(absVal * scale);
  const dot = run.indexOf(".");
  const intTok = dot < 0 ? run : run.slice(0, dot);
  const fracTok = dot < 0 ? "" : run.slice(dot + 1);
  const maxFrac = (fracTok.match(/[0#?]/g) ?? []).length;
  const minFrac = (fracTok.match(/0/g) ?? []).length;
  const minInt = (intTok.match(/0/g) ?? []).length;
  const grouping = intTok.includes(",");

  const fixed = v.toFixed(maxFrac);
  const parts = fixed.split(".");
  let ip = parts[0] ?? "0";
  let fp = parts[1] ?? "";
  if (maxFrac > minFrac) {
    fp = fp.replace(/0+$/, "");
    while (fp.length < minFrac) fp += "0";
  }
  if (minInt === 0 && ip === "0") ip = "";
  else while (ip.length < minInt) ip = `0${ip}`;
  if (grouping) ip = ip.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  let body = fp.length ? `${ip}.${fp}` : ip;
  if (body === "" || body === ".") body = "0";
  return body;
}

function formatScientific(absVal: number, mantRun: string, expTok: string, scale: number): string {
  const dot = mantRun.indexOf(".");
  const decimals = dot < 0 ? 0 : (mantRun.slice(dot + 1).match(/[0#?]/g) ?? []).length;
  const expDigits = (expTok.match(/0/g) ?? []).length || 2;
  const forceSign = expTok.includes("+");
  const e = round15(absVal * scale).toExponential(decimals);
  const [mant, expRaw] = e.split("e");
  const exp = Number(expRaw);
  const sign = exp < 0 ? "-" : forceSign ? "+" : "";
  return `${mant}E${sign}${String(Math.abs(exp)).padStart(expDigits, "0")}`;
}

function renderNumberSection(pattern: string, absVal: number): string {
  const scale = Math.pow(100, (pattern.match(/%/g) ?? []).length);

  const sci = /([0#?][0#?,.]*)[eE]([+-]?[0#?]+)/.exec(pattern);
  if (sci) {
    const before = pattern.slice(0, sci.index);
    const after = pattern.slice(sci.index + sci[0].length);
    return literal(before) + formatScientific(absVal, sci[1]!, sci[2]!, scale) + literal(after);
  }

  let start = -1;
  let end = -1;
  for (let i = 0; i < pattern.length; i++) {
    if (PLACEHOLDER.test(pattern[i]!)) {
      if (start < 0) start = i;
      end = i;
    }
  }
  if (start < 0) {
    return literal(pattern);
  }

  let runEnd = end;
  if (pattern[end + 1] === "." || pattern[start - 1] === ".") {
    // handled below by scanning contiguous run chars
  }

  let runStart = start;
  while (runStart > 0 && /[0#?.,]/.test(pattern[runStart - 1]!)) runStart -= 1;
  while (runEnd < pattern.length - 1 && /[0#?.,]/.test(pattern[runEnd + 1]!)) runEnd += 1;

  const prefix = pattern.slice(0, runStart);
  const run = pattern.slice(runStart, runEnd + 1);
  const suffix = pattern.slice(runEnd + 1);
  return literal(prefix) + formatNumeric(absVal, run, scale) + literal(suffix);
}

const DATE_TOKEN =
  /(yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s|am\/pm|a\/p|\[h+\]|\[m+\]|\[s+\])/i;

function isDateSection(pattern: string): boolean {
  if (/(\[h+\]|\[m+\]|\[s+\]|am\/pm|a\/p|[yhsd])/i.test(pattern)) return true;

  return /m/i.test(pattern) && !/[0#?]/.test(pattern);
}

interface TimeParts {
  year: number;
  month: number;
  day: number;
  h24: number;
  min: number;
  sec: number;
  elapsedH: number;
  elapsedM: number;
  elapsedS: number;
}

function timeParts(serial: number): TimeParts {
  const { year, month, day } = ymdFromSerial(serial);
  const secOfDay = Math.round((serial - Math.floor(serial)) * 86400);
  return {
    year,
    month,
    day,
    h24: Math.floor(secOfDay / 3600) % 24,
    min: Math.floor(secOfDay / 60) % 60,
    sec: secOfDay % 60,
    elapsedH: Math.floor(serial * 24),
    elapsedM: Math.floor(serial * 1440),
    elapsedS: Math.floor(serial * 86400),
  };
}

function pad(n: number, w: number): string {
  return String(n).padStart(w, "0");
}

function renderDateSection(pattern: string, serial: number): string {
  const t = timeParts(serial);
  const ampm = /am\/pm|a\/p/i.test(pattern);
  const tokens: string[] = [];
  let rest = pattern;
  while (rest.length > 0) {
    if (rest[0] === '"') {
      const end = rest.indexOf('"', 1);
      const j = end < 0 ? rest.length : end;
      tokens.push(rest.slice(0, j + 1));
      rest = rest.slice(j + 1);
      continue;
    }
    if (rest[0] === "\\") {
      tokens.push(rest.slice(0, 2));
      rest = rest.slice(2);
      continue;
    }
    const m = DATE_TOKEN.exec(rest);
    if (m && m.index === 0) {
      tokens.push(m[0]);
      rest = rest.slice(m[0].length);
    } else {
      tokens.push(rest[0]!);
      rest = rest.slice(1);
    }
  }

  const isM = (tk: string): boolean => /^m+$/i.test(tk);
  const isLetterTok = (tk: string): boolean => DATE_TOKEN.test(tk) && tk[0] !== "[";
  const minuteFlags = tokens.map(() => false);
  for (let i = 0; i < tokens.length; i++) {
    if (!isM(tokens[i]!)) continue;

    let prev = i - 1;
    while (prev >= 0 && !isLetterTok(tokens[prev]!)) prev -= 1;
    let next = i + 1;
    while (next < tokens.length && !isLetterTok(tokens[next]!)) next += 1;
    const prevIsH = prev >= 0 && /^h+$/i.test(tokens[prev]!);
    const nextIsS = next < tokens.length && /^s+$/i.test(tokens[next]!);
    if (prevIsH || nextIsS) minuteFlags[i] = true;
  }

  let out = "";
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i]!;
    const low = tk.toLowerCase();
    if (tk[0] === '"') {
      out += tk.slice(1, -1);
    } else if (tk[0] === "\\") {
      out += tk[1] ?? "";
    } else if (/^\[h+\]$/i.test(tk)) {
      out += pad(t.elapsedH, tk.length - 2);
    } else if (/^\[m+\]$/i.test(tk)) {
      out += pad(t.elapsedM, tk.length - 2);
    } else if (/^\[s+\]$/i.test(tk)) {
      out += pad(t.elapsedS, tk.length - 2);
    } else if (low === "am/pm" || low === "a/p") {
      const pm = t.h24 >= 12;
      out += low === "a/p" ? (pm ? "P" : "A") : pm ? "PM" : "AM";
    } else if (low === "yyyy") {
      out += String(t.year);
    } else if (low === "yy") {
      out += pad(t.year % 100, 2);
    } else if (low === "mmmm") {
      out += MONTHS[t.month - 1];
    } else if (low === "mmm") {
      out += MONTHS[t.month - 1]!.slice(0, 3);
    } else if (low === "dddd") {
      out += WEEKDAYS[new Date(Date.UTC(t.year, t.month - 1, t.day)).getUTCDay()];
    } else if (low === "ddd") {
      out += WEEKDAYS[new Date(Date.UTC(t.year, t.month - 1, t.day)).getUTCDay()]!.slice(0, 3);
    } else if (low === "dd") {
      out += pad(t.day, 2);
    } else if (low === "d") {
      out += String(t.day);
    } else if (low === "hh") {
      out += pad(ampm ? t.h24 % 12 || 12 : t.h24, 2);
    } else if (low === "h") {
      out += String(ampm ? t.h24 % 12 || 12 : t.h24);
    } else if (low === "ss") {
      out += pad(t.sec, 2);
    } else if (low === "s") {
      out += String(t.sec);
    } else if (isM(tk) && minuteFlags[i]) {
      out += tk.length >= 2 ? pad(t.min, 2) : String(t.min);
    } else if (low === "mm") {
      out += pad(t.month, 2);
    } else if (low === "m") {
      out += String(t.month);
    } else {
      out += tk;
    }
  }
  return out;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const CACHE = new Map<string, (n: number) => FormattedValue>();

function build(fmt: string): (n: number) => FormattedValue {
  const sections = splitSections(fmt).map(parseSection);
  const pos = sections[0]!;
  const neg = sections[1];
  const zero = sections[2];

  const renderOne = (sec: Section, magnitude: number): FormattedValue => {
    const text = isDateSection(sec.pattern)
      ? renderDateSection(sec.pattern, magnitude)
      : renderNumberSection(sec.pattern, magnitude);
    return sec.color ? { text, color: sec.color } : { text };
  };

  return (value: number) => {
    if (value > 0) return renderOne(pos, value);
    if (value < 0) {
      if (neg) return renderOne(neg, Math.abs(value));
      const r = renderOne(pos, Math.abs(value));
      return { ...r, text: `-${r.text}` };
    }
    return renderOne(zero ?? pos, 0);
  };
}

export function compileFormatString(fmt: string): (n: number) => FormattedValue {
  let f = CACHE.get(fmt);
  if (!f) {
    f = build(fmt);
    CACHE.set(fmt, f);
  }
  return f;
}

export function applyTextSection(fmt: string, value: string): string | undefined {
  const sections = splitSections(fmt);
  const text =
    sections.length >= 4 ? sections[3]! : sections.length === 1 ? sections[0]! : undefined;
  if (text === undefined || !text.includes("@")) return undefined;
  const { pattern } = parseSection(text);
  return literal(pattern.replace(/@/g, `"${value}"`));
}
