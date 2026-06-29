export interface NameTarget {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

export class NamedRanges {
  private readonly map = new Map<string, NameTarget>();

  define(name: string, target: NameTarget): void {
    this.map.set(name.toUpperCase(), target);
  }

  get(name: string): NameTarget | undefined {
    return this.map.get(name.toUpperCase());
  }

  delete(name: string): boolean {
    return this.map.delete(name.toUpperCase());
  }

  list(): string[] {
    return [...this.map.keys()];
  }
}
