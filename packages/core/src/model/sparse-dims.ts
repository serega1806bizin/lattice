import { Fenwick } from "./fenwick";

export const MIN_DIM_SIZE = 4;

export class SparseDims {
  readonly count: number;
  readonly defaultSize: number;
  private readonly overrides = new Map<number, number>();
  private fenwick: Fenwick | null = null;

  constructor(count: number, defaultSize: number) {
    if (count < 0) throw new RangeError(`count must be >= 0: ${count}`);
    if (defaultSize < MIN_DIM_SIZE) throw new RangeError(`defaultSize too small: ${defaultSize}`);
    this.count = count;
    this.defaultSize = defaultSize;
  }

  size(index: number): number {
    return this.overrides.get(index) ?? this.defaultSize;
  }

  overrideEntries(): Array<[number, number]> {
    return [...this.overrides];
  }

  setSize(index: number, size: number): void {
    if (index < 0 || index >= this.count) throw new RangeError(`index out of range: ${index}`);
    const next = Math.max(MIN_DIM_SIZE, Math.round(size));
    const prev = this.size(index);
    if (next === prev) return;
    this.overrides.set(index, next);
    if (this.fenwick) {
      this.fenwick.add(index, next - prev);
    } else {
      this.materialize();
    }
  }

  private materialize(): void {
    const sizes = new Float64Array(this.count);
    sizes.fill(this.defaultSize);
    for (const [i, s] of this.overrides) sizes[i] = s;
    this.fenwick = Fenwick.fromSizes(sizes);
  }

  offsetOf(index: number): number {
    if (index <= 0) return 0;
    if (index >= this.count) return this.totalSize();
    return this.fenwick ? this.fenwick.prefix(index) : index * this.defaultSize;
  }

  totalSize(): number {
    return this.fenwick ? this.fenwick.total : this.count * this.defaultSize;
  }

  indexAt(pixel: number): number {
    if (this.count === 0) return 0;
    if (pixel <= 0) return 0;
    const total = this.totalSize();
    if (pixel >= total) return this.count - 1;
    if (this.fenwick) return this.fenwick.indexAt(pixel);
    return Math.min(this.count - 1, Math.floor(pixel / this.defaultSize));
  }
}
