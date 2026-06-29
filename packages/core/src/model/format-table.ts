export class FormatTable {
  private readonly byFormat = new Map<string, number>();
  private readonly formats: string[] = [];

  constructor() {
    this.intern("");
  }

  intern(format: string): number {
    const existing = this.byFormat.get(format);
    if (existing !== undefined) return existing;
    const id = this.formats.length;
    this.formats.push(format);
    this.byFormat.set(format, id);
    return id;
  }

  get(id: number): string {
    return this.formats[id] ?? "";
  }

  get size(): number {
    return this.formats.length;
  }
}
