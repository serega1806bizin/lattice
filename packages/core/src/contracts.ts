export const COL_COUNT = 16_384;
export const MAX_ROW = 1_048_575;
export const MAX_COL = COL_COUNT - 1;

export type CellId = number;

export type SheetId = number;

export type GCellId = number;

export const GRAPH_SHEET_STRIDE = (MAX_ROW + 1) * COL_COUNT;

export function encodeCellId(row: number, col: number): CellId {
  return row * COL_COUNT + col;
}
export function rowOf(id: CellId): number {
  return Math.floor(id / COL_COUNT);
}
export function colOf(id: CellId): number {
  return id % COL_COUNT;
}
export function encodeGCellId(sheet: SheetId, id: CellId): GCellId {
  return sheet * GRAPH_SHEET_STRIDE + id;
}
export function sheetOfG(gid: GCellId): SheetId {
  return Math.floor(gid / GRAPH_SHEET_STRIDE);
}
export function cellOfG(gid: GCellId): CellId {
  return gid % GRAPH_SHEET_STRIDE;
}

export type ErrorCode =
  | "#NULL!"
  | "#DIV/0!"
  | "#VALUE!"
  | "#REF!"
  | "#NAME?"
  | "#NUM!"
  | "#N/A"
  | "#CYCLE!"
  | "#SPILL!"
  | "#CALC!"
  | "#ERROR!";

export interface CellError {
  readonly __err: true;
  readonly code: ErrorCode;
}

export const BLANK = { __blank: true } as const;
export type Blank = typeof BLANK;

export type Scalar = number | string | boolean | CellError | Blank;

export type Value = Scalar | Scalar[][];

export type SerializableValue = number | string | boolean | { readonly __err: ErrorCode } | null;

export enum ValueType {
  Empty = 0,
  Number = 1,
  String = 2,
  Boolean = 3,
  Error = 4,
}

const ALL_ERROR_CODES: readonly ErrorCode[] = [
  "#NULL!",
  "#DIV/0!",
  "#VALUE!",
  "#REF!",
  "#NAME?",
  "#NUM!",
  "#N/A",
  "#CYCLE!",
  "#SPILL!",
  "#ERROR!",
];

const ERROR_POOL = Object.fromEntries(
  ALL_ERROR_CODES.map((code) => [code, Object.freeze({ __err: true, code })]),
) as Record<ErrorCode, CellError>;

export function err(code: ErrorCode): CellError {
  return ERROR_POOL[code];
}

export function isError(v: unknown): v is CellError {
  return typeof v === "object" && v !== null && (v as { __err?: unknown }).__err === true;
}

export function isBlank(v: unknown): v is Blank {
  return v === BLANK;
}

export function valueType(v: Scalar): ValueType {
  if (typeof v === "number") return ValueType.Number;
  if (typeof v === "string") return ValueType.String;
  if (typeof v === "boolean") return ValueType.Boolean;
  if (isError(v)) return ValueType.Error;
  return ValueType.Empty;
}

export function toSerializable(v: Scalar): SerializableValue {
  if (isError(v)) return { __err: v.code };
  if (isBlank(v)) return null;
  return v;
}

export function fromSerializable(v: SerializableValue): Scalar {
  if (v === null) return BLANK;
  if (typeof v === "object") return err(v.__err);
  return v;
}

export interface RawCellRef {
  col: number;
  row: number;
  absCol: boolean;
  absRow: boolean;
}
export interface AstCellRef extends RawCellRef {
  sheet?: string;
}

export interface RangeRef {
  from: AstCellRef;
  to: AstCellRef;
}

export interface SourceSpan {
  start: number;
  end: number;
}

export type BinOp = "+" | "-" | "*" | "/" | "^" | "&" | "=" | "<>" | "<" | ">" | "<=" | ">=";
export type UnaryOp = "+" | "-" | "%";

export type Ast =
  | { kind: "num"; value: number; span: SourceSpan }
  | { kind: "str"; value: string; span: SourceSpan }
  | { kind: "bool"; value: boolean; span: SourceSpan }
  | { kind: "err"; code: ErrorCode; span: SourceSpan }
  | { kind: "empty"; span: SourceSpan }
  | { kind: "cell"; ref: AstCellRef; span: SourceSpan }
  | { kind: "range"; from: RawCellRef; to: RawCellRef; sheet?: string; span: SourceSpan }
  | { kind: "name"; name: string; span: SourceSpan }
  | { kind: "unary"; op: UnaryOp; arg: Ast; span: SourceSpan }
  | { kind: "binary"; op: BinOp; left: Ast; right: Ast; span: SourceSpan }
  | { kind: "call"; name: string; args: Ast[]; span: SourceSpan };

export type RangeKind =
  | { kind: "rect"; r0: number; c0: number; r1: number; c1: number }
  | { kind: "full-row"; r0: number; r1: number }
  | { kind: "full-col"; c0: number; c1: number }
  | { kind: "all" };

export interface CellDelta {
  sheetId: SheetId;
  id: CellId;
  value: SerializableValue;
  type: ValueType;
}

export interface RecalcDelta {
  changed: CellDelta[];
  cyclic: Array<{ sheetId: SheetId; id: CellId }>;
  durationMs: number;
}
