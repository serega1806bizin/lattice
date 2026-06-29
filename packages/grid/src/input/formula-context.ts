const NAME_CHAR = /[A-Za-z0-9_.]/;
const NAME_START = /^[A-Za-z][A-Za-z0-9_.]*$/;
const OPERAND_BEFORE = "=+-*/^%&(,<> ";

export function funcPrefixAt(value: string, caret: number): string {
  let i = caret;
  while (i > 0 && NAME_CHAR.test(value[i - 1] ?? "")) i--;
  const word = value.slice(i, caret);
  if (!NAME_START.test(word)) return "";
  if (value[caret] === "(") return "";
  const before = value[i - 1] ?? "=";
  return OPERAND_BEFORE.includes(before) ? word : "";
}

export function argTipAt(value: string, caret: number): string {
  let depth = 0;
  for (let i = caret - 1; i >= 1; i--) {
    const ch = value[i];
    if (ch === ")") depth++;
    else if (ch === "(") {
      if (depth === 0) {
        let j = i;
        while (j > 0 && NAME_CHAR.test(value[j - 1] ?? "")) j--;
        const name = value.slice(j, i);
        return /^[A-Za-z]/.test(name) ? name : "";
      }
      depth--;
    }
  }
  return "";
}
