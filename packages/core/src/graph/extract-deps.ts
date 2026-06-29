import { encodeCellId } from "../contracts";
import type { Ast, CellId } from "../contracts";
import type { Rect } from "./range-index";

export interface Precedents {
  cells: CellId[];
  ranges: Rect[];
  hasName: boolean;

  hasCrossSheet: boolean;
}

export type NameResolver = (name: string) => Rect | undefined;

export function extractDeps(ast: Ast, resolveName?: NameResolver): Precedents {
  const cells: CellId[] = [];
  const ranges: Rect[] = [];
  let hasName = false;
  let hasCrossSheet = false;

  const walk = (n: Ast): void => {
    switch (n.kind) {
      case "cell":
        if (n.ref.sheet !== undefined) {
          hasCrossSheet = true;
          return;
        }
        cells.push(encodeCellId(n.ref.row, n.ref.col));
        return;
      case "range":
        if (n.sheet !== undefined) {
          hasCrossSheet = true;
          return;
        }
        ranges.push({
          r0: Math.min(n.from.row, n.to.row),
          c0: Math.min(n.from.col, n.to.col),
          r1: Math.max(n.from.row, n.to.row),
          c1: Math.max(n.from.col, n.to.col),
        });
        return;
      case "name": {
        hasName = true;
        const target = resolveName?.(n.name);
        if (target) {
          if (target.r0 === target.r1 && target.c0 === target.c1) {
            cells.push(encodeCellId(target.r0, target.c0));
          } else {
            ranges.push(target);
          }
        }
        return;
      }
      case "unary":
        walk(n.arg);
        return;
      case "binary":
        walk(n.left);
        walk(n.right);
        return;
      case "call":
        for (const arg of n.args) walk(arg);
        return;
      default:
        return;
    }
  };

  walk(ast);
  return { cells, ranges, hasName, hasCrossSheet };
}
