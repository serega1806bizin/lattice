import type { ErrorCode } from "../contracts";
import { FormulaError } from "./errors";
import type { OpKind, Token } from "./tokens";

const ERROR_CODES: readonly ErrorCode[] = [
  "#DIV/0!",
  "#VALUE!",
  "#NAME?",
  "#REF!",
  "#NUM!",
  "#NULL!",
  "#SPILL!",
  "#CYCLE!",
  "#CALC!",
  "#ERROR!",
  "#N/A",
];

const isDigit = (c: string): boolean => c >= "0" && c <= "9";
const isLetter = (c: string): boolean => (c >= "A" && c <= "Z") || (c >= "a" && c <= "z");
const isWordStart = (c: string): boolean => isLetter(c) || c === "_" || c === "$";
const isWordChar = (c: string): boolean =>
  isLetter(c) || isDigit(c) || c === "_" || c === "." || c === "$";

export function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  const n = src.length;
  let i = 0;

  while (i < n) {
    const c = src[i]!;
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      i++;
      continue;
    }
    const start = i;

    if (isDigit(c) || (c === "." && isDigit(src[i + 1] ?? ""))) {
      i++;
      while (i < n && isDigit(src[i]!)) i++;
      if (src[i] === ".") {
        i++;
        while (i < n && isDigit(src[i]!)) i++;
      }
      if (src[i] === "e" || src[i] === "E") {
        let j = i + 1;
        if (src[j] === "+" || src[j] === "-") j++;
        if (isDigit(src[j] ?? "")) {
          i = j + 1;
          while (i < n && isDigit(src[i]!)) i++;
        }
      }
      tokens.push({ kind: "num", value: Number(src.slice(start, i)), span: { start, end: i } });
      continue;
    }

    if (c === "'") {
      i++;
      let name = "";
      for (;;) {
        if (i >= n) throw new FormulaError("unterminated sheet name", start);
        const ch = src[i]!;
        if (ch === "'") {
          if (src[i + 1] === "'") {
            name += "'";
            i += 2;
            continue;
          }
          i++;
          break;
        }
        name += ch;
        i++;
      }
      tokens.push({ kind: "ident", name, span: { start, end: i } });
      continue;
    }

    if (c === '"') {
      i++;
      let value = "";
      for (;;) {
        if (i >= n) throw new FormulaError("unterminated string", start);
        const ch = src[i]!;
        if (ch === '"') {
          if (src[i + 1] === '"') {
            value += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        value += ch;
        i++;
      }
      tokens.push({ kind: "str", value, span: { start, end: i } });
      continue;
    }

    if (c === "#") {
      const rest = src.slice(i);
      const code = ERROR_CODES.find((e) => rest.toUpperCase().startsWith(e));
      if (!code) throw new FormulaError("unknown error literal", start);
      i += code.length;
      tokens.push({ kind: "err", code, span: { start, end: i } });
      continue;
    }

    if (isWordStart(c)) {
      i++;
      while (i < n && isWordChar(src[i]!)) i++;
      const text = src.slice(start, i);
      const upper = text.toUpperCase();
      if (upper === "TRUE") tokens.push({ kind: "bool", value: true, span: { start, end: i } });
      else if (upper === "FALSE")
        tokens.push({ kind: "bool", value: false, span: { start, end: i } });
      else tokens.push({ kind: "ident", name: text, span: { start, end: i } });
      continue;
    }

    const two = src.slice(i, i + 2);
    if (two === "<>" || two === "<=" || two === ">=") {
      i += 2;
      tokens.push({ kind: two as OpKind, span: { start, end: i } });
      continue;
    }
    if ("()+-*/^%&=<>,:!".includes(c)) {
      i++;
      tokens.push({ kind: c as OpKind, span: { start, end: i } });
      continue;
    }

    throw new FormulaError(`unexpected character '${c}'`, start);
  }

  tokens.push({ kind: "eof", span: { start: n, end: n } });
  return tokens;
}
