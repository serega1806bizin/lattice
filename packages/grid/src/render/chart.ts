export type ChartType = "column" | "line" | "pie";

export interface ChartSpec {
  type: ChartType;
  values: number[];
  labels?: string[];
  title?: string;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const CHART_COLORS = [
  "#4e79a7",
  "#f28e2b",
  "#e15759",
  "#76b7b2",
  "#59a14f",
  "#edc948",
  "#b07aa1",
  "#ff9da7",
];

export function valueSpan(values: number[]): { lo: number; hi: number; span: number } {
  let lo = 0;
  let hi = 0;
  for (const v of values) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return { lo, hi, span: hi - lo || 1 };
}

export function barBoxes(values: number[], w: number, h: number): Box[] {
  const { hi, span } = valueSpan(values);
  const n = values.length || 1;
  const slot = w / n;
  const barW = slot * 0.7;
  const pad = (slot - barW) / 2;
  const baseline = h * (hi / span);
  return values.map((v, i) => {
    const bh = (Math.abs(v) / span) * h;
    const y = v >= 0 ? baseline - bh : baseline;
    return { x: i * slot + pad, y, w: barW, h: bh };
  });
}

export function linePoints(
  values: number[],
  w: number,
  h: number,
): Array<{ x: number; y: number }> {
  const { lo, span } = valueSpan(values);
  const n = values.length;
  return values.map((v, i) => ({
    x: n <= 1 ? w / 2 : (i / (n - 1)) * w,
    y: h - ((v - lo) / span) * h,
  }));
}

export interface PieSlice {
  start: number;
  end: number;
  fraction: number;
}

export function pieSlices(values: number[]): PieSlice[] {
  const total = values.reduce((s, v) => s + Math.abs(v), 0) || 1;
  let angle = -Math.PI / 2;
  return values.map((v) => {
    const fraction = Math.abs(v) / total;
    const start = angle;
    angle += fraction * 2 * Math.PI;
    return { start, end: angle, fraction };
  });
}

const PAD = 28;

export function drawChart(
  ctx: CanvasRenderingContext2D,
  spec: ChartSpec,
  width: number,
  height: number,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#1a1a1a";
  ctx.font = "13px system-ui, sans-serif";
  ctx.textBaseline = "top";
  if (spec.title) ctx.fillText(spec.title, PAD, 6);

  const top = spec.title ? 26 : 10;
  const plot: Box = { x: PAD, y: top, w: width - PAD * 2, h: height - top - PAD };
  if (plot.w <= 0 || plot.h <= 0 || spec.values.length === 0) return;

  if (spec.type === "pie") {
    drawPie(ctx, spec, width, height);
    return;
  }

  const { hi, span } = valueSpan(spec.values);
  const zeroY = plot.y + (hi / span) * plot.h;
  ctx.strokeStyle = "#cccccc";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plot.x, zeroY);
  ctx.lineTo(plot.x + plot.w, zeroY);
  ctx.stroke();

  if (spec.type === "column") {
    const boxes = barBoxes(spec.values, plot.w, plot.h);
    boxes.forEach((b, i) => {
      ctx.fillStyle = CHART_COLORS[i % CHART_COLORS.length]!;
      ctx.fillRect(plot.x + b.x, plot.y + b.y, b.w, b.h);
    });
  } else {
    const pts = linePoints(spec.values, plot.w, plot.h);
    ctx.strokeStyle = CHART_COLORS[0]!;
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = plot.x + p.x;
      const y = plot.y + p.y;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = CHART_COLORS[0]!;
    for (const p of pts) {
      ctx.beginPath();
      ctx.arc(plot.x + p.x, plot.y + p.y, 3, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
}

function drawPie(
  ctx: CanvasRenderingContext2D,
  spec: ChartSpec,
  width: number,
  height: number,
): void {
  const cx = width / 2;
  const cy = height / 2 + (spec.title ? 8 : 0);
  const radius = Math.min(width, height) / 2 - PAD;
  pieSlices(spec.values).forEach((s, i) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, s.start, s.end);
    ctx.closePath();
    ctx.fillStyle = CHART_COLORS[i % CHART_COLORS.length]!;
    ctx.fill();
  });
}
