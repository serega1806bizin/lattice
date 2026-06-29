import { Bench } from "tinybench";
import {
  BLANK,
  evaluateFormula,
  Fenwick,
  parseFormula,
  Workbook,
} from "../../packages/core/src/index";
import type { EvalContext, Scalar } from "../../packages/core/src/index";

const emptyCtx: EvalContext = {
  getCell: () => BLANK,
  getRange: (): Scalar[][] => [[BLANK]],
};

function buildChain(n: number): Workbook {
  const wb = Workbook.create();
  const sheet = wb.addSheet("S", { rows: n + 10, cols: 4 });
  sheet.batch(() => {
    sheet.set(0, 0, "1");
    for (let r = 1; r < n; r++) sheet.set(r, 0, `=A${r}+1`);
  });
  return wb;
}

function makeCsv(rows: number): string {
  const lines = ["id,double,mod,label,score"];
  for (let r = 1; r <= rows; r++) {
    lines.push(`${r},${r * 2},${r % 7},x${r},${(r * 1.5).toFixed(2)}`);
  }
  return lines.join("\n");
}

async function main(): Promise<void> {
  const chainSheet = buildChain(1000).getSheet(0)!;
  const big = Fenwick.fromSizes(new Array(100_000).fill(20));
  let tick = 0;

  const bench = new Bench({ time: 250 });
  bench
    .add("parse  =SUM(A1:A100)+B1*2", () => {
      parseFormula("=SUM(A1:A100)+B1*2");
    })
    .add("evaluate =SUM(A1:A100)", () => {
      evaluateFormula("=SUM(A1:A100)", emptyCtx);
    })
    .add("recalc chain depth 1000 (edit root)", () => {
      chainSheet.set(0, 0, String(++tick));
    })
    .add("Fenwick indexAt ×1000 over 100k rows", () => {
      let acc = 0;
      for (let i = 0; i < 1000; i++) acc += big.indexAt((i * 1731) % 2_000_000);
      return acc;
    });

  await bench.run();
  console.table(bench.table());

  const rows = 100_000;
  const csv = makeCsv(rows);
  const t0 = performance.now();
  const wb = Workbook.fromCSV(csv);
  const ms = performance.now() - t0;
  console.log(
    `\nfromCSV: ${rows.toLocaleString()} rows × 5 cols → ` +
      `${wb.getSheet(0)!.cellCount.toLocaleString()} cells in ${ms.toFixed(0)} ms`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
