import type {
  Border,
  CellStyle,
  CfTest,
  FormatTable,
  IconSet,
  NamedStyleName,
  Sheet,
  ValidationRule,
  Workbook,
} from "@lattice/core";
import {
  formatA1Cell,
  formatA1Range,
  formatValueRich,
  functionHelp,
  matchFunctions,
  parseA1,
  scanFormulaRefs,
} from "@lattice/core";
import { CommandBus, compositeCommand, type Command } from "./commands/command-bus";
import {
  clearRangeCommand,
  fillCommand,
  pasteCommand,
  setCellCommand,
  structuralCommand,
} from "./commands/edit-commands";
import { Autocomplete } from "./input/autocomplete";
import { CellEditor, type CommitDir, type EditorRect } from "./input/cell-editor";
import { argTipAt, funcPrefixAt } from "./input/formula-context";
import {
  extendActive,
  moveActive,
  selectionRect,
  selectTo,
  setActiveCell,
  type Selection,
} from "./input/selection";
import {
  DEFAULT_THEME,
  GridRenderer,
  type GridTheme,
  type RefHighlight,
} from "./render/grid-renderer";
import { ScrollController } from "./render/scroll-controller";
import { cellScreenStart, indexAtScreen } from "./render/viewport";
import {
  borderCommands,
  brushCommands,
  clearFormatCommands,
  namedStyleCommands,
  numberFormatCommands,
  styleCommands,
  type BorderKind,
} from "./ops/format-ops";
import {
  copySnapshot,
  cutMoveCommands,
  pasteSpecialCommands,
  type Clipboard,
  type PasteMode,
} from "./ops/clipboard-ops";
import { autoSumFormula, fillLineCommands } from "./ops/fill-ops";

const REF_COLORS = ["#1a73e8", "#d93025", "#188038", "#9334e6", "#e37400", "#0b8043", "#c5221f"];

const BOUNDARY_TOL = 4;
const FILL_HANDLE_RADIUS = 7;
const MIN_COL_WIDTH = 24;
const AUTOFIT_SCAN_LIMIT = 2000;
const AUTOFIT_PAD = 10;

export interface GridOptions {
  sheetId?: number;
  headerWidth?: number;
  headerHeight?: number;
  frozenRows?: number;
  frozenCols?: number;
  theme?: Partial<GridTheme>;
}

export interface CellPosition {
  row: number;
  col: number;
}

export class Grid {
  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly scrollEl: HTMLDivElement;
  private readonly spacer: HTMLDivElement;
  private readonly renderer: GridRenderer;
  private readonly scroll: ScrollController;
  private readonly editor: CellEditor;
  private readonly autocomplete: Autocomplete;
  private readonly bus = new CommandBus();
  private readonly sheet: Sheet;
  private readonly formats: FormatTable;
  private readonly theme: GridTheme;
  private headerWidth: number;
  private headerHeight: number;
  private readonly defaultHeaderW: number;
  private readonly defaultHeaderH: number;
  private readonly maxRow: number;
  private readonly maxCol: number;
  private frozenRows: number;
  private frozenCols: number;

  private selection: Selection = setActiveCell(0, 0);
  private clipboard: Clipboard | null = null;
  private dragging = false;
  private pointDragging = false;
  private pointAnchor: CellPosition | null = null;
  private highlightRefs: RefHighlight[] = [];
  private pointing = false;
  private pointCursor: Selection | null = null;
  private editingCb: ((text: string | null) => void) | null = null;
  private formatBrush: { style: CellStyle; fmt: string } | null = null;
  private showGridlines = true;
  private headingsVisible = true;
  private resizeDrag: {
    axis: "col" | "row";
    index: number;
    startPos: number;
    origSize: number;
  } | null = null;
  private fillDragging = false;
  private fillTarget: CellPosition | null = null;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;
  private raf = 0;
  private selectionCb: ((pos: CellPosition) => void) | null = null;

  private readonly onResize = (): void => this.resize();
  private readonly onPointerDown = (e: PointerEvent): void => this.handlePointerDown(e);
  private readonly onHeaderDown = (e: PointerEvent): void => this.handleHeaderDown(e);
  private readonly onPointerMove = (e: PointerEvent): void => this.handlePointerMove(e);
  private readonly onPointerUp = (): void => {
    if (this.fillDragging && this.fillTarget) {
      this.fillHandleTo(this.fillTarget.row, this.fillTarget.col);
    }
    this.fillDragging = false;
    this.fillTarget = null;
    this.dragging = false;
    this.pointDragging = false;
    this.resizeDrag = null;
  };
  private readonly onDblClick = (e: MouseEvent): void => this.handleDblClick(e);
  private readonly onKeyDown = (e: KeyboardEvent): void => this.handleKeyDown(e);
  private readonly onDprChange = (): void => this.watchDpr();
  private resizeObserver: ResizeObserver | null = null;
  private dprMedia: MediaQueryList | null = null;
  private readonly unsubRecalc: () => void;

  constructor(container: HTMLElement, workbook: Workbook, options: GridOptions = {}) {
    this.container = container;
    const sheetId = options.sheetId ?? workbook.listSheets()[0]?.id ?? 0;
    const sheet = workbook.getSheet(sheetId);
    if (!sheet) throw new Error(`sheet ${sheetId} not found`);
    this.sheet = sheet;
    this.formats = workbook.numberFormats;
    this.maxRow = sheet.rowCount - 1;
    this.maxCol = sheet.colCount - 1;
    this.headerWidth = options.headerWidth ?? 48;
    this.headerHeight = options.headerHeight ?? 24;
    this.defaultHeaderW = this.headerWidth;
    this.defaultHeaderH = this.headerHeight;
    this.frozenRows = Math.max(0, options.frozenRows ?? 0);
    this.frozenCols = Math.max(0, options.frozenCols ?? 0);
    this.theme = { ...DEFAULT_THEME, ...options.theme };

    const doc = container.ownerDocument;
    const view = doc.defaultView;
    if (view && view.getComputedStyle(container).position === "static") {
      container.style.position = "relative";
    }
    container.style.overflow = "hidden";
    container.style.outline = "none";
    if (!container.hasAttribute("tabindex")) container.tabIndex = 0;

    this.canvas = doc.createElement("canvas");
    Object.assign(this.canvas.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      pointerEvents: "none",
    });

    this.scrollEl = doc.createElement("div");
    Object.assign(this.scrollEl.style, {
      position: "absolute",
      top: `${this.headerHeight}px`,
      left: `${this.headerWidth}px`,
      right: "0",
      bottom: "0",
      overflow: "auto",
    });
    this.spacer = doc.createElement("div");
    this.spacer.style.width = "1px";
    this.spacer.style.height = "1px";
    this.scrollEl.appendChild(this.spacer);

    container.appendChild(this.canvas);
    container.appendChild(this.scrollEl);

    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas context unavailable");
    this.renderer = new GridRenderer(ctx, this.theme);
    this.scroll = new ScrollController(this.scrollEl, this.spacer, () => this.schedule());

    this.editor = new CellEditor(container, this.theme.font);
    this.autocomplete = new Autocomplete(container, this.theme.font);
    this.autocomplete.onPick = (name) => this.acceptFunction(name);
    this.editor.onCommit = (value, dir) => this.handleCommit(value, dir);
    this.editor.onInput = () => this.handleEditorInput();
    this.editor.onKey = (e) => this.handleEditorKey(e);
    this.editor.onCancel = () => {
      this.autocomplete.hide();
      this.highlightRefs = [];
      this.pointing = false;
      this.editingCb?.(null);
      this.container.focus();
      this.schedule();
    };

    this.scrollEl.addEventListener("pointerdown", this.onPointerDown);
    container.addEventListener("pointerdown", this.onHeaderDown);
    container.addEventListener("dblclick", this.onDblClick);
    container.addEventListener("keydown", this.onKeyDown);
    view?.addEventListener("pointermove", this.onPointerMove);
    view?.addEventListener("pointerup", this.onPointerUp);
    view?.addEventListener("resize", this.onResize);
    if (view && "ResizeObserver" in view) {
      this.resizeObserver = new view.ResizeObserver(this.onResize);
      this.resizeObserver.observe(container);
    }
    this.unsubRecalc = sheet.onRecalc(() => this.schedule());

    this.watchDpr();
    this.resize();
  }

  resize(): void {
    const view = this.container.ownerDocument.defaultView;
    this.dpr = view?.devicePixelRatio ?? 1;
    this.cssW = this.container.clientWidth || 800;
    this.cssH = this.container.clientHeight || 600;
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
    const frozenW = this.frozenWidth();
    const frozenH = this.frozenHeight();
    this.scroll.setExtents(
      this.sheet.colWidths.totalSize() - frozenW,
      this.sheet.rowHeights.totalSize() - frozenH,
      Math.max(0, this.bodyWidth() - frozenW),
      Math.max(0, this.bodyHeight() - frozenH),
    );
    this.schedule();
  }

  private frozenWidth(): number {
    return this.sheet.colWidths.offsetOf(Math.min(this.frozenCols, this.sheet.colWidths.count));
  }
  private frozenHeight(): number {
    return this.sheet.rowHeights.offsetOf(Math.min(this.frozenRows, this.sheet.rowHeights.count));
  }

  setFrozen(rows: number, cols: number): void {
    this.frozenRows = Math.max(0, rows);
    this.frozenCols = Math.max(0, cols);
    this.scroll.scrollTo(0, 0);
    this.resize();
  }

  private bodyWidth(): number {
    return this.scrollEl.clientWidth || Math.max(0, this.cssW - this.headerWidth);
  }
  private bodyHeight(): number {
    return this.scrollEl.clientHeight || Math.max(0, this.cssH - this.headerHeight);
  }

  private schedule(): void {
    const view = this.container.ownerDocument.defaultView;
    if (!view) {
      this.render();
      return;
    }
    if (this.raf) view.cancelAnimationFrame(this.raf);
    this.raf = view.requestAnimationFrame(() => {
      this.raf = 0;
      this.render();
    });
  }

  render(): void {
    const { x, y } = this.scroll.state;
    this.renderer.paint({
      cssWidth: this.cssW,
      cssHeight: this.cssH,
      dpr: this.dpr,
      headerWidth: this.headerWidth,
      headerHeight: this.headerHeight,
      scrollX: x,
      scrollY: y,
      frozenRows: this.frozenRows,
      frozenCols: this.frozenCols,
      sheet: this.sheet,
      styleAt: (row, col) => this.sheet.effectiveStyleAt(row, col),
      formats: this.formats,
      showGridlines: this.showGridlines,
      headings: this.headingsVisible,
      invalidAt: (row, col) => this.sheet.hasValidations && !this.sheet.isValidAt(row, col),
      decorationAt: (row, col) =>
        this.sheet.hasConditionalRules ? this.sheet.conditionalDecorationAt(row, col) : undefined,
      mergedAt: (row, col) => (this.sheet.hasMerges ? this.sheet.mergedAt(row, col) : undefined),
      commentAt: (row, col) =>
        this.sheet.hasComments && this.sheet.commentAt(row, col) !== undefined,
      selection: {
        rect: selectionRect(this.selection),
        activeRow: this.selection.row,
        activeCol: this.selection.col,
      },
      highlightRefs: this.editor.isEditing ? this.highlightRefs : [],
    });
    if (this.editor.isEditing) this.editor.reposition(this.activeRect());
  }

  private apply(cmd: Command): void {
    this.bus.execute(cmd);
    this.schedule();
  }

  private commit(label: string, cmds: Command[]): void {
    this.apply(compositeCommand(label, cmds));
  }

  getActive(): CellPosition {
    return { row: this.selection.row, col: this.selection.col };
  }

  onSelectionChange(cb: (pos: CellPosition) => void): () => void {
    this.selectionCb = cb;
    return () => {
      if (this.selectionCb === cb) this.selectionCb = null;
    };
  }

  onEditingChange(cb: (text: string | null) => void): () => void {
    this.editingCb = cb;
    return () => {
      if (this.editingCb === cb) this.editingCb = null;
    };
  }

  private emitSelection(): void {
    this.selectionCb?.({ row: this.selection.row, col: this.selection.col });
  }

  private move(dRow: number, dCol: number, extend: boolean): void {
    this.selection = extend
      ? extendActive(this.selection, dRow, dCol, this.maxRow, this.maxCol)
      : moveActive(this.selection, dRow, dCol, this.maxRow, this.maxCol);
    this.scrollActiveIntoView();
    this.emitSelection();
    this.schedule();
  }

  cellAt(clientX: number, clientY: number): CellPosition | null {
    const rect = this.container.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    if (px < this.headerWidth || py < this.headerHeight) return null;
    const { x, y } = this.scroll.state;
    const col = indexAtScreen(px, this.sheet.colWidths, this.frozenCols, x, this.headerWidth);
    const row = indexAtScreen(py, this.sheet.rowHeights, this.frozenRows, y, this.headerHeight);
    return { row, col };
  }

  scrollToCell(row: number, col: number): void {
    this.scroll.scrollTo(
      Math.max(0, this.sheet.colWidths.offsetOf(col) - this.frozenWidth()),
      Math.max(0, this.sheet.rowHeights.offsetOf(row) - this.frozenHeight()),
    );
  }

  private scrollActiveIntoView(): void {
    const cols = this.sheet.colWidths;
    const rows = this.sheet.rowHeights;
    const { x, y } = this.scroll.state;
    const frozenW = this.frozenWidth();
    const frozenH = this.frozenHeight();
    const viewW = Math.max(0, this.bodyWidth() - frozenW);
    const viewH = Math.max(0, this.bodyHeight() - frozenH);
    let nx = x;
    let ny = y;
    if (this.selection.col >= this.frozenCols) {
      const left = cols.offsetOf(this.selection.col) - frozenW;
      const right = left + cols.size(this.selection.col);
      if (left < x) nx = left;
      else if (right > x + viewW) nx = right - viewW;
    }
    if (this.selection.row >= this.frozenRows) {
      const top = rows.offsetOf(this.selection.row) - frozenH;
      const bottom = top + rows.size(this.selection.row);
      if (top < y) ny = top;
      else if (bottom > y + viewH) ny = bottom - viewH;
    }
    if (nx !== x || ny !== y) this.scroll.scrollTo(nx, ny);
  }

  private activeRect(): EditorRect {
    const cols = this.sheet.colWidths;
    const rows = this.sheet.rowHeights;
    const { x, y } = this.scroll.state;
    return {
      left: cellScreenStart(this.selection.col, cols, this.frozenCols, x, this.headerWidth),
      top: cellScreenStart(this.selection.row, rows, this.frozenRows, y, this.headerHeight),
      width: cols.size(this.selection.col),
      height: rows.size(this.selection.row),
    };
  }

  editActive(initial?: string): void {
    this.selection = setActiveCell(this.selection.row, this.selection.col);
    this.scrollActiveIntoView();
    const existing = this.sheet.get(this.selection.row, this.selection.col)?.raw ?? "";
    this.pointing = false;
    this.editor.show(this.activeRect(), initial ?? existing);
    this.refreshHighlights();
    this.editingCb?.(this.editor.value);
    this.schedule();
  }

  private handleCommit(value: string, dir: CommitDir): void {
    this.autocomplete.hide();
    this.highlightRefs = [];
    this.pointing = false;
    this.editingCb?.(null);
    const { row, col } = this.selection;
    const prev = this.sheet.get(row, col)?.raw ?? "";
    if (value !== prev) this.bus.execute(setCellCommand(this.sheet, row, col, value));
    const delta = COMMIT_MOVES[dir];
    if (delta)
      this.selection = moveActive(this.selection, delta[0], delta[1], this.maxRow, this.maxCol);
    this.container.focus();
    this.scrollActiveIntoView();
    this.emitSelection();
    this.schedule();
  }

  private acRect(): { left: number; top: number; height: number } {
    const r = this.activeRect();
    return { left: r.left, top: r.top, height: r.height };
  }

  private handleEditorInput(): void {
    this.refreshHighlights();
    this.refreshAutocomplete();
    this.editingCb?.(this.editor.value);
    this.schedule();
  }

  private refreshHighlights(): void {
    if (!this.editor.isFormula()) {
      this.highlightRefs = [];
      return;
    }
    this.highlightRefs = scanFormulaRefs(this.editor.value.slice(1)).map((r, i) => ({
      r0: r.r0,
      c0: r.c0,
      r1: r.r1,
      c1: r.c1,
      color: REF_COLORS[i % REF_COLORS.length]!,
    }));
  }

  private refreshAutocomplete(): void {
    if (!this.editor.isFormula()) {
      this.autocomplete.hide();
      return;
    }
    const value = this.editor.value;
    const caret = this.editor.caret;
    const prefix = funcPrefixAt(value, caret);
    if (prefix) {
      const items = matchFunctions(prefix);
      if (items.length) {
        this.autocomplete.showFunctions(this.acRect(), items);
        return;
      }
    }
    const tip = argTipAt(value, caret);
    if (tip) this.autocomplete.showTip(this.acRect(), functionHelp(tip).signature);
    else this.autocomplete.hide();
  }

  private handleEditorKey(e: KeyboardEvent): boolean {
    if (this.autocomplete.listOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        this.autocomplete.move(1);
        return true;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        this.autocomplete.move(-1);
        return true;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        const name = this.autocomplete.current();
        if (name) {
          e.preventDefault();
          this.acceptFunction(name);
          return true;
        }
      }
      if (e.key === "Escape") {
        e.preventDefault();
        this.autocomplete.hide();
        return true;
      }
    }

    const dir = ARROW_DELTAS[e.key];
    if (dir && this.editor.isFormula() && (this.pointing || this.editor.canPointInsert())) {
      e.preventDefault();
      this.pointArrow(dir[0], dir[1], e.shiftKey);
      return true;
    }
    this.pointing = false;
    return false;
  }

  private pointArrow(dRow: number, dCol: number, extend: boolean): void {
    if (!this.pointing || !this.pointCursor) {
      const row = clampIndex(this.selection.row + dRow, this.maxRow);
      const col = clampIndex(this.selection.col + dCol, this.maxCol);
      this.pointCursor = { row, col, anchorRow: row, anchorCol: col };
      this.pointing = true;
    } else {
      const row = clampIndex(this.pointCursor.row + dRow, this.maxRow);
      const col = clampIndex(this.pointCursor.col + dCol, this.maxCol);
      this.pointCursor = extend
        ? { ...this.pointCursor, row, col }
        : { row, col, anchorRow: row, anchorCol: col };
    }
    const rect = selectionRect(this.pointCursor);
    this.editor.insertReference(formatA1Range(rect.r0, rect.c0, rect.r1, rect.c1));
    this.editor.focusInput();
    this.scrollToCell(this.pointCursor.row, this.pointCursor.col);
    this.schedule();
  }

  private acceptFunction(name: string): void {
    const value = this.editor.value;
    const caret = this.editor.caret;
    let i = caret;
    while (i > 0 && /[A-Za-z0-9_.]/.test(value[i - 1] ?? "")) i--;
    const next = `${value.slice(0, i)}${name}(${value.slice(caret)}`;
    this.editor.setValueAndCaret(next, i + name.length + 1);
    this.autocomplete.hide();
    this.editor.focusInput();
    this.refreshHighlights();
    this.refreshAutocomplete();
    this.schedule();
  }

  activeAddress(): string {
    return formatA1Cell(this.selection.row, this.selection.col);
  }

  getActiveRaw(): string {
    return this.sheet.get(this.selection.row, this.selection.col)?.raw ?? "";
  }

  commitActiveRaw(text: string): void {
    const { row, col } = this.selection;
    const prev = this.sheet.get(row, col)?.raw ?? "";
    if (text !== prev) this.bus.execute(setCellCommand(this.sheet, row, col, text));
    this.container.focus();
    this.emitSelection();
    this.schedule();
  }

  gotoAddress(a1: string): void {
    const ref = parseA1(a1.trim());
    if (!ref) return;
    this.selection = setActiveCell(Math.min(ref.row, this.maxRow), Math.min(ref.col, this.maxCol));
    this.scrollActiveIntoView();
    this.emitSelection();
    this.schedule();
  }

  private deleteSelection(): void {
    const rect = selectionRect(this.selection);
    let hasContent = false;
    for (let r = rect.r0; r <= rect.r1 && !hasContent; r++) {
      for (let c = rect.c0; c <= rect.c1; c++) {
        if (this.sheet.get(r, c)) {
          hasContent = true;
          break;
        }
      }
    }
    if (!hasContent) return;
    this.apply(clearRangeCommand(this.sheet, rect));
  }

  undo(): void {
    if (this.bus.undo()) this.schedule();
  }
  redo(): void {
    if (this.bus.redo()) this.schedule();
  }

  copy(cut = false): void {
    const { clip, tsv } = copySnapshot(this.sheet, selectionRect(this.selection), cut);
    this.clipboard = clip;
    this.container.ownerDocument.defaultView?.navigator?.clipboard?.writeText(tsv).catch(() => {});
  }

  cut(): void {
    this.copy(true);
  }

  paste(): void {
    if (!this.clipboard) return;
    const { rect, rows, cut } = this.clipboard;
    const { row, col } = this.selection;
    if (cut) {
      this.commit(
        "cut",
        cutMoveCommands(this.sheet, this.clipboard, row, col, this.maxRow, this.maxCol),
      );
      this.clipboard = null;
    } else {
      this.apply(pasteCommand(this.sheet, rows, rect, row, col, this.maxRow, this.maxCol));
    }
    this.selection = {
      row,
      col,
      anchorRow: Math.min(this.maxRow, row + rows.length - 1),
      anchorCol: Math.min(this.maxCol, col + (rows[0]?.length ?? 1) - 1),
    };
    this.emitSelection();
    this.schedule();
  }

  pasteSpecial(mode: PasteMode): void {
    const clip = this.clipboard;
    if (!clip) return;
    if (mode === "formulas") {
      this.paste();
      return;
    }
    const { row, col } = this.selection;
    const cmds = pasteSpecialCommands(this.sheet, clip, row, col, mode, this.maxRow, this.maxCol);
    this.commit(`paste ${mode}`, cmds);
  }

  autoSum(): void {
    const { row, col } = this.selection;
    const formula = autoSumFormula(this.sheet, row, col);
    if (formula) this.apply(setCellCommand(this.sheet, row, col, formula));
  }

  fillHandleTo(targetRow: number, targetCol: number): void {
    const rect = selectionRect(this.selection);
    const down = targetRow > rect.r1;
    const right = targetCol > rect.c1;
    const cmds: Command[] = [];
    if (down) {
      const extra = targetRow - rect.r1;
      for (let c = rect.c0; c <= rect.c1; c++) {
        cmds.push(
          ...fillLineCommands(
            this.sheet,
            c,
            rect.r0,
            rect.r1,
            extra,
            "down",
            this.maxRow,
            this.maxCol,
          ),
        );
      }
    } else if (right) {
      const extra = targetCol - rect.c1;
      for (let r = rect.r0; r <= rect.r1; r++) {
        cmds.push(
          ...fillLineCommands(
            this.sheet,
            r,
            rect.c0,
            rect.c1,
            extra,
            "right",
            this.maxRow,
            this.maxCol,
          ),
        );
      }
    } else {
      return;
    }
    this.commit("fill", cmds);
    this.selection = {
      row: rect.r0,
      col: rect.c0,
      anchorRow: down ? targetRow : rect.r1,
      anchorCol: right ? targetCol : rect.c1,
    };
    this.emitSelection();
    this.schedule();
  }

  fillDown(): void {
    const rect = selectionRect(this.selection);
    if (rect.r0 === rect.r1) return;
    this.apply(fillCommand(this.sheet, rect, "down"));
  }

  fillRight(): void {
    const rect = selectionRect(this.selection);
    if (rect.c0 === rect.c1) return;
    this.apply(fillCommand(this.sheet, rect, "right"));
  }

  insertRow(): void {
    this.runStructural("insert row", () => this.sheet.insertRows(this.selection.row, 1));
  }
  deleteRow(): void {
    this.runStructural("delete row", () => this.sheet.deleteRows(this.selection.row, 1));
  }
  insertColumn(): void {
    this.runStructural("insert column", () => this.sheet.insertCols(this.selection.col, 1));
  }
  deleteColumn(): void {
    this.runStructural("delete column", () => this.sheet.deleteCols(this.selection.col, 1));
  }

  activeStyle(): CellStyle {
    return this.sheet.styleAt(this.selection.row, this.selection.col);
  }

  applyStyle(patch: Partial<CellStyle>): void {
    this.commit("style", styleCommands(this.sheet, selectionRect(this.selection), patch));
  }

  addConditionalRule(test: CfTest, style: CellStyle): void {
    this.sheet.addConditionalRule({ range: selectionRect(this.selection), test, style });
    this.schedule();
  }

  addColorScale(colors: string[] = ["#f8696b", "#ffeb84", "#63be7b"]): void {
    this.sheet.addCfRule({ kind: "colorScale", range: selectionRect(this.selection), colors });
    this.schedule();
  }

  addDataBar(color = "#638ec6"): void {
    this.sheet.addCfRule({ kind: "dataBar", range: selectionRect(this.selection), color });
    this.schedule();
  }

  addIconSet(set: IconSet = "3arrows"): void {
    this.sheet.addCfRule({ kind: "iconSet", range: selectionRect(this.selection), set });
    this.schedule();
  }

  addTopRule(n: number, style: CellStyle, bottom = false): void {
    this.sheet.addCfRule({ kind: "top", range: selectionRect(this.selection), n, bottom, style });
    this.schedule();
  }

  setNumberFormat(format: string): void {
    this.commit(
      "number format",
      numberFormatCommands(this.sheet, selectionRect(this.selection), format),
    );
  }

  setBorder(kind: BorderKind, border?: Border): void {
    this.commit("border", borderCommands(this.sheet, selectionRect(this.selection), kind, border));
  }

  selectionValues(): number[] {
    const rect = selectionRect(this.selection);
    const out: number[] = [];
    for (let r = rect.r0; r <= rect.r1; r++) {
      for (let c = rect.c0; c <= rect.c1; c++) {
        const v = this.sheet.getValue(r, c);
        if (typeof v === "number") out.push(v);
      }
    }
    return out;
  }

  mergeSelection(): void {
    this.sheet.mergeCells(selectionRect(this.selection));
    this.schedule();
  }

  unmergeSelection(): void {
    this.sheet.unmergeCells(selectionRect(this.selection));
    this.schedule();
  }

  setComment(text: string): void {
    this.sheet.setComment(this.selection.row, this.selection.col, text);
    this.schedule();
  }

  applyNamedStyle(name: NamedStyleName): void {
    this.commit("named style", namedStyleCommands(this.sheet, selectionRect(this.selection), name));
  }

  clearFormats(): void {
    this.commit("clear formats", clearFormatCommands(this.sheet, selectionRect(this.selection)));
  }

  copyFormat(): void {
    this.formatBrush = {
      style: { ...this.sheet.styleAt(this.selection.row, this.selection.col) },
      fmt: this.sheet.numberFormatAt(this.selection.row, this.selection.col),
    };
  }

  pasteFormat(): void {
    if (!this.formatBrush) return;
    this.commit(
      "format painter",
      brushCommands(this.sheet, selectionRect(this.selection), this.formatBrush),
    );
  }

  setColumnWidth(col: number, width: number): void {
    this.sheet.colWidths.setSize(col, width);
    this.resize();
  }

  setRowHeight(row: number, height: number): void {
    this.sheet.rowHeights.setSize(row, height);
    this.resize();
  }

  autofitColumn(col: number): void {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    ctx.font = this.theme.font;
    let max = MIN_COL_WIDTH;
    const limit = Math.min(this.sheet.usedRowCount, AUTOFIT_SCAN_LIMIT);
    for (let r = 0; r < limit; r++) {
      const cell = this.sheet.get(r, col);
      if (!cell) continue;
      const fmt = cell.numFmtId ? this.formats.get(cell.numFmtId) : undefined;
      const text = formatValueRich(cell.value, fmt).text;
      if (text) max = Math.max(max, ctx.measureText(text).width + AUTOFIT_PAD);
    }
    this.setColumnWidth(col, Math.ceil(max));
  }

  selectColumn(col: number): void {
    this.selection = { row: 0, col, anchorRow: this.maxRow, anchorCol: col };
    this.emitSelection();
    this.schedule();
  }

  selectRow(row: number): void {
    this.selection = { row, col: 0, anchorRow: row, anchorCol: this.maxCol };
    this.emitSelection();
    this.schedule();
  }

  selectAll(): void {
    const r1 = Math.max(0, this.sheet.usedRowCount - 1);
    const c1 = Math.max(0, this.sheet.usedColCount - 1);
    this.selection = { row: 0, col: 0, anchorRow: r1, anchorCol: c1 };
    this.emitSelection();
    this.schedule();
  }

  setGridlines(visible: boolean): void {
    this.showGridlines = visible;
    this.schedule();
  }

  setHeadings(visible: boolean): void {
    this.headingsVisible = visible;
    this.headerWidth = visible ? this.defaultHeaderW : 0;
    this.headerHeight = visible ? this.defaultHeaderH : 0;
    this.scrollEl.style.left = `${this.headerWidth}px`;
    this.scrollEl.style.top = `${this.headerHeight}px`;
    this.resize();
  }

  private headerBoundary(px: number, py: number): { axis: "col" | "row"; index: number } | null {
    const { x, y } = this.scroll.state;
    if (py < this.headerHeight && px >= this.headerWidth) {
      const cols = this.sheet.colWidths;
      const col = indexAtScreen(px, cols, this.frozenCols, x, this.headerWidth);
      const start = cellScreenStart(col, cols, this.frozenCols, x, this.headerWidth);
      if (Math.abs(px - (start + cols.size(col))) <= BOUNDARY_TOL)
        return { axis: "col", index: col };
      if (col > 0 && Math.abs(px - start) <= BOUNDARY_TOL) return { axis: "col", index: col - 1 };
    } else if (px < this.headerWidth && py >= this.headerHeight) {
      const rows = this.sheet.rowHeights;
      const row = indexAtScreen(py, rows, this.frozenRows, y, this.headerHeight);
      const start = cellScreenStart(row, rows, this.frozenRows, y, this.headerHeight);
      if (Math.abs(py - (start + rows.size(row))) <= BOUNDARY_TOL)
        return { axis: "row", index: row };
      if (row > 0 && Math.abs(py - start) <= BOUNDARY_TOL) return { axis: "row", index: row - 1 };
    }
    return null;
  }

  private handleHeaderDown(e: PointerEvent): void {
    const rect = this.container.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    if (px >= this.headerWidth && py >= this.headerHeight) return;
    this.container.focus();
    if (px < this.headerWidth && py < this.headerHeight) {
      this.selectAll();
      return;
    }
    const boundary = this.headerBoundary(px, py);
    if (boundary) {
      const dims = boundary.axis === "col" ? this.sheet.colWidths : this.sheet.rowHeights;
      this.resizeDrag = {
        axis: boundary.axis,
        index: boundary.index,
        startPos: boundary.axis === "col" ? px : py,
        origSize: dims.size(boundary.index),
      };
      e.preventDefault();
      return;
    }
    if (py < this.headerHeight) {
      const col = indexAtScreen(
        px,
        this.sheet.colWidths,
        this.frozenCols,
        this.scroll.state.x,
        this.headerWidth,
      );
      this.selectColumn(col);
    } else {
      const row = indexAtScreen(
        py,
        this.sheet.rowHeights,
        this.frozenRows,
        this.scroll.state.y,
        this.headerHeight,
      );
      this.selectRow(row);
    }
  }

  sortSelectionBy(keys: Array<{ col: number; ascending: boolean }>): void {
    const rect = selectionRect(this.selection);
    if (rect.r0 === rect.r1 || keys.length === 0) return;
    this.runStructural("sort", () => this.sheet.sortRangeBy(rect, keys));
  }

  replaceAll(
    query: string,
    replacement: string,
    opts: { matchCase?: boolean; wholeCell?: boolean } = {},
  ): number {
    const count = this.sheet.findAll(query, { ...opts, inFormulas: true }).length;
    if (count > 0)
      this.runStructural("replace", () => this.sheet.replaceAll(query, replacement, opts));
    return count;
  }

  findAll(
    query: string,
    opts: { matchCase?: boolean; wholeCell?: boolean; inFormulas?: boolean } = {},
  ): Array<{ row: number; col: number }> {
    return this.sheet.findAll(query, opts);
  }

  removeDuplicatesSelection(): void {
    this.runStructural("remove duplicates", () =>
      this.sheet.removeDuplicates(selectionRect(this.selection)),
    );
  }

  textToColumnsSelection(delimiter: string): void {
    const rect = selectionRect(this.selection);
    this.runStructural("text to columns", () =>
      this.sheet.textToColumns(this.selection.col, rect.r0, rect.r1, delimiter),
    );
  }

  setValidation(rule: ValidationRule): void {
    this.sheet.setValidation(selectionRect(this.selection), rule);
    this.schedule();
  }

  sortSelection(ascending = true): void {
    const rect = selectionRect(this.selection);
    if (rect.r0 === rect.r1) return;
    this.runStructural(`sort ${ascending ? "asc" : "desc"}`, () =>
      this.sheet.sortRange(rect, this.selection.col, ascending),
    );
  }

  private runStructural(label: string, mutate: () => void): void {
    this.apply(structuralCommand(this.sheet, label, mutate));
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.editor.canPointInsert()) {
      const pos = this.cellAt(e.clientX, e.clientY);
      if (pos) {
        e.preventDefault();
        this.pointDragging = true;
        this.pointAnchor = pos;
        this.editor.insertReference(formatA1Range(pos.row, pos.col, pos.row, pos.col));
        this.editor.focusInput();
        return;
      }
    }
    const cr = this.container.getBoundingClientRect();
    if (this.fillHandleHit(e.clientX - cr.left, e.clientY - cr.top)) {
      e.preventDefault();
      this.container.focus();
      this.fillDragging = true;
      this.fillTarget = null;
      return;
    }
    this.container.focus();
    const pos = this.cellAt(e.clientX, e.clientY);
    if (!pos) return;
    this.selection = e.shiftKey
      ? selectTo(this.selection, pos.row, pos.col, this.maxRow, this.maxCol)
      : setActiveCell(pos.row, pos.col);
    this.dragging = true;
    this.emitSelection();
    this.schedule();
  }

  private fillHandleHit(px: number, py: number): boolean {
    if (px < this.headerWidth || py < this.headerHeight) return false;
    const cols = this.sheet.colWidths;
    const rows = this.sheet.rowHeights;
    const { x, y } = this.scroll.state;
    const rect = selectionRect(this.selection);
    const hx =
      cellScreenStart(rect.c1, cols, this.frozenCols, x, this.headerWidth) + cols.size(rect.c1);
    const hy =
      cellScreenStart(rect.r1, rows, this.frozenRows, y, this.headerHeight) + rows.size(rect.r1);
    return Math.abs(px - hx) <= FILL_HANDLE_RADIUS && Math.abs(py - hy) <= FILL_HANDLE_RADIUS;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.fillDragging) {
      this.fillTarget = this.cellAt(e.clientX, e.clientY);
      return;
    }
    if (this.resizeDrag) {
      const rect = this.container.getBoundingClientRect();
      const pos = this.resizeDrag.axis === "col" ? e.clientX - rect.left : e.clientY - rect.top;
      const size = this.resizeDrag.origSize + (pos - this.resizeDrag.startPos);
      if (this.resizeDrag.axis === "col") this.setColumnWidth(this.resizeDrag.index, size);
      else this.setRowHeight(this.resizeDrag.index, size);
      return;
    }
    if (this.pointDragging && this.pointAnchor) {
      const pos = this.cellAt(e.clientX, e.clientY);
      if (!pos) return;
      const a = this.pointAnchor;
      this.editor.insertReference(
        formatA1Range(
          Math.min(a.row, pos.row),
          Math.min(a.col, pos.col),
          Math.max(a.row, pos.row),
          Math.max(a.col, pos.col),
        ),
      );
      this.editor.focusInput();
      return;
    }
    if (!this.dragging) return;
    const pos = this.cellAt(e.clientX, e.clientY);
    if (!pos) return;
    this.selection = selectTo(this.selection, pos.row, pos.col, this.maxRow, this.maxCol);
    this.emitSelection();
    this.schedule();
  }

  private handleDblClick(e: MouseEvent): void {
    this.container.focus();
    const rect = this.container.getBoundingClientRect();
    const boundary = this.headerBoundary(e.clientX - rect.left, e.clientY - rect.top);
    if (boundary?.axis === "col") {
      this.autofitColumn(boundary.index);
      return;
    }
    const pos = this.cellAt(e.clientX, e.clientY);
    if (!pos) return;
    this.selection = setActiveCell(pos.row, pos.col);
    this.editActive();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.editor.isEditing) return;

    if (e.altKey && e.key === "=") {
      e.preventDefault();
      this.autoSum();
      return;
    }

    if (e.ctrlKey || e.metaKey) {
      const action = CTRL_KEYS[e.key.toLowerCase()];
      if (action) {
        e.preventDefault();
        action(this, e.shiftKey);
      }
      return;
    }

    switch (e.key) {
      case "ArrowUp":
        e.preventDefault();
        this.move(-1, 0, e.shiftKey);
        return;
      case "ArrowDown":
        e.preventDefault();
        this.move(1, 0, e.shiftKey);
        return;
      case "ArrowLeft":
        e.preventDefault();
        this.move(0, -1, e.shiftKey);
        return;
      case "ArrowRight":
        e.preventDefault();
        this.move(0, 1, e.shiftKey);
        return;
      case "Tab":
        e.preventDefault();
        this.move(0, e.shiftKey ? -1 : 1, false);
        return;
      case "Enter":
        e.preventDefault();
        this.move(e.shiftKey ? -1 : 1, 0, false);
        return;
      case "F2":
        e.preventDefault();
        this.editActive();
        return;
      case "Delete":
      case "Backspace":
        e.preventDefault();
        this.deleteSelection();
        return;
      default:
        if (e.key.length === 1 && !e.altKey) {
          e.preventDefault();
          this.editActive(e.key);
        }
    }
  }

  private watchDpr(): void {
    const view = this.container.ownerDocument.defaultView;
    if (!view?.matchMedia) return;
    this.dprMedia?.removeEventListener("change", this.onDprChange);
    this.dprMedia = view.matchMedia(`(resolution: ${view.devicePixelRatio}dppx)`);
    this.dprMedia.addEventListener("change", this.onDprChange);
    this.resize();
  }

  destroy(): void {
    const view = this.container.ownerDocument.defaultView;
    if (this.raf) view?.cancelAnimationFrame(this.raf);
    this.scrollEl.removeEventListener("pointerdown", this.onPointerDown);
    this.container.removeEventListener("pointerdown", this.onHeaderDown);
    this.container.removeEventListener("dblclick", this.onDblClick);
    this.container.removeEventListener("keydown", this.onKeyDown);
    view?.removeEventListener("pointermove", this.onPointerMove);
    view?.removeEventListener("pointerup", this.onPointerUp);
    view?.removeEventListener("resize", this.onResize);
    this.resizeObserver?.disconnect();
    this.dprMedia?.removeEventListener("change", this.onDprChange);
    this.unsubRecalc();
    this.scroll.destroy();
    this.editor.destroy();
    this.autocomplete.destroy();
    this.canvas.remove();
    this.scrollEl.remove();
  }
}

const clampIndex = (v: number, max: number): number => (v < 0 ? 0 : v > max ? max : v);

const ARROW_DELTAS: Record<string, [number, number] | undefined> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

const COMMIT_MOVES: Record<CommitDir, [number, number] | null> = {
  down: [1, 0],
  up: [-1, 0],
  right: [0, 1],
  left: [0, -1],
  none: null,
};

const CTRL_KEYS: Record<string, ((g: Grid, shift: boolean) => void) | undefined> = {
  z: (g, shift) => (shift ? g.redo() : g.undo()),
  y: (g) => g.redo(),
  c: (g) => g.copy(),
  x: (g) => g.cut(),
  v: (g) => g.paste(),
  d: (g) => g.fillDown(),
  r: (g) => g.fillRight(),
  a: (g) => g.selectAll(),
};
