export type BorderLineStyle = "thin" | "medium" | "thick" | "dashed" | "dotted";

export interface Border {
  style: BorderLineStyle;
  color?: string;
}

export interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  align?: "left" | "center" | "right";
  valign?: "top" | "middle" | "bottom";
  wrap?: boolean;
  indent?: number;
  color?: string;
  background?: string;
  fontFamily?: string;
  fontSize?: number;
  borderTop?: Border;
  borderRight?: Border;
  borderBottom?: Border;
  borderLeft?: Border;
}

export type NamedStyleName =
  "Normal" | "Title" | "Heading1" | "Heading2" | "Good" | "Bad" | "Neutral";

export const NAMED_STYLES: Record<NamedStyleName, CellStyle> = {
  Normal: {},
  Title: { bold: true, fontSize: 18 },
  Heading1: { bold: true, fontSize: 15, color: "#1f3864" },
  Heading2: { bold: true, fontSize: 13, color: "#2e5496" },
  Good: { background: "#c6efce", color: "#006100" },
  Bad: { background: "#ffc7ce", color: "#9c0006" },
  Neutral: { background: "#ffeb9c", color: "#9c5700" },
};

export function namedStyle(name: NamedStyleName): CellStyle {
  return { ...NAMED_STYLES[name] };
}

export class StyleTable {
  private readonly byKey = new Map<string, number>();
  private readonly styles: CellStyle[] = [];

  constructor() {
    this.intern({});
  }

  intern(style: CellStyle): number {
    const key = styleKey(style);
    const existing = this.byKey.get(key);
    if (existing !== undefined) return existing;
    const id = this.styles.length;
    this.styles.push({ ...style });
    this.byKey.set(key, id);
    return id;
  }

  get(id: number): CellStyle {
    return this.styles[id] ?? {};
  }

  get size(): number {
    return this.styles.length;
  }
}

function border(b: Border | undefined): string {
  return b ? `${b.style}:${b.color ?? ""}` : "";
}

function styleKey(s: CellStyle): string {
  return JSON.stringify([
    s.bold ?? 0,
    s.italic ?? 0,
    s.underline ?? 0,
    s.strike ?? 0,
    s.align ?? "",
    s.valign ?? "",
    s.wrap ?? 0,
    s.indent ?? 0,
    s.color ?? "",
    s.background ?? "",
    s.fontFamily ?? "",
    s.fontSize ?? 0,
    border(s.borderTop),
    border(s.borderRight),
    border(s.borderBottom),
    border(s.borderLeft),
  ]);
}
