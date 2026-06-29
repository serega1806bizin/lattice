const noop = (): void => {};

function stubContext(): CanvasRenderingContext2D {
  const ctx: Record<string, unknown> = {
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    font: "",
    textAlign: "start",
    textBaseline: "alphabetic",
    save: noop,
    restore: noop,
    setTransform: noop,
    translate: noop,
    scale: noop,
    clearRect: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    rect: noop,
    clip: noop,
    stroke: noop,
    fill: noop,
    fillText: noop,
    measureText: (text: string): TextMetrics => ({ width: text.length * 7 }) as TextMetrics,
  };
  return ctx as unknown as CanvasRenderingContext2D;
}

HTMLCanvasElement.prototype.getContext = function getContext(): CanvasRenderingContext2D | null {
  return stubContext();
} as HTMLCanvasElement["getContext"];
