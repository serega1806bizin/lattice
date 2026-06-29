import { colOf, rowOf } from "../contracts";
import type { CellId } from "../contracts";
import type { Precedents } from "./extract-deps";
import { RangeDependencyIndex, type RangeDepId } from "./range-index";

export class DependencyGraph {
  private readonly pointDeps = new Map<CellId, Set<CellId>>();
  private readonly outPoints = new Map<CellId, CellId[]>();
  private readonly outRanges = new Map<CellId, RangeDepId[]>();
  private readonly rangeIndex = new RangeDependencyIndex();

  setDependencies(cell: CellId, precedents: Precedents): void {
    this.clearDependencies(cell);
    if (precedents.cells.length > 0) {
      const pts: CellId[] = [];
      for (const p of precedents.cells) {
        let set = this.pointDeps.get(p);
        if (!set) {
          set = new Set();
          this.pointDeps.set(p, set);
        }
        set.add(cell);
        pts.push(p);
      }
      this.outPoints.set(cell, pts);
    }
    if (precedents.ranges.length > 0) {
      const ids: RangeDepId[] = [];
      for (const rect of precedents.ranges) ids.push(this.rangeIndex.register(rect, cell));
      this.outRanges.set(cell, ids);
    }
  }

  clearDependencies(cell: CellId): void {
    const pts = this.outPoints.get(cell);
    if (pts) {
      for (const p of pts) {
        const set = this.pointDeps.get(p);
        if (set) {
          set.delete(cell);
          if (set.size === 0) this.pointDeps.delete(p);
        }
      }
      this.outPoints.delete(cell);
    }
    const ids = this.outRanges.get(cell);
    if (ids) {
      for (const id of ids) this.rangeIndex.unregister(id);
      this.outRanges.delete(cell);
    }
  }

  collectDependents(cell: CellId, out: (dependent: CellId) => void): void {
    this.pointDeps.get(cell)?.forEach(out);
    this.rangeIndex.queryCell(rowOf(cell), colOf(cell), out);
  }

  get rangeCount(): number {
    return this.rangeIndex.size;
  }
}
