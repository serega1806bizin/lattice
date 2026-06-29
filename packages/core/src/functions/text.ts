import { err, isBlank, isError } from "../contracts";
import type { CellError, Value } from "../contracts";
import { toNumber, toText } from "../formula/coerce";
import { formatValue } from "../number-format";
import type { FunctionDef } from "./types";
import { scalars } from "./util";

function asText(v: Value): string | CellError {
  return toText(v);
}

function intArg(args: Value[], i: number, fallback: number): number | CellError {
  if (args.length <= i) return fallback;
  const n = toNumber(args[i]!);
  return isError(n) ? n : Math.trunc(n);
}

export const TEXT_FUNCTIONS: FunctionDef[] = [
  {
    name: "LEN",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const s = asText(args[0]!);
      return isError(s) ? s : s.length;
    },
  },
  {
    name: "UPPER",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const s = asText(args[0]!);
      return isError(s) ? s : s.toUpperCase();
    },
  },
  {
    name: "LOWER",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const s = asText(args[0]!);
      return isError(s) ? s : s.toLowerCase();
    },
  },
  {
    name: "TRIM",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const s = asText(args[0]!);
      return isError(s) ? s : s.replace(/^ +| +$/g, "").replace(/ {2,}/g, " ");
    },
  },
  {
    name: "PROPER",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const s = asText(args[0]!);
      if (isError(s)) return s;
      return s.replace(/[A-Za-z]+/g, (w) => w[0]!.toUpperCase() + w.slice(1).toLowerCase());
    },
  },
  {
    name: "LEFT",
    minArgs: 1,
    maxArgs: 2,
    eager: (args) => {
      const s = asText(args[0]!);
      if (isError(s)) return s;
      const n = intArg(args, 1, 1);
      if (isError(n)) return n;
      if (n < 0) return err("#VALUE!");
      return s.slice(0, n);
    },
  },
  {
    name: "RIGHT",
    minArgs: 1,
    maxArgs: 2,
    eager: (args) => {
      const s = asText(args[0]!);
      if (isError(s)) return s;
      const n = intArg(args, 1, 1);
      if (isError(n)) return n;
      if (n < 0) return err("#VALUE!");
      return n === 0 ? "" : s.slice(Math.max(0, s.length - n));
    },
  },
  {
    name: "MID",
    minArgs: 3,
    maxArgs: 3,
    eager: (args) => {
      const s = asText(args[0]!);
      if (isError(s)) return s;
      const start = intArg(args, 1, 1);
      if (isError(start)) return start;
      const len = intArg(args, 2, 0);
      if (isError(len)) return len;
      if (start < 1 || len < 0) return err("#VALUE!");
      return s.slice(start - 1, start - 1 + len);
    },
  },
  {
    name: "REPT",
    minArgs: 2,
    maxArgs: 2,
    eager: (args) => {
      const s = asText(args[0]!);
      if (isError(s)) return s;
      const n = intArg(args, 1, 0);
      if (isError(n)) return n;
      if (n < 0) return err("#VALUE!");
      return s.repeat(n);
    },
  },
  {
    name: "FIND",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      const needle = asText(args[0]!);
      if (isError(needle)) return needle;
      const hay = asText(args[1]!);
      if (isError(hay)) return hay;
      const start = intArg(args, 2, 1);
      if (isError(start)) return start;
      if (start < 1 || start - 1 > hay.length) return err("#VALUE!");
      const idx = hay.indexOf(needle, start - 1);
      return idx < 0 ? err("#VALUE!") : idx + 1;
    },
  },
  {
    name: "SEARCH",
    minArgs: 2,
    maxArgs: 3,
    eager: (args) => {
      const needle = asText(args[0]!);
      if (isError(needle)) return needle;
      const hay = asText(args[1]!);
      if (isError(hay)) return hay;
      const start = intArg(args, 2, 1);
      if (isError(start)) return start;
      if (start < 1 || start - 1 > hay.length) return err("#VALUE!");
      const idx = hay.toLowerCase().indexOf(needle.toLowerCase(), start - 1);
      return idx < 0 ? err("#VALUE!") : idx + 1;
    },
  },
  {
    name: "SUBSTITUTE",
    minArgs: 3,
    maxArgs: 4,
    eager: (args) => {
      const text = asText(args[0]!);
      if (isError(text)) return text;
      const oldText = asText(args[1]!);
      if (isError(oldText)) return oldText;
      const newText = asText(args[2]!);
      if (isError(newText)) return newText;
      if (oldText === "") return text;
      if (args.length <= 3) return text.split(oldText).join(newText);
      const instance = intArg(args, 3, 1);
      if (isError(instance)) return instance;
      if (instance < 1) return err("#VALUE!");
      let from = 0;
      let count = 0;
      for (;;) {
        const idx = text.indexOf(oldText, from);
        if (idx < 0) return text;
        count += 1;
        if (count === instance) {
          return text.slice(0, idx) + newText + text.slice(idx + oldText.length);
        }
        from = idx + oldText.length;
      }
    },
  },
  {
    name: "VALUE",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => toNumber(args[0]!),
  },
  {
    name: "CONCAT",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      let out = "";
      for (const arg of args) {
        for (const v of scalars(arg)) {
          const s = toText(v);
          if (isError(s)) return s;
          out += s;
        }
      }
      return out;
    },
  },
  {
    name: "CONCATENATE",
    minArgs: 1,
    maxArgs: Infinity,
    eager: (args) => {
      let out = "";
      for (const arg of args) {
        const s = toText(arg);
        if (isError(s)) return s;
        out += s;
      }
      return out;
    },
  },
  {
    name: "TEXTJOIN",
    minArgs: 3,
    maxArgs: Infinity,
    eager: (args) => {
      const delim = asText(args[0]!);
      if (isError(delim)) return delim;
      const ignoreEmpty = (() => {
        const b = args[1]!;
        return typeof b === "boolean" ? b : b !== 0 && b !== "" && !isBlank(b);
      })();
      const parts: string[] = [];
      for (let i = 2; i < args.length; i++) {
        for (const v of scalars(args[i]!)) {
          if (isError(v)) return v;
          if (ignoreEmpty && isBlank(v)) continue;
          const s = toText(v);
          if (isError(s)) return s;
          if (ignoreEmpty && s === "") continue;
          parts.push(s);
        }
      }
      return parts.join(delim);
    },
  },
  {
    name: "TEXT",
    minArgs: 2,
    maxArgs: 2,
    eager: (args) => {
      const fmt = asText(args[1]!);
      if (isError(fmt)) return fmt;
      const v = args[0]!;
      if (Array.isArray(v)) return err("#VALUE!");
      if (isError(v)) return v;
      return formatValue(v, fmt);
    },
  },
  {
    name: "REPLACE",
    minArgs: 4,
    maxArgs: 4,
    eager: (args) => {
      const s = asText(args[0]!);
      if (isError(s)) return s;
      const start = intArg(args, 1, 1);
      if (isError(start)) return start;
      const len = intArg(args, 2, 0);
      if (isError(len)) return len;
      const repl = asText(args[3]!);
      if (isError(repl)) return repl;
      if (start < 1 || len < 0) return err("#VALUE!");
      return s.slice(0, start - 1) + repl + s.slice(start - 1 + len);
    },
  },
  {
    name: "EXACT",
    minArgs: 2,
    maxArgs: 2,
    eager: (args) => {
      const a = asText(args[0]!);
      if (isError(a)) return a;
      const b = asText(args[1]!);
      if (isError(b)) return b;
      return a === b;
    },
  },
  {
    name: "CHAR",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const n = intArg(args, 0, 0);
      if (isError(n)) return n;
      if (n < 1 || n > 255) return err("#VALUE!");
      return String.fromCharCode(n);
    },
  },
  {
    name: "UNICHAR",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const n = intArg(args, 0, 0);
      if (isError(n)) return n;
      if (n < 1 || n > 0x10ffff) return err("#VALUE!");
      return String.fromCodePoint(n);
    },
  },
  {
    name: "CODE",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const s = asText(args[0]!);
      if (isError(s)) return s;
      return s.length === 0 ? err("#VALUE!") : s.charCodeAt(0);
    },
  },
  {
    name: "UNICODE",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const s = asText(args[0]!);
      if (isError(s)) return s;
      return s.length === 0 ? err("#VALUE!") : (s.codePointAt(0) ?? err("#VALUE!"));
    },
  },
  {
    name: "T",
    minArgs: 1,
    maxArgs: 1,
    passErrors: true,
    eager: (args) => {
      const v = args[0]!;
      if (isError(v)) return v;
      return typeof v === "string" ? v : "";
    },
  },
  {
    name: "CLEAN",
    minArgs: 1,
    maxArgs: 1,
    eager: (args) => {
      const s = asText(args[0]!);
      // eslint-disable-next-line no-control-regex
      return isError(s) ? s : s.replace(/[\x00-\x1f]/g, "");
    },
  },
];
