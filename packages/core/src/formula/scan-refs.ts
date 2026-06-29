import { parseA1 } from "../refs/a1";
import { tokenize } from "./lexer";

export interface FormulaRefSpan {
  start: number;
  end: number;
  text: string;
  r0: number;
  c0: number;
  r1: number;
  c1: number;
  single: boolean;
}

function rect(
  start: number,
  end: number,
  text: string,
  a: { row: number; col: number },
  b: { row: number; col: number },
): FormulaRefSpan {
  return {
    start,
    end,
    text,
    r0: Math.min(a.row, b.row),
    c0: Math.min(a.col, b.col),
    r1: Math.max(a.row, b.row),
    c1: Math.max(a.col, b.col),
    single: a.row === b.row && a.col === b.col,
  };
}

export function scanFormulaRefs(body: string): FormulaRefSpan[] {
  let tokens;
  try {
    tokens = tokenize(body);
  } catch {
    return [];
  }
  const refs: FormulaRefSpan[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.kind !== "ident") continue;
    const a = parseA1(t.name);
    if (!a) continue;
    const next = tokens[i + 1];
    if (next?.kind === "(") continue;

    if (next?.kind === ":") {
      const after = tokens[i + 2];
      if (after?.kind === "ident") {
        const b = parseA1(after.name);
        if (b) {
          refs.push(
            rect(t.span.start, after.span.end, body.slice(t.span.start, after.span.end), a, b),
          );
          i += 2;
          continue;
        }
      }
    }
    refs.push(rect(t.span.start, t.span.end, body.slice(t.span.start, t.span.end), a, a));
  }
  return refs;
}
