import { functionHelp } from "@lattice/core";

export interface AcRect {
  left: number;
  top: number;
  height: number;
}

export class Autocomplete {
  private readonly list: HTMLDivElement;
  private readonly tip: HTMLDivElement;
  private items: string[] = [];
  private index = 0;
  private mode: "none" | "list" | "tip" = "none";

  onPick: (name: string) => void = () => {};

  constructor(host: HTMLElement, font: string) {
    const doc = host.ownerDocument;

    this.tip = doc.createElement("div");
    Object.assign(this.tip.style, {
      position: "absolute",
      display: "none",
      font,
      background: "#2b2b2b",
      color: "#fff",
      padding: "2px 7px",
      borderRadius: "3px",
      zIndex: "7",
      whiteSpace: "nowrap",
      pointerEvents: "none",
    });

    this.list = doc.createElement("div");
    Object.assign(this.list.style, {
      position: "absolute",
      display: "none",
      background: "#fff",
      border: "1px solid #b9b9b9",
      boxShadow: "0 4px 12px rgba(0,0,0,0.18)",
      borderRadius: "3px",
      zIndex: "8",
      maxHeight: "184px",
      overflowY: "auto",
      font,
      minWidth: "240px",
    });

    host.appendChild(this.tip);
    host.appendChild(this.list);
  }

  get listOpen(): boolean {
    return this.mode === "list";
  }

  showFunctions(rect: AcRect, items: string[]): void {
    if (items.length === 0) {
      if (this.mode === "list") this.hide();
      return;
    }
    this.items = items;
    this.index = 0;
    this.mode = "list";
    this.tip.style.display = "none";
    this.renderList();
    Object.assign(this.list.style, {
      left: `${rect.left}px`,
      top: `${rect.top + rect.height}px`,
      display: "block",
    });
  }

  showTip(rect: AcRect, text: string): void {
    this.mode = "tip";
    this.list.style.display = "none";
    this.tip.textContent = text;
    Object.assign(this.tip.style, {
      left: `${rect.left}px`,
      top: `${Math.max(0, rect.top - 22)}px`,
      display: "block",
    });
  }

  hide(): void {
    this.mode = "none";
    this.list.style.display = "none";
    this.tip.style.display = "none";
  }

  move(delta: number): void {
    if (this.mode !== "list" || this.items.length === 0) return;
    this.index = (this.index + delta + this.items.length) % this.items.length;
    this.renderList();
  }

  current(): string | null {
    return this.mode === "list" ? (this.items[this.index] ?? null) : null;
  }

  destroy(): void {
    this.list.remove();
    this.tip.remove();
  }

  private renderList(): void {
    const doc = this.list.ownerDocument;
    this.list.replaceChildren();
    this.items.forEach((name, i) => {
      const row = doc.createElement("div");
      row.style.padding = "2px 8px";
      row.style.cursor = "pointer";
      row.style.whiteSpace = "nowrap";
      if (i === this.index) row.style.background = "#e0e7ff";

      const strong = doc.createElement("strong");
      strong.textContent = name;
      const tail = doc.createElement("span");
      tail.style.color = "#888";
      tail.style.marginLeft = "8px";
      tail.textContent = functionHelp(name).description;
      row.append(strong, tail);

      row.addEventListener("mousedown", (e) => {
        e.preventDefault();
        this.onPick(name);
      });
      this.list.appendChild(row);
      if (i === this.index && typeof row.scrollIntoView === "function") {
        row.scrollIntoView({ block: "nearest" });
      }
    });
  }
}
