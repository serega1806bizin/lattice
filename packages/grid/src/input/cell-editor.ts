import { cycleAbsolute, scanFormulaRefs } from "@lattice/core";

export type CommitDir = "down" | "up" | "right" | "left" | "none";

export interface EditorRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export class CellEditor {
  private readonly input: HTMLInputElement;
  private active = false;
  private committing = false;

  private pointSpan: { start: number; end: number } | null = null;

  onCommit: (value: string, dir: CommitDir) => void = () => {};
  onCancel: () => void = () => {};
  onInput: () => void = () => {};

  onKey: (e: KeyboardEvent) => boolean = () => false;

  constructor(host: HTMLElement, font: string) {
    const input = host.ownerDocument.createElement("input");
    input.type = "text";
    input.spellcheck = false;
    Object.assign(input.style, {
      position: "absolute",
      display: "none",
      font,
      border: "2px solid #1a73e8",
      outline: "none",
      padding: "0 3px",
      margin: "0",
      boxSizing: "border-box",
      background: "#fff",
      zIndex: "5",
    });
    input.addEventListener("keydown", (e) => this.handleKey(e));
    input.addEventListener("input", () => {
      this.pointSpan = null;
      this.onInput();
    });
    input.addEventListener("blur", () => {
      if (this.active) this.commit("none");
    });
    host.appendChild(input);
    this.input = input;
  }

  get isEditing(): boolean {
    return this.active;
  }

  get value(): string {
    return this.input.value;
  }

  get caret(): number {
    return this.input.selectionStart ?? this.input.value.length;
  }

  isFormula(): boolean {
    return this.active && this.input.value.startsWith("=");
  }

  canPointInsert(): boolean {
    if (!this.isFormula()) return false;
    const span = this.pointSpan;
    const caret = this.caret;
    if (span && caret === span.end) return true;
    const before = this.input.value[caret - 1] ?? "=";
    return "=+-*/^%&(,:<> ".includes(before);
  }

  show(rect: EditorRect, initial: string): void {
    this.position(rect);
    this.input.value = initial;
    this.input.style.display = "block";
    this.active = true;
    this.pointSpan = null;
    this.input.focus();
    const end = this.input.value.length;
    this.input.setSelectionRange(end, end);
  }

  reposition(rect: EditorRect): void {
    if (this.active) this.position(rect);
  }

  focusInput(): void {
    this.input.focus();
  }

  setValueAndCaret(value: string, caret: number): void {
    this.input.value = value;
    this.input.setSelectionRange(caret, caret);
    this.pointSpan = null;
  }

  insertReference(refText: string): void {
    const v = this.input.value;
    const span = this.pointSpan;
    const caret = this.caret;
    let start: number;
    let end: number;
    if (span && caret === span.end && v.slice(span.start, span.end).length > 0) {
      start = span.start;
      end = span.end;
    } else {
      start = caret;
      end = caret;
    }
    const next = v.slice(0, start) + refText + v.slice(end);
    const newEnd = start + refText.length;
    this.input.value = next;
    this.input.setSelectionRange(newEnd, newEnd);
    this.pointSpan = { start, end: newEnd };
    this.onInput();
  }

  hide(): void {
    this.active = false;
    this.pointSpan = null;
    this.input.style.display = "none";
  }

  destroy(): void {
    this.input.remove();
  }

  private position(rect: EditorRect): void {
    Object.assign(this.input.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${Math.max(rect.width, 60)}px`,
      height: `${rect.height}px`,
    });
  }

  private handleKey(e: KeyboardEvent): void {
    e.stopPropagation();
    if (this.onKey(e)) return;

    if (e.key === "F4" && this.isFormula()) {
      e.preventDefault();
      this.cycleAbsAtCaret();
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") {
      this.pointSpan = null;
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      this.commit(e.shiftKey ? "up" : "down");
    } else if (e.key === "Tab") {
      e.preventDefault();
      this.commit(e.shiftKey ? "left" : "right");
    } else if (e.key === "Escape") {
      e.preventDefault();
      this.cancel();
    }
  }

  private cycleAbsAtCaret(): void {
    const body = this.input.value.slice(1);
    const bodyCaret = Math.max(0, this.caret - 1);
    const ref = scanFormulaRefs(body).find((r) => bodyCaret >= r.start && bodyCaret <= r.end);
    if (!ref) return;
    const cycled = cycleAbsolute(ref.text);
    const abs = 1 + ref.start;
    const next =
      this.input.value.slice(0, abs) + cycled + this.input.value.slice(abs + ref.text.length);
    const caret = abs + cycled.length;
    this.input.value = next;
    this.input.setSelectionRange(caret, caret);
    this.pointSpan = { start: abs, end: caret };
    this.onInput();
  }

  private commit(dir: CommitDir): void {
    if (!this.active || this.committing) return;
    this.committing = true;
    const value = this.input.value;
    this.hide();
    this.committing = false;
    this.onCommit(value, dir);
  }

  private cancel(): void {
    if (!this.active) return;
    this.hide();
    this.onCancel();
  }
}
