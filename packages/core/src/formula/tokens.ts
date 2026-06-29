import type { ErrorCode, SourceSpan } from "../contracts";

export type OpKind =
  | "("
  | ")"
  | ","
  | ":"
  | "+"
  | "-"
  | "*"
  | "/"
  | "^"
  | "%"
  | "&"
  | "="
  | "<>"
  | "<"
  | ">"
  | "<="
  | ">="
  | "!"
  | "eof";

export type Token =
  | { kind: "num"; value: number; span: SourceSpan }
  | { kind: "str"; value: string; span: SourceSpan }
  | { kind: "bool"; value: boolean; span: SourceSpan }
  | { kind: "err"; code: ErrorCode; span: SourceSpan }
  | { kind: "ident"; name: string; span: SourceSpan }
  | { kind: OpKind; span: SourceSpan };
