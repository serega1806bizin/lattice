import {
  BLANK,
  colOf,
  encodeCellId,
  err,
  MAX_COL,
  MAX_ROW,
  rowOf,
  ValueType,
  valueType,
} from "../contracts";
import type { Ast, CellId, Scalar } from "../contracts";
import { nowSerial } from "../datetime";
import type { EvalContext } from "../formula/context";
import { compare } from "../formula/coerce";
import { FormulaError } from "../formula/errors";
import { evaluate } from "../formula/evaluator";
import { parseFormula } from "../formula/parser";
import { moveCellId, transformFormula, type StructuralOp } from "../formula/structural";
import { translateFormula } from "../formula/translate";
import { DependencyGraph } from "../graph/dep-graph";
import { extractDeps } from "../graph/extract-deps";
import { recalc, type RecalcResult } from "../graph/recalc";
import { cellValueToField, rowsToCsv } from "../io/csv/writer";
import { formatValue, valueEquals } from "../number-format";
import { isFormula, parseLiteral, type Cell } from "./cell";
import {
  rangeContains,
  type CfRule,
  type ConditionalRule,
  type Decoration,
  type RangeStats,
} from "./conditional";
import { conditionalDecoration, type CfHost } from "./conditional-eval";
import { isVolatileAst } from "./volatile";
import { validateValue, type ValidationEntry, type ValidationRule } from "./validation";
import { FormatTable } from "./format-table";
import { NamedRanges, type NameTarget } from "./named-ranges";
import { SparseDims } from "./sparse-dims";
import { StyleTable, type CellStyle } from "./style-table";

export interface SheetInit {
  id: number;
  name: string;
  rows?: number;
  cols?: number;
  rowHeight?: number;
  colWidth?: number;
  styles?: StyleTable;
  formats?: FormatTable;
  names?: NamedRanges;
  sheets?: (name: string) => Sheet | undefined;
}

const EMPTY_RECALC: RecalcResult = { changed: [], cyclic: [], evaluated: 0 };

export class Sheet {
  readonly id: number;
  name: string;
  readonly rowCount: number;
  readonly colCount: number;
  readonly rowHeights: SparseDims;
  readonly colWidths: SparseDims;

  private readonly cells = new Map<CellId, Cell>();
  private graph = new DependencyGraph();
  private readonly styles: StyleTable;
  private readonly formats: FormatTable;
  private readonly names: NamedRanges;
  private readonly cfRules: CfRule[] = [];
  private readonly cfStatsCache = new Map<CfRule, RangeStats>();
  private readonly cfHost: CfHost;
  private readonly validations: ValidationEntry[] = [];
  private readonly merges: NameTarget[] = [];
  private readonly comments = new Map<CellId, string>();
  private readonly volatileCells = new Set<CellId>();
  private readonly crossSheetCells = new Set<CellId>();
  private readonly resolveSheet: (name: string) => Sheet | undefined;
  private readonly evalCtx: EvalContext;
  private readonly listeners = new Set<(result: RecalcResult) => void>();
  private usedRows = 0;
  private usedCols = 0;
  private formulaCount = 0;
  private suspended = false;

  constructor(init: SheetInit) {
    this.id = init.id;
    this.name = init.name;
    this.rowCount = init.rows ?? MAX_ROW + 1;
    this.colCount = init.cols ?? MAX_COL + 1;
    this.rowHeights = new SparseDims(this.rowCount, init.rowHeight ?? 24);
    this.colWidths = new SparseDims(this.colCount, init.colWidth ?? 100);
    this.styles = init.styles ?? new StyleTable();
    this.formats = init.formats ?? new FormatTable();
    this.names = init.names ?? new NamedRanges();
    this.resolveSheet = init.sheets ?? (() => undefined);
    this.evalCtx = {
      getCell: (col, row) => this.getValue(row, col),
      getRange: (c0, r0, c1, r1) => {
        const rr1 = r1 >= MAX_ROW ? Math.max(r0, this.usedRows - 1) : r1;
        const cc1 = c1 >= MAX_COL ? Math.max(c0, this.usedCols - 1) : c1;
        const block: Scalar[][] = [];
        for (let r = r0; r <= rr1; r++) {
          const line: Scalar[] = [];
          for (let c = c0; c <= cc1; c++) line.push(this.getValue(r, c));
          block.push(line);
        }
        return block;
      },
      getSheetCell: (sheet, col, row) => {
        const s = this.resolveSheet(sheet);
        return s ? s.getValue(row, col) : err("#REF!");
      },
      getSheetRange: (sheet, c0, r0, c1, r1) => {
        const s = this.resolveSheet(sheet);
        if (!s) return [[err("#REF!")]];
        const rr1 = r1 >= MAX_ROW ? Math.max(r0, s.usedRowCount - 1) : r1;
        const cc1 = c1 >= MAX_COL ? Math.max(c0, s.usedColCount - 1) : c1;
        const block: Scalar[][] = [];
        for (let r = r0; r <= rr1; r++) {
          const line: Scalar[] = [];
          for (let c = c0; c <= cc1; c++) line.push(s.getValue(r, c));
          block.push(line);
        }
        return block;
      },
      resolveName: (name) => {
        const t = this.names.get(name);
        if (!t) return undefined;
        if (t.r0 === t.r1 && t.c0 === t.c1) return this.getValue(t.r0, t.c0);
        return this.evalCtx.getRange(t.c0, t.r0, t.c1, t.r1);
      },
      now: () => nowSerial(Date.now()),
    };
    this.cfHost = {
      getValue: (row, col) => this.getValue(row, col),
      cellText: (row, col) => {
        const cell = this.cells.get(encodeCellId(row, col));
        return cell ? this.displayText(cell) : "";
      },
      evalFormula: (formula, range, row, col) => this.evalCondFormula(formula, range, row, col),
    };
  }

  private precedentsOf(ast: Ast): ReturnType<typeof extractDeps> {
    const prec = extractDeps(ast, (name) => this.names.get(name));
    for (const r of prec.ranges) {
      // bound A:A / 1:1 deps to the used range so the dependency index never spans 1M rows
      if (r.r1 >= MAX_ROW) r.r1 = Math.max(r.r0, this.usedRows - 1);
      if (r.c1 >= MAX_COL) r.c1 = Math.max(r.c0, this.usedCols - 1);
    }
    return prec;
  }

  private trackVolatile(id: CellId, ast: Ast | undefined): void {
    if (ast && isVolatileAst(ast)) this.volatileCells.add(id);
    else this.volatileCells.delete(id);
  }

  private trackCrossSheet(id: CellId, has: boolean): void {
    if (has) this.crossSheetCells.add(id);
    else this.crossSheetCells.delete(id);
  }

  get hasCrossSheetRefs(): boolean {
    return this.crossSheetCells.size > 0;
  }

  recalcCrossSheet(): RecalcResult {
    if (this.crossSheetCells.size === 0) return EMPTY_RECALC;
    return this.runRecalc([...this.crossSheetCells]);
  }

  set(row: number, col: number, raw: string): RecalcResult {
    const id = encodeCellId(row, col);
    const hadFormula = this.cells.get(id)?.ast !== undefined;

    if (raw === "") {
      this.cells.delete(id);
      this.graph.clearDependencies(id);
      this.volatileCells.delete(id);
      this.crossSheetCells.delete(id);
      if (hadFormula) this.formulaCount -= 1;
    } else if (isFormula(raw)) {
      this.setFormulaCell(id, raw, hadFormula);
      if (row >= this.usedRows) this.usedRows = row + 1;
      if (col >= this.usedCols) this.usedCols = col + 1;
    } else {
      const { value, type } = parseLiteral(raw);
      this.graph.clearDependencies(id);
      this.volatileCells.delete(id);
      this.crossSheetCells.delete(id);
      this.cells.set(id, { raw, value, type });
      if (hadFormula) this.formulaCount -= 1;
      if (row >= this.usedRows) this.usedRows = row + 1;
      if (col >= this.usedCols) this.usedCols = col + 1;
    }

    return this.runRecalc([id]);
  }

  private setFormulaCell(id: CellId, raw: string, hadFormula: boolean): void {
    let ast: Ast | null = null;
    try {
      ast = parseFormula(raw);
    } catch (e) {
      if (!(e instanceof FormulaError)) throw e;
    }
    if (ast) {
      const prec = this.precedentsOf(ast);
      this.graph.setDependencies(id, prec);
      this.trackVolatile(id, ast);
      this.trackCrossSheet(id, prec.hasCrossSheet);
      this.cells.set(id, { raw, value: BLANK, type: ValueType.Empty, ast });
      if (!hadFormula) this.formulaCount += 1;
    } else {
      this.graph.clearDependencies(id);
      this.volatileCells.delete(id);
      this.crossSheetCells.delete(id);
      this.cells.set(id, { raw, value: err("#ERROR!"), type: ValueType.Error });
      if (hadFormula) this.formulaCount -= 1;
    }
  }

  batch(fn: () => void): RecalcResult {
    this.suspended = true;
    try {
      fn();
    } finally {
      this.suspended = false;
    }
    return this.recalcAll();
  }

  recalcAll(): RecalcResult {
    if (this.formulaCount === 0) return EMPTY_RECALC;
    return this.runRecalc([...this.cells.keys()]);
  }

  insertRows(index: number, count = 1): RecalcResult {
    return this.applyStructural({ axis: "row", kind: "insert", index, count });
  }
  deleteRows(index: number, count = 1): RecalcResult {
    return this.applyStructural({ axis: "row", kind: "delete", index, count });
  }
  insertCols(index: number, count = 1): RecalcResult {
    return this.applyStructural({ axis: "col", kind: "insert", index, count });
  }
  deleteCols(index: number, count = 1): RecalcResult {
    return this.applyStructural({ axis: "col", kind: "delete", index, count });
  }

  sortRange(
    rect: { r0: number; c0: number; r1: number; c1: number },
    keyCol: number,
    ascending = true,
  ): RecalcResult {
    return this.sortRangeBy(rect, [{ col: keyCol, ascending }]);
  }

  sortRangeBy(
    rect: { r0: number; c0: number; r1: number; c1: number },
    keys: Array<{ col: number; ascending: boolean }>,
  ): RecalcResult {
    for (const k of keys) {
      if (k.col < rect.c0 || k.col > rect.c1) throw new RangeError("sort key column outside range");
    }
    const rows: Array<{ keys: Scalar[]; raws: string[] }> = [];
    for (let r = rect.r0; r <= rect.r1; r++) {
      const raws: string[] = [];
      for (let c = rect.c0; c <= rect.c1; c++) raws.push(this.get(r, c)?.raw ?? "");
      rows.push({ keys: keys.map((k) => this.getValue(r, k.col)), raws });
    }
    rows.sort((a, b) => {
      for (let i = 0; i < keys.length; i++) {
        const c = compare(a.keys[i]!, b.keys[i]!);
        const cmp = typeof c === "number" ? c : 0;
        if (cmp !== 0) return keys[i]!.ascending ? cmp : -cmp;
      }
      return 0;
    });
    return this.batch(() => {
      for (let i = 0; i < rows.length; i++) {
        const raws = rows[i]!.raws;
        for (let j = 0; j < raws.length; j++) this.set(rect.r0 + i, rect.c0 + j, raws[j]!);
      }
    });
  }

  findAll(
    query: string,
    opts: { matchCase?: boolean; wholeCell?: boolean; inFormulas?: boolean } = {},
  ): Array<{ row: number; col: number }> {
    const q = opts.matchCase ? query : query.toLowerCase();
    const out: Array<{ row: number; col: number }> = [];
    this.forEachCell((row, col, cell) => {
      const hay = opts.inFormulas && cell.ast ? cell.raw : this.displayText(cell);
      const h = opts.matchCase ? hay : hay.toLowerCase();
      if (opts.wholeCell ? h === q : h.includes(q)) out.push({ row, col });
    });
    return out;
  }

  replaceAll(
    query: string,
    replacement: string,
    opts: { matchCase?: boolean; wholeCell?: boolean } = {},
  ): { count: number; result: RecalcResult } {
    if (query === "") return { count: 0, result: EMPTY_RECALC };
    const edits: Array<[number, number, string]> = [];
    this.forEachCell((row, col, cell) => {
      const raw = cell.raw;
      let next: string;
      if (opts.wholeCell) {
        const eq = opts.matchCase ? raw === query : raw.toLowerCase() === query.toLowerCase();
        next = eq ? replacement : raw;
      } else {
        next = replaceAllText(raw, query, replacement, opts.matchCase ?? false);
      }
      if (next !== raw) edits.push([row, col, next]);
    });
    if (edits.length === 0) return { count: 0, result: EMPTY_RECALC };
    const result = this.batch(() => {
      for (const [r, c, v] of edits) this.set(r, c, v);
    });
    return { count: edits.length, result };
  }

  removeDuplicates(
    rect: { r0: number; c0: number; r1: number; c1: number },
    keyCols?: number[],
  ): { removed: number; result: RecalcResult } {
    const cols = keyCols ?? rangeCols(rect);
    const seen = new Set<string>();
    const kept: string[][] = [];
    for (let r = rect.r0; r <= rect.r1; r++) {
      const raws: string[] = [];
      for (let c = rect.c0; c <= rect.c1; c++) raws.push(this.get(r, c)?.raw ?? "");
      const key = cols.map((c) => this.get(r, c)?.raw ?? "").join(" ");
      if (!seen.has(key)) {
        seen.add(key);
        kept.push(raws);
      }
    }
    const removed = rect.r1 - rect.r0 + 1 - kept.length;
    if (removed === 0) return { removed: 0, result: EMPTY_RECALC };
    const result = this.batch(() => {
      for (let r = rect.r0; r <= rect.r1; r++) {
        const row = kept[r - rect.r0];
        for (let c = rect.c0; c <= rect.c1; c++) {
          this.set(r, c, row ? (row[c - rect.c0] ?? "") : "");
        }
      }
    });
    return { removed, result };
  }

  textToColumns(col: number, r0: number, r1: number, delimiter: string): RecalcResult {
    return this.batch(() => {
      for (let r = r0; r <= r1; r++) {
        const raw = this.get(r, col)?.raw ?? "";
        if (raw === "" || delimiter === "") continue;
        const parts = raw.split(delimiter);
        for (let i = 0; i < parts.length; i++) this.set(r, col + i, parts[i]!);
      }
    });
  }

  setValidation(
    rect: { r0: number; c0: number; r1: number; c1: number },
    rule: ValidationRule,
  ): void {
    this.validations.push({ range: { ...rect }, rule });
  }

  clearValidations(): void {
    this.validations.length = 0;
  }

  get hasValidations(): boolean {
    return this.validations.length > 0;
  }

  listValidations(): readonly ValidationEntry[] {
    return this.validations;
  }

  mergeCells(rect: NameTarget): void {
    this.unmergeCells(rect);
    this.merges.push({ ...rect });
  }

  unmergeCells(rect: NameTarget): void {
    for (let i = this.merges.length - 1; i >= 0; i--) {
      const m = this.merges[i]!;
      const overlaps = m.r0 <= rect.r1 && m.r1 >= rect.r0 && m.c0 <= rect.c1 && m.c1 >= rect.c0;
      if (overlaps) this.merges.splice(i, 1);
    }
  }

  mergedAt(row: number, col: number): NameTarget | undefined {
    return this.merges.find((m) => row >= m.r0 && row <= m.r1 && col >= m.c0 && col <= m.c1);
  }

  get hasMerges(): boolean {
    return this.merges.length > 0;
  }

  listMerges(): readonly NameTarget[] {
    return this.merges;
  }

  setComment(row: number, col: number, text: string): void {
    const id = encodeCellId(row, col);
    if (text === "") this.comments.delete(id);
    else this.comments.set(id, text);
  }

  commentAt(row: number, col: number): string | undefined {
    return this.comments.get(encodeCellId(row, col));
  }

  get hasComments(): boolean {
    return this.comments.size > 0;
  }

  listComments(): Array<[CellId, string]> {
    return [...this.comments];
  }

  exportStyles(): Array<[CellId, CellStyle]> {
    const out: Array<[CellId, CellStyle]> = [];
    for (const [id, cell] of this.cells) {
      if (cell.styleId) out.push([id, this.styles.get(cell.styleId)]);
    }
    return out;
  }

  exportNumberFormats(): Array<[CellId, string]> {
    const out: Array<[CellId, string]> = [];
    for (const [id, cell] of this.cells) {
      if (cell.numFmtId) out.push([id, this.formats.get(cell.numFmtId)]);
    }
    return out;
  }

  validationAt(row: number, col: number): ValidationRule | undefined {
    let rule: ValidationRule | undefined;
    for (const v of this.validations) if (rangeContains(v.range, row, col)) rule = v.rule;
    return rule;
  }

  isValidAt(row: number, col: number): boolean {
    const rule = this.validationAt(row, col);
    if (!rule) return true;
    return validateValue(rule, this.getValue(row, col), this.get(row, col)?.raw ?? "");
  }

  listOptionsAt(row: number, col: number): string[] | undefined {
    const rule = this.validationAt(row, col);
    return rule?.kind === "list" ? rule.values : undefined;
  }

  snapshot(): Array<[CellId, string]> {
    return this.exportCells();
  }

  loadCells(entries: Array<[CellId, string]>): RecalcResult {
    this.resetContent();
    for (const [id, raw] of entries) this.applyRaw(id, raw);
    return this.recalcAll();
  }

  private applyStructural(op: StructuralOp): RecalcResult {
    const moved: Array<[CellId, Cell]> = [];
    for (const [id, cell] of this.cells) {
      const pos = moveCellId(rowOf(id), colOf(id), op);
      if (!pos || pos.row >= this.rowCount || pos.col >= this.colCount) continue;
      const newId = encodeCellId(pos.row, pos.col);
      moved.push([
        newId,
        cell.ast
          ? this.parseFormulaCell(transformFormula(cell.raw, op))
          : { raw: cell.raw, value: cell.value, type: cell.type },
      ]);
    }
    this.resetContent();
    for (const [id, cell] of moved) this.placeCell(id, cell);
    return this.recalcAll();
  }

  private resetContent(): void {
    this.cells.clear();
    this.graph = new DependencyGraph();
    this.volatileCells.clear();
    this.crossSheetCells.clear();
    this.merges.length = 0;
    this.comments.clear();
    this.formulaCount = 0;
    this.usedRows = 0;
    this.usedCols = 0;
  }

  private placeCell(id: CellId, cell: Cell): void {
    this.cells.set(id, cell);
    if (cell.ast) {
      const prec = this.precedentsOf(cell.ast);
      this.graph.setDependencies(id, prec);
      this.trackVolatile(id, cell.ast);
      this.trackCrossSheet(id, prec.hasCrossSheet);
      this.formulaCount += 1;
    }
    const r = rowOf(id);
    const c = colOf(id);
    if (r >= this.usedRows) this.usedRows = r + 1;
    if (c >= this.usedCols) this.usedCols = c + 1;
  }

  private applyRaw(id: CellId, raw: string): void {
    if (raw === "") return;
    this.placeCell(id, isFormula(raw) ? this.parseFormulaCell(raw) : { ...parseLiteral(raw), raw });
  }

  private parseFormulaCell(raw: string): Cell {
    try {
      return { raw, value: BLANK, type: ValueType.Empty, ast: parseFormula(raw) };
    } catch (e) {
      if (e instanceof FormulaError) return { raw, value: err("#ERROR!"), type: ValueType.Error };
      throw e;
    }
  }

  onRecalc(cb: (result: RecalcResult) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private runRecalc(seeds: CellId[]): RecalcResult {
    if (this.suspended) return EMPTY_RECALC;
    this.cfStatsCache.clear();
    // volatile + cross-sheet formulas re-evaluate every pass, so re-seed them each recalc
    const extra = this.volatileCells.size + this.crossSheetCells.size;
    const allSeeds =
      extra > 0 ? [...new Set([...seeds, ...this.volatileCells, ...this.crossSheetCells])] : seeds;
    const result = recalc(this.graph, allSeeds, {
      isFormula: (id) => this.cells.get(id)?.ast !== undefined,
      getValue: (id) => this.cells.get(id)?.value ?? BLANK,
      evaluate: (id) => this.evaluateCell(id),
      setValue: (id, value) => this.storeValue(id, value),
      equals: valueEquals,
      cycleValue: () => err("#CYCLE!"),
    });
    // fire on any real edit (seeds present), not only when a formula changed: a literal whose only
    // dependents live on another sheet has empty `changed` but must still trigger the workbook fan-out
    if (result.changed.length > 0 || seeds.length > 0) {
      for (const cb of this.listeners) cb(result);
    }
    return result;
  }

  private evaluateCell(id: CellId): Scalar {
    const cell = this.cells.get(id);
    if (!cell?.ast) return BLANK;
    this.evalCtx.cell = { row: rowOf(id), col: colOf(id) };
    const result = evaluate(cell.ast, this.evalCtx);
    return Array.isArray(result) ? (result[0]?.[0] ?? BLANK) : result;
  }

  private storeValue(id: CellId, value: Scalar): void {
    const cell = this.cells.get(id);
    if (cell) {
      cell.value = value;
      cell.type = valueType(value);
    }
  }

  get(row: number, col: number): Cell | undefined {
    return this.cells.get(encodeCellId(row, col));
  }

  getValue(row: number, col: number): Scalar {
    return this.cells.get(encodeCellId(row, col))?.value ?? BLANK;
  }

  setStyle(row: number, col: number, style: CellStyle): void {
    const id = encodeCellId(row, col);
    const cell = this.cells.get(id) ?? { raw: "", value: BLANK, type: ValueType.Empty };
    cell.styleId = this.styles.intern(style);
    this.cells.set(id, cell);
    if (row >= this.usedRows) this.usedRows = row + 1;
    if (col >= this.usedCols) this.usedCols = col + 1;
  }

  styleOf(cell: Cell): CellStyle {
    return this.styles.get(cell.styleId ?? 0);
  }

  styleAt(row: number, col: number): CellStyle {
    return this.styles.get(this.cells.get(encodeCellId(row, col))?.styleId ?? 0);
  }

  addConditionalRule(rule: ConditionalRule): void {
    this.addCfRule({ kind: "cellIs", range: rule.range, test: rule.test, style: rule.style });
  }

  addCfRule(rule: CfRule): void {
    this.cfRules.push(rule);
    this.cfStatsCache.clear();
  }

  listConditionalRules(): readonly CfRule[] {
    return this.cfRules;
  }

  removeConditionalRule(index: number): void {
    if (index >= 0 && index < this.cfRules.length) {
      this.cfRules.splice(index, 1);
      this.cfStatsCache.clear();
    }
  }

  clearConditionalRules(): void {
    this.cfRules.length = 0;
    this.cfStatsCache.clear();
  }

  private evalCondFormula(
    formula: string,
    range: CfRule["range"],
    row: number,
    col: number,
  ): boolean {
    try {
      const translated = translateFormula(formula, row - range.r0, col - range.c0);
      this.evalCtx.cell = { row, col };
      const v = evaluate(parseFormula(translated), this.evalCtx);
      if (typeof v === "number") return v !== 0;
      if (typeof v === "boolean") return v;
      return false;
    } catch {
      return false;
    }
  }

  conditionalStyleAt(row: number, col: number): CellStyle | undefined {
    return conditionalDecoration(this.cfHost, this.cfRules, this.cfStatsCache, row, col)?.style;
  }

  conditionalDecorationAt(row: number, col: number): Decoration | undefined {
    const d = conditionalDecoration(this.cfHost, this.cfRules, this.cfStatsCache, row, col);
    if (!d || (!d.dataBar && !d.icon)) return undefined;
    return d;
  }

  get hasConditionalRules(): boolean {
    return this.cfRules.length > 0;
  }

  effectiveStyleAt(row: number, col: number): CellStyle | undefined {
    const styleId = this.cells.get(encodeCellId(row, col))?.styleId;
    const base = styleId ? this.styles.get(styleId) : undefined;
    const cf = this.conditionalStyleAt(row, col);
    if (!base && !cf) return undefined;
    return { ...base, ...cf };
  }

  setNumberFormat(row: number, col: number, format: string): void {
    const id = encodeCellId(row, col);
    const cell = this.cells.get(id) ?? { raw: "", value: BLANK, type: ValueType.Empty };
    cell.numFmtId = this.formats.intern(format);
    this.cells.set(id, cell);
    if (row >= this.usedRows) this.usedRows = row + 1;
    if (col >= this.usedCols) this.usedCols = col + 1;
  }

  numberFormatAt(row: number, col: number): string {
    return this.formats.get(this.cells.get(encodeCellId(row, col))?.numFmtId ?? 0);
  }

  displayText(cell: Cell): string {
    return formatValue(cell.value, cell.numFmtId ? this.formats.get(cell.numFmtId) : undefined);
  }

  clear(row: number, col: number): RecalcResult {
    return this.set(row, col, "");
  }

  get cellCount(): number {
    return this.cells.size;
  }

  get usedRowCount(): number {
    return this.usedRows;
  }
  get usedColCount(): number {
    return this.usedCols;
  }

  forEachCell(cb: (row: number, col: number, cell: Cell) => void): void {
    for (const [id, cell] of this.cells) cb(rowOf(id), colOf(id), cell);
  }

  exportCells(): Array<[CellId, string]> {
    const out: Array<[CellId, string]> = [];
    for (const [id, cell] of this.cells) out.push([id, cell.raw]);
    return out;
  }

  toCSV(options: { delimiter?: string } = {}): string {
    const delimiter = options.delimiter ?? ",";
    const rows: string[][] = [];
    for (let r = 0; r < this.usedRows; r++) {
      const row: string[] = [];
      for (let c = 0; c < this.usedCols; c++) row.push(cellValueToField(this.getValue(r, c)));
      rows.push(row);
    }
    return rowsToCsv(rows, delimiter);
  }
}

function rangeCols(rect: { c0: number; c1: number }): number[] {
  const cols: number[] = [];
  for (let c = rect.c0; c <= rect.c1; c++) cols.push(c);
  return cols;
}

function replaceAllText(text: string, query: string, repl: string, matchCase: boolean): string {
  if (matchCase) return text.split(query).join(repl);
  const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  return text.replace(re, repl);
}
