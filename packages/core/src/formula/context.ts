import type { Scalar, Value } from "../contracts";

export interface EvalContext {
  getCell(col: number, row: number): Scalar;

  getRange(c0: number, r0: number, c1: number, r1: number): Scalar[][];

  getSheetCell?(sheet: string, col: number, row: number): Scalar;

  getSheetRange?(sheet: string, c0: number, r0: number, c1: number, r1: number): Scalar[][];

  resolveName?(name: string): Value | undefined;

  now?(): number;

  cell?: { row: number; col: number };
}

export type ArgThunk = () => Value;
