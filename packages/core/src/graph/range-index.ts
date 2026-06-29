import type { CellId } from "../contracts";

export interface Rect {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

export type RangeDepId = number;

const BUCKET = 64;
const COL_BUCKETS = 4096;

function bucketKey(rowBucket: number, colBucket: number): number {
  return rowBucket * COL_BUCKETS + colBucket;
}

export class RangeDependencyIndex {
  private readonly buckets = new Map<number, Set<RangeDepId>>();
  private readonly byId = new Map<RangeDepId, { rect: Rect; dependent: CellId }>();
  private nextId: RangeDepId = 1;

  register(rect: Rect, dependent: CellId): RangeDepId {
    const id = this.nextId++;
    this.byId.set(id, { rect, dependent });
    this.forEachBucket(rect, (key) => {
      let set = this.buckets.get(key);
      if (!set) {
        set = new Set();
        this.buckets.set(key, set);
      }
      set.add(id);
    });
    return id;
  }

  unregister(id: RangeDepId): void {
    const entry = this.byId.get(id);
    if (!entry) return;
    this.forEachBucket(entry.rect, (key) => {
      const set = this.buckets.get(key);
      if (set) {
        set.delete(id);
        if (set.size === 0) this.buckets.delete(key);
      }
    });
    this.byId.delete(id);
  }

  queryCell(row: number, col: number, out: (dependent: CellId) => void): void {
    const set = this.buckets.get(bucketKey(Math.floor(row / BUCKET), Math.floor(col / BUCKET)));
    if (!set) return;
    for (const id of set) {
      const entry = this.byId.get(id);
      if (!entry) continue;
      const { rect, dependent } = entry;
      if (row >= rect.r0 && row <= rect.r1 && col >= rect.c0 && col <= rect.c1) out(dependent);
    }
  }

  get size(): number {
    return this.byId.size;
  }

  private forEachBucket(rect: Rect, fn: (key: number) => void): void {
    const rb0 = Math.floor(rect.r0 / BUCKET);
    const rb1 = Math.floor(rect.r1 / BUCKET);
    const cb0 = Math.floor(rect.c0 / BUCKET);
    const cb1 = Math.floor(rect.c1 / BUCKET);
    for (let rb = rb0; rb <= rb1; rb++) {
      for (let cb = cb0; cb <= cb1; cb++) fn(bucketKey(rb, cb));
    }
  }
}
