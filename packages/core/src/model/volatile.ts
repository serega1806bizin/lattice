import type { Ast } from "../contracts";
import { getFunction } from "../functions/registry";

export function isVolatileAst(ast: Ast): boolean {
  let found = false;
  const walk = (n: Ast): void => {
    if (found) return;
    if (n.kind === "call") {
      if (getFunction(n.name)?.volatile) {
        found = true;
        return;
      }
      for (const a of n.args) walk(a);
    } else if (n.kind === "unary") {
      walk(n.arg);
    } else if (n.kind === "binary") {
      walk(n.left);
      walk(n.right);
    }
  };
  walk(ast);
  return found;
}
