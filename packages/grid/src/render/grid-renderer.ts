import { columnName, formatValueRich, isBlank, ValueType } from "@lattice/core";
import type { Border, CellStyle, Decoration, FormatTable, Sheet } from "@lattice/core";
import type { SelRect } from "../input/selection";
import { TextCache } from "./text-cache";
import { cellScreenStart } from "./viewport";

export interface GridTheme {
  font: string;
  textColor: string;
  background: string;
  gridLine: string;
  freezeLine: string;
  headerBg: string;
  headerActiveBg: string;
  headerText: string;
  selectionStroke: string;
  selectionFill: string;
}

export const DEFAULT_THEME: GridTheme = {
  font: "12px system-ui, -apple-system, sans-serif",
  textColor: "#1a1a1a",
  background: "#ffffff",
  gridLine: "#e3e3e3",
  freezeLine: "#9aa0a6",
  headerBg: "#f5f5f5",
  headerActiveBg: "#e0e7ff",
  headerText: "#555",
  selectionStroke: "#1a73e8",
  selectionFill: "rgba(26,115,232,0.10)",
};

export interface SelectionView {
  rect: SelRect;
  activeRow: number;
  activeCol: number;
}

export interface RefHighlight {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
  color: string;
}

export interface PaintParams {
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  headerWidth: number;
  headerHeight: number;
  scrollX: number;
  scrollY: number;
  frozenRows: number;
  frozenCols: number;
  sheet: Sheet;
  styleAt: (row: number, col: number) => CellStyle | undefined;
  formats: FormatTable;
  selection: SelectionView | null;
  highlightRefs?: readonly RefHighlight[];
  showGridlines?: boolean;
  headings?: boolean;
  invalidAt?: (row: number, col: number) => boolean;
  decorationAt?: (row: number, col: number) => Decoration | undefined;
  mergedAt?: (
    row: number,
    col: number,
  ) => { r0: number; c0: number; r1: number; c1: number } | undefined;
  commentAt?: (row: number, col: number) => boolean;
}

const DEFAULT_FONT_FAMILY = "system-ui, -apple-system, sans-serif";
const DEFAULT_FONT_SIZE = 12;
const CELL_PAD = 4;
const ICON_BOX = 16;
const INDENT_STEP = 8;
const DATA_BAR_ALPHA = 0.45;
const VALIDATION_MARK = 7;
const COMMENT_MARK = 6;
const HIGHLIGHT_ALPHA = 0.1;
const FILL_HANDLE = 6;
const UNDERLINE_RATIO = 0.4;
const DECORATION_WIDTH_DIV = 14;

function fontFor(style: CellStyle | undefined, base: string): string {
  if (!style || (!style.bold && !style.italic && !style.fontSize && !style.fontFamily)) return base;
  const size = style.fontSize ?? DEFAULT_FONT_SIZE;
  const family = style.fontFamily ?? DEFAULT_FONT_FAMILY;
  return `${style.italic ? "italic " : ""}${style.bold ? "bold " : ""}${size}px ${family}`;
}

function borderMetrics(b: Border): { width: number; dash: number[] } {
  switch (b.style) {
    case "medium":
      return { width: 2, dash: [] };
    case "thick":
      return { width: 3, dash: [] };
    case "dashed":
      return { width: 1, dash: [4, 2] };
    case "dotted":
      return { width: 1, dash: [1, 2] };
    default:
      return { width: 1, dash: [] };
  }
}

function line(ctx: CanvasRenderingContext2D, x1: number, y: number, x2: number): void {
  ctx.beginPath();
  ctx.moveTo(x1, Math.round(y) + 0.5);
  ctx.lineTo(x2, Math.round(y) + 0.5);
  ctx.stroke();
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class GridRenderer {
  private readonly textCache = new TextCache();

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly theme: GridTheme = DEFAULT_THEME,
  ) {}

  paint(p: PaintParams): void {
    const { ctx, theme } = this;
    const { cssWidth: W, cssHeight: H, dpr, headerWidth: HW, headerHeight: HH } = p;
    const cols = p.sheet.colWidths;
    const rows = p.sheet.rowHeights;
    const bodyW = Math.max(0, W - HW);
    const bodyH = Math.max(0, H - HH);
    const fCols = Math.min(p.frozenCols, cols.count);
    const fRows = Math.min(p.frozenRows, rows.count);
    const frozenW = cols.offsetOf(fCols);
    const frozenH = rows.offsetOf(fRows);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = theme.background;
    ctx.fillRect(0, 0, W, H);

    const fsc = Math.max(fCols, cols.indexAt(frozenW + p.scrollX));
    const lsc = cols.indexAt(frozenW + p.scrollX + Math.max(0, bodyW - frozenW));
    const fsr = Math.max(fRows, rows.indexAt(frozenH + p.scrollY));
    const lsr = rows.indexAt(frozenH + p.scrollY + Math.max(0, bodyH - frozenH));

    const scrollW = Math.max(0, bodyW - frozenW);
    const scrollH = Math.max(0, bodyH - frozenH);
    const ox = HW + frozenW;
    const oy = HH + frozenH;

    // four frozen-pane quadrants; with no freeze this collapses to one bottom-right block
    if (fRows > 0 && fCols > 0)
      this.drawBlock(p, 0, fRows - 1, 0, fCols - 1, 0, 0, { x: HW, y: HH, w: frozenW, h: frozenH });
    if (fRows > 0 && scrollW > 0)
      this.drawBlock(p, 0, fRows - 1, fsc, lsc, p.scrollX, 0, {
        x: ox,
        y: HH,
        w: scrollW,
        h: frozenH,
      });
    if (fCols > 0 && scrollH > 0)
      this.drawBlock(p, fsr, lsr, 0, fCols - 1, 0, p.scrollY, {
        x: HW,
        y: oy,
        w: frozenW,
        h: scrollH,
      });
    if (scrollW > 0 && scrollH > 0)
      this.drawBlock(p, fsr, lsr, fsc, lsc, p.scrollX, p.scrollY, {
        x: ox,
        y: oy,
        w: scrollW,
        h: scrollH,
      });

    if (p.headings !== false) {
      this.paintHeaders(p, fCols, fRows, frozenW, frozenH, fsc, lsc, fsr, lsr, bodyW, bodyH);
    }
    this.paintFreezeLines(p, frozenW, frozenH, bodyW, bodyH);
  }

  private drawBlock(
    p: PaintParams,
    rLo: number,
    rHi: number,
    cLo: number,
    cHi: number,
    sx: number,
    sy: number,
    clip: Rect,
  ): void {
    if (rLo > rHi || cLo > cHi || clip.w <= 0 || clip.h <= 0) return;
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(clip.x, clip.y, clip.w, clip.h);
    ctx.clip();

    this.drawBackgrounds(p, rLo, rHi, cLo, cHi, sx, sy);
    if (p.showGridlines !== false) this.drawGridLines(p, rLo, rHi, cLo, cHi, sx, sy, clip);
    if (p.mergedAt) this.drawMerges(p, rLo, rHi, cLo, cHi, sx, sy);
    this.drawBorders(p, rLo, rHi, cLo, cHi, sx, sy);
    this.drawContent(p, rLo, rHi, cLo, cHi, sx, sy);
    this.drawHighlights(p, sx, sy);
    this.drawSelection(p, sx, sy);

    ctx.restore();
  }

  private drawBackgrounds(
    p: PaintParams,
    rLo: number,
    rHi: number,
    cLo: number,
    cHi: number,
    sx: number,
    sy: number,
  ): void {
    const { ctx } = this;
    const { headerWidth: HW, headerHeight: HH } = p;
    const cols = p.sheet.colWidths;
    const rows = p.sheet.rowHeights;
    for (let r = rLo; r <= rHi; r++) {
      for (let c = cLo; c <= cHi; c++) {
        const bx = HW + cols.offsetOf(c) - sx;
        const by = HH + rows.offsetOf(r) - sy;
        const bg = p.styleAt(r, c)?.background;
        if (bg) {
          ctx.fillStyle = bg;
          ctx.fillRect(bx, by, cols.size(c), rows.size(r));
        }
        const bar = p.decorationAt?.(r, c)?.dataBar;
        if (bar) {
          ctx.globalAlpha = DATA_BAR_ALPHA;
          ctx.fillStyle = bar.color;
          ctx.fillRect(
            bx + 1,
            by + 2,
            Math.max(0, (cols.size(c) - 2) * bar.fraction),
            rows.size(r) - 4,
          );
          ctx.globalAlpha = 1;
        }
      }
    }
  }

  private drawGridLines(
    p: PaintParams,
    rLo: number,
    rHi: number,
    cLo: number,
    cHi: number,
    sx: number,
    sy: number,
    clip: Rect,
  ): void {
    const { ctx, theme } = this;
    const { headerWidth: HW, headerHeight: HH } = p;
    const cols = p.sheet.colWidths;
    const rows = p.sheet.rowHeights;
    ctx.strokeStyle = theme.gridLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = cLo; c <= cHi + 1; c++) {
      const x = Math.round(HW + cols.offsetOf(c) - sx) + 0.5;
      ctx.moveTo(x, clip.y);
      ctx.lineTo(x, clip.y + clip.h);
    }
    for (let r = rLo; r <= rHi + 1; r++) {
      const y = Math.round(HH + rows.offsetOf(r) - sy) + 0.5;
      ctx.moveTo(clip.x, y);
      ctx.lineTo(clip.x + clip.w, y);
    }
    ctx.stroke();
  }

  private drawMerges(
    p: PaintParams,
    rLo: number,
    rHi: number,
    cLo: number,
    cHi: number,
    sx: number,
    sy: number,
  ): void {
    const { ctx, theme } = this;
    const { headerWidth: HW, headerHeight: HH } = p;
    const cols = p.sheet.colWidths;
    const rows = p.sheet.rowHeights;
    for (let r = rLo; r <= rHi; r++) {
      for (let c = cLo; c <= cHi; c++) {
        const m = p.mergedAt?.(r, c);
        if (!m || m.r0 !== r || m.c0 !== c) continue;
        const mx = HW + cols.offsetOf(m.c0) - sx;
        const my = HH + rows.offsetOf(m.r0) - sy;
        const mw = cols.offsetOf(m.c1) + cols.size(m.c1) - cols.offsetOf(m.c0);
        const mh = rows.offsetOf(m.r1) + rows.size(m.r1) - rows.offsetOf(m.r0);
        ctx.fillStyle = p.styleAt(r, c)?.background ?? theme.background;
        ctx.fillRect(mx + 1, my + 1, mw - 1, mh - 1);
      }
    }
  }

  private drawBorders(
    p: PaintParams,
    rLo: number,
    rHi: number,
    cLo: number,
    cHi: number,
    sx: number,
    sy: number,
  ): void {
    const { headerWidth: HW, headerHeight: HH } = p;
    const cols = p.sheet.colWidths;
    const rows = p.sheet.rowHeights;
    for (let r = rLo; r <= rHi; r++) {
      for (let c = cLo; c <= cHi; c++) {
        const st = p.styleAt(r, c);
        if (!st?.borderTop && !st?.borderRight && !st?.borderBottom && !st?.borderLeft) continue;
        const bx = HW + cols.offsetOf(c) - sx;
        const by = HH + rows.offsetOf(r) - sy;
        const bw = cols.size(c);
        const bh = rows.size(r);
        this.drawBorder(st.borderTop, bx, by, bx + bw, by);
        this.drawBorder(st.borderBottom, bx, by + bh, bx + bw, by + bh);
        this.drawBorder(st.borderLeft, bx, by, bx, by + bh);
        this.drawBorder(st.borderRight, bx + bw, by, bx + bw, by + bh);
      }
    }
  }

  private drawCellMarkers(p: PaintParams, r: number, c: number, cellLeft: number, y: number): void {
    const { ctx } = this;
    if (p.invalidAt?.(r, c)) {
      ctx.fillStyle = "#e37400";
      ctx.beginPath();
      ctx.moveTo(cellLeft, y);
      ctx.lineTo(cellLeft + VALIDATION_MARK, y);
      ctx.lineTo(cellLeft, y + VALIDATION_MARK);
      ctx.closePath();
      ctx.fill();
    }
    if (p.commentAt?.(r, c)) {
      const cmx = cellLeft + p.sheet.colWidths.size(c);
      ctx.fillStyle = "#c00000";
      ctx.beginPath();
      ctx.moveTo(cmx - COMMENT_MARK, y);
      ctx.lineTo(cmx, y);
      ctx.lineTo(cmx, y + COMMENT_MARK);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawContent(
    p: PaintParams,
    rLo: number,
    rHi: number,
    cLo: number,
    cHi: number,
    sx: number,
    sy: number,
  ): void {
    const { ctx, theme, textCache } = this;
    const { headerWidth: HW, headerHeight: HH } = p;
    const cols = p.sheet.colWidths;
    const rows = p.sheet.rowHeights;
    for (let r = rLo; r <= rHi; r++) {
      const y = HH + rows.offsetOf(r) - sy;
      const h = rows.size(r);
      for (let c = cLo; c <= cHi; c++) {
        const cell = p.sheet.get(r, c);
        const merge = p.mergedAt?.(r, c);
        if (merge && (merge.r0 !== r || merge.c0 !== c)) continue;
        const cellLeft = HW + cols.offsetOf(c) - sx;
        this.drawCellMarkers(p, r, c, cellLeft, y);
        if (!cell || isBlank(cell.value)) continue;
        const fmt = cell.numFmtId ? p.formats.get(cell.numFmtId) : undefined;
        const rich = formatValueRich(cell.value, fmt);
        const text = rich.text;
        if (text === "") continue;
        const x = cellLeft;
        const w = merge
          ? cols.offsetOf(merge.c1) + cols.size(merge.c1) - cols.offsetOf(merge.c0)
          : cols.size(c);
        const cellH = merge
          ? rows.offsetOf(merge.r1) + rows.size(merge.r1) - rows.offsetOf(merge.r0)
          : h;
        const avail = w - CELL_PAD * 2;
        const isNumber = cell.type === ValueType.Number;
        const centered = cell.type === ValueType.Boolean || cell.type === ValueType.Error;
        const style = p.styleAt(r, c);
        const font = fontFor(style, theme.font);
        const size = style?.fontSize ?? DEFAULT_FONT_SIZE;
        const icon = p.decorationAt?.(r, c)?.icon;
        const iconW = icon ? ICON_BOX : 0;
        const indent = (style?.indent ?? 0) * INDENT_STEP;

        const valign = style?.valign;
        let ty: number;
        if (valign === "top") {
          ctx.textBaseline = "top";
          ty = y + CELL_PAD;
        } else if (valign === "bottom") {
          ctx.textBaseline = "bottom";
          ty = y + cellH - CELL_PAD;
        } else {
          ctx.textBaseline = "middle";
          ty = y + cellH / 2;
        }
        const cy = valign === "top" ? ty + size / 2 : valign === "bottom" ? ty - size / 2 : ty;

        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, cellH);
        ctx.clip();
        ctx.font = font;
        ctx.fillStyle = rich.color ?? style?.color ?? theme.textColor;
        if (icon) {
          ctx.textAlign = "left";
          ctx.fillText(icon, x + CELL_PAD, ty);
        }
        const align = style?.align;
        let drawX: number;
        let textW = 0;
        if (isNumber && textCache.measure(ctx, text, font) > avail) {
          ctx.textAlign = "right";
          drawX = x + w - CELL_PAD;
          ctx.fillText(
            "#".repeat(Math.max(1, Math.floor(avail / textCache.measure(ctx, "#", font)))),
            drawX,
            ty,
          );
        } else {
          textW = textCache.measure(ctx, text, font);
          if (align === "center" || (!align && centered)) {
            ctx.textAlign = "center";
            drawX = x + w / 2;
            ctx.fillText(text, drawX, ty);
            drawX -= textW / 2;
          } else if (align === "right" || (!align && isNumber)) {
            ctx.textAlign = "right";
            ctx.fillText(text, x + w - CELL_PAD, ty);
            drawX = x + w - CELL_PAD - textW;
          } else {
            ctx.textAlign = "left";
            drawX = x + CELL_PAD + indent + iconW;
            ctx.fillText(text, drawX, ty);
          }
          if (style?.underline || style?.strike) {
            ctx.strokeStyle = rich.color ?? style?.color ?? theme.textColor;
            ctx.lineWidth = Math.max(1, size / DECORATION_WIDTH_DIV);
            if (style.strike) line(ctx, drawX, cy, drawX + textW);
            if (style.underline) line(ctx, drawX, cy + size * UNDERLINE_RATIO, drawX + textW);
          }
        }
        ctx.restore();
      }
    }
  }

  private drawBorder(b: Border | undefined, x1: number, y1: number, x2: number, y2: number): void {
    if (!b) return;
    const { ctx } = this;
    const { width, dash } = borderMetrics(b);
    ctx.save();
    ctx.strokeStyle = b.color ?? "#000000";
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x1 + 0.5, y1 + 0.5);
    ctx.lineTo(x2 + 0.5, y2 + 0.5);
    ctx.stroke();
    ctx.restore();
  }

  private drawHighlights(p: PaintParams, sx: number, sy: number): void {
    const refs = p.highlightRefs;
    if (!refs || refs.length === 0) return;
    const { ctx } = this;
    const cols = p.sheet.colWidths;
    const rows = p.sheet.rowHeights;
    for (const ref of refs) {
      const x = p.headerWidth + cols.offsetOf(ref.c0) - sx;
      const y = p.headerHeight + rows.offsetOf(ref.r0) - sy;
      const w = cols.offsetOf(ref.c1) + cols.size(ref.c1) - cols.offsetOf(ref.c0);
      const h = rows.offsetOf(ref.r1) + rows.size(ref.r1) - rows.offsetOf(ref.r0);
      ctx.globalAlpha = HIGHLIGHT_ALPHA;
      ctx.fillStyle = ref.color;
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = ref.color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
    }
  }

  private drawSelection(p: PaintParams, sx: number, sy: number): void {
    const sel = p.selection;
    if (!sel) return;
    const { ctx, theme } = this;
    const cols = p.sheet.colWidths;
    const rows = p.sheet.rowHeights;
    const { rect } = sel;
    const x = p.headerWidth + cols.offsetOf(rect.c0) - sx;
    const y = p.headerHeight + rows.offsetOf(rect.r0) - sy;
    const w = cols.offsetOf(rect.c1) + cols.size(rect.c1) - cols.offsetOf(rect.c0);
    const h = rows.offsetOf(rect.r1) + rows.size(rect.r1) - rows.offsetOf(rect.r0);
    if (rect.r0 !== rect.r1 || rect.c0 !== rect.c1) {
      ctx.fillStyle = theme.selectionFill;
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeStyle = theme.selectionStroke;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);

    const ax = p.headerWidth + cols.offsetOf(sel.activeCol) - sx;
    const ay = p.headerHeight + rows.offsetOf(sel.activeRow) - sy;
    ctx.lineWidth = 2;
    ctx.strokeRect(ax + 1, ay + 1, cols.size(sel.activeCol) - 2, rows.size(sel.activeRow) - 2);

    ctx.fillStyle = theme.selectionStroke;
    ctx.fillRect(x + w - FILL_HANDLE / 2, y + h - FILL_HANDLE / 2, FILL_HANDLE, FILL_HANDLE);
  }

  private paintHeaders(
    p: PaintParams,
    fCols: number,
    fRows: number,
    frozenW: number,
    frozenH: number,
    fsc: number,
    lsc: number,
    fsr: number,
    lsr: number,
    bodyW: number,
    bodyH: number,
  ): void {
    const { ctx, theme } = this;
    const { cssWidth: W, cssHeight: H, headerWidth: HW, headerHeight: HH } = p;
    ctx.fillStyle = theme.headerBg;
    ctx.fillRect(0, 0, W, HH);
    ctx.fillRect(0, 0, HW, H);
    ctx.font = theme.font;
    ctx.textBaseline = "middle";

    this.colHeaders(p, 0, fCols - 1, 0, { x: HW, y: 0, w: frozenW, h: HH });
    this.colHeaders(p, fsc, lsc, p.scrollX, {
      x: HW + frozenW,
      y: 0,
      w: Math.max(0, bodyW - frozenW),
      h: HH,
    });
    this.rowHeaders(p, 0, fRows - 1, 0, { x: 0, y: HH, w: HW, h: frozenH });
    this.rowHeaders(p, fsr, lsr, p.scrollY, {
      x: 0,
      y: HH + frozenH,
      w: HW,
      h: Math.max(0, bodyH - frozenH),
    });

    ctx.strokeStyle = theme.gridLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, HH + 0.5);
    ctx.lineTo(W, HH + 0.5);
    ctx.moveTo(HW + 0.5, 0);
    ctx.lineTo(HW + 0.5, H);
    ctx.stroke();
  }

  private colHeaders(p: PaintParams, cLo: number, cHi: number, sx: number, clip: Rect): void {
    if (cLo > cHi || clip.w <= 0) return;
    const { ctx, theme } = this;
    const cols = p.sheet.colWidths;
    ctx.save();
    ctx.beginPath();
    ctx.rect(clip.x, clip.y, clip.w, clip.h);
    ctx.clip();
    ctx.textAlign = "center";
    for (let c = cLo; c <= cHi; c++) {
      const x = cellScreenStart(c, cols, p.frozenCols, sx, p.headerWidth);
      const w = cols.size(c);
      if (p.selection && c >= p.selection.rect.c0 && c <= p.selection.rect.c1) {
        ctx.fillStyle = theme.headerActiveBg;
        ctx.fillRect(x, 0, w, p.headerHeight);
      }
      ctx.fillStyle = theme.headerText;
      ctx.fillText(columnName(c), x + w / 2, p.headerHeight / 2);
    }
    ctx.restore();
  }

  private rowHeaders(p: PaintParams, rLo: number, rHi: number, sy: number, clip: Rect): void {
    if (rLo > rHi || clip.h <= 0) return;
    const { ctx, theme } = this;
    const rows = p.sheet.rowHeights;
    ctx.save();
    ctx.beginPath();
    ctx.rect(clip.x, clip.y, clip.w, clip.h);
    ctx.clip();
    ctx.textAlign = "center";
    for (let r = rLo; r <= rHi; r++) {
      const y = cellScreenStart(r, rows, p.frozenRows, sy, p.headerHeight);
      const h = rows.size(r);
      if (p.selection && r >= p.selection.rect.r0 && r <= p.selection.rect.r1) {
        ctx.fillStyle = theme.headerActiveBg;
        ctx.fillRect(0, y, p.headerWidth, h);
      }
      ctx.fillStyle = theme.headerText;
      ctx.fillText(String(r + 1), p.headerWidth / 2, y + h / 2);
    }
    ctx.restore();
  }

  private paintFreezeLines(
    p: PaintParams,
    frozenW: number,
    frozenH: number,
    bodyW: number,
    bodyH: number,
  ): void {
    if (frozenW <= 0 && frozenH <= 0) return;
    const { ctx, theme } = this;
    ctx.strokeStyle = theme.freezeLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (frozenW > 0) {
      const x = p.headerWidth + frozenW + 0.5;
      ctx.moveTo(x, p.headerHeight);
      ctx.lineTo(x, p.headerHeight + bodyH);
    }
    if (frozenH > 0) {
      const y = p.headerHeight + frozenH + 0.5;
      ctx.moveTo(p.headerWidth, y);
      ctx.lineTo(p.headerWidth + bodyW, y);
    }
    ctx.stroke();
  }
}
