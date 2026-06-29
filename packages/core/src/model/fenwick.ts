export class Fenwick {
  private readonly n: number;
  private readonly tree: Float64Array;
  private totalSize: number;

  private constructor(n: number) {
    this.n = n;
    this.tree = new Float64Array(n + 1);
    this.totalSize = 0;
  }

  static fromSizes(sizes: ArrayLike<number>): Fenwick {
    const n = sizes.length;
    const f = new Fenwick(n);
    const tree = f.tree;
    let total = 0;
    for (let i = 1; i <= n; i++) {
      const v = sizes[i - 1] ?? 0;
      tree[i] = (tree[i] ?? 0) + v;
      total += v;
      const parent = i + (i & -i);
      if (parent <= n) tree[parent] = (tree[parent] ?? 0) + (tree[i] ?? 0);
    }
    f.totalSize = total;
    return f;
  }

  get size(): number {
    return this.n;
  }

  get total(): number {
    return this.totalSize;
  }

  prefix(count: number): number {
    let i = count < this.n ? count : this.n;
    if (i < 0) i = 0;
    let sum = 0;
    while (i > 0) {
      sum += this.tree[i] ?? 0;
      i -= i & -i;
    }
    return sum;
  }

  add(index: number, delta: number): void {
    let i = index + 1;
    while (i <= this.n) {
      this.tree[i] = (this.tree[i] ?? 0) + delta;
      i += i & -i;
    }
    this.totalSize += delta;
  }

  indexAt(y: number): number {
    if (this.n === 0) return 0;
    if (y < 0) return 0;
    if (y >= this.totalSize) return this.n - 1;

    let pos = 0;
    let remaining = y;
    let pw = 1;
    while (pw * 2 <= this.n) pw *= 2;
    for (; pw > 0; pw = Math.floor(pw / 2)) {
      const next = pos + pw;
      if (next <= this.n) {
        const t = this.tree[next] ?? 0;
        if (t <= remaining) {
          pos = next;
          remaining -= t;
        }
      }
    }
    return pos;
  }
}
