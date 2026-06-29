import type { Ast, Value } from "../contracts";
import type { ArgThunk, EvalContext } from "../formula/context";

export type EagerFn = (args: Value[], ctx: EvalContext) => Value;
export type LazyFn = (args: ArgThunk[], ctx: EvalContext) => Value;

export type RawFn = (args: Ast[], ctx: EvalContext, ev: (a: Ast) => Value) => Value;

export interface FunctionDef {
  name: string;
  minArgs: number;
  maxArgs: number;
  volatile?: boolean;
  passErrors?: boolean;
  eager?: EagerFn;
  lazy?: LazyFn;
  raw?: RawFn;
}
