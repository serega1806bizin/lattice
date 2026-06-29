export const SAFE_SPACER_PX = 10_000_000;

export function spacerExtent(content: number): number {
  return Math.max(1, Math.min(content, SAFE_SPACER_PX));
}

export function scrollScale(content: number): number {
  return content / spacerExtent(content);
}

export interface ScrollState {
  x: number;
  y: number;
}

interface Axis {
  content: number;
  body: number;
  scale: number;
}

export class ScrollController {
  private readonly scrollEl: HTMLElement;
  private readonly spacer: HTMLElement;
  private readonly listener: () => void;
  private readonly wheelListener: (e: WheelEvent) => void;
  private x = 0;
  private y = 0;
  private syncing = false;
  private colAxis: Axis = { content: 0, body: 0, scale: 1 };
  private rowAxis: Axis = { content: 0, body: 0, scale: 1 };

  constructor(
    scrollEl: HTMLElement,
    spacer: HTMLElement,
    private readonly onChange: () => void,
  ) {
    this.scrollEl = scrollEl;
    this.spacer = spacer;
    this.listener = (): void => this.onScroll();
    this.wheelListener = (e: WheelEvent): void => this.onWheel(e);
    scrollEl.addEventListener("scroll", this.listener, { passive: true });
    scrollEl.addEventListener("wheel", this.wheelListener, { passive: false });
  }

  setExtents(contentW: number, contentH: number, bodyW: number, bodyH: number): void {
    const spacerW = spacerExtent(contentW);
    const spacerH = spacerExtent(contentH);
    this.spacer.style.width = `${spacerW}px`;
    this.spacer.style.height = `${spacerH}px`;
    this.colAxis = { content: contentW, body: bodyW, scale: contentW / spacerW };
    this.rowAxis = { content: contentH, body: bodyH, scale: contentH / spacerH };
    this.clampAndSync();
  }

  get state(): ScrollState {
    return { x: this.x, y: this.y };
  }

  private maxLogical(axis: Axis): number {
    return Math.max(0, axis.content - axis.body);
  }

  private onScroll(): void {
    if (this.syncing) return;
    this.x = Math.min(this.maxLogical(this.colAxis), this.scrollEl.scrollLeft * this.colAxis.scale);
    this.y = Math.min(this.maxLogical(this.rowAxis), this.scrollEl.scrollTop * this.rowAxis.scale);
    this.onChange();
  }

  private onWheel(e: WheelEvent): void {
    const needX = this.colAxis.scale > 1;
    const needY = this.rowAxis.scale > 1;
    if (!needX && !needY) return;
    e.preventDefault();
    const step = e.deltaMode === 1 ? 16 : 1;
    this.scrollBy(e.deltaX * step, e.deltaY * step);
  }

  scrollBy(dx: number, dy: number): void {
    this.scrollTo(this.x + dx, this.y + dy);
  }

  scrollTo(x: number, y: number): void {
    this.x = Math.min(this.maxLogical(this.colAxis), Math.max(0, x));
    this.y = Math.min(this.maxLogical(this.rowAxis), Math.max(0, y));
    this.syncThumb();
    this.onChange();
  }

  private clampAndSync(): void {
    this.x = Math.min(this.maxLogical(this.colAxis), this.x);
    this.y = Math.min(this.maxLogical(this.rowAxis), this.y);
    this.syncThumb();
  }

  private syncThumb(): void {
    this.syncing = true;
    this.scrollEl.scrollLeft = this.x / this.colAxis.scale;
    this.scrollEl.scrollTop = this.y / this.rowAxis.scale;
    this.syncing = false;
  }

  destroy(): void {
    this.scrollEl.removeEventListener("scroll", this.listener);
    this.scrollEl.removeEventListener("wheel", this.wheelListener);
  }
}
