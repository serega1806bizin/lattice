# lattice

A **browser spreadsheet engine built from scratch** — a formula language, an incremental
recalculation engine over a cell dependency graph, and a Canvas-virtualized grid that scrolls a
**1,000,000-row** sheet at 60fps. No backend; the demo is a static site.

[![CI](https://github.com/serega1806bizin/lattice/actions/workflows/ci.yml/badge.svg)](https://github.com/serega1806bizin/lattice/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%E2%89%A522-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict%20ESM-3178C6?logo=typescript&logoColor=white)
![Tests](https://img.shields.io/badge/tests-337%20passing-brightgreen)

**[▶ Live demo](https://serega1806bizin.github.io/lattice/)**

The project exists to demonstrate two genuinely hard subsystems end to end: a **reactive
computation graph** (parse → AST → evaluate → incrementally recompute) and a **render loop that
stays inside a 16.6 ms frame budget** over a million rows. The axis is algorithms and performance,
and the headline numbers are [measured](#measured-performance), not guessed.

## What it does

- **Formula language & engine** — a hand-written lexer → Pratt parser (Excel operator precedence:
  `^` and unary minus handled correctly, `%` postfix) → tree-walking evaluator with Excel coercion
  rules and a pluggable registry of **200+ functions** (math, statistics, text, logical, lookup,
  date/time, financial, information, and dynamic-array families). `#CYCLE!` detection included.
- **Excel-style formula editing** — type `=` then **click or drag cells to insert references**
  (plus arrow-key "pointing"), colored range-finder highlights, a name box and formula bar,
  **function autocomplete** with argument tooltips, and **F4** absolute/relative toggling.
- **Incremental recalculation** — a dependency graph with `precedents`/`dependents`, dirty-set →
  transitive closure → topological (Kahn) evaluation, **range-dependency bucketing** so
  `SUM(A1:A100000)` doesn't create 100k edges, cut-on-no-change, **volatile** re-seeding
  (`RAND`/`NOW`), and cross-sheet references (`Sheet2!A1`).
- **Canvas grid** — visible-window virtualization, a **Fenwick tree** mapping scroll offset ↔ row/col
  index in `O(log n)` for variable sizes, a hybrid clamped-spacer scroll that reaches 1M+ rows,
  DPR-correct text, drag-resize/autofit, frozen panes, whole-row/column and select-all, and
  undo/redo through a command bus.
- **Formatting** — a real number-format engine (sections, `[Red]`, scientific, date/time), borders,
  fonts, alignment, merged cells, named cell styles, Format Painter, and **conditional formatting**
  (color scales, data bars, icon sets, formula rules).
- **Data tools** — multi-key sort, find & replace, remove duplicates, data validation, text-to-columns,
  fill handle with series detection, AutoSum, and paste-special.
- **IO & persistence** — streaming CSV, XLSX (values + formulas), and a versioned JSON format that
  round-trips styles, number formats, conditional formatting, validations, merges and comments.
- **Off the main thread** — an optional `@lattice/worker` runs the engine in a Web Worker.

The demo shell adds a tabbed Excel-style ribbon and EN/UK localization on top of the library.

## Measured performance

Numbers below are medians from the benchmark harness (`pnpm bench`, [tinybench](https://github.com/tinylibs/tinybench)),
measured on an **AMD Ryzen 5 5600 · Node 22 · Windows 11**. Reproduce them yourself with one command.

| Operation                                            |  Median | Notes                                |
| ---------------------------------------------------- | ------: | ------------------------------------ |
| Parse `=SUM(A1:A100)+B1*2`                           | ~1.2 µs | ≈ 830k parses/sec                    |
| Evaluate `=SUM(A1:A100)`                             | ~1.0 µs | ≈ 1.0M evals/sec                     |
| Recalc a 1,000-cell dependency chain (edit the root) | ~1.2 ms | full re-topo + evaluate, < one frame |
| `Fenwick.indexAt` over 100,000 rows                  |  ~97 ns | offset → index, per lookup           |
| Load CSV → 500,005 cells (100k rows × 5 cols)        | ~240 ms | parse + populate the model           |

In the live demo, the grid holds **60fps while scrolling a 1,000,000-row sheet** (there's a live FPS
overlay), and the title bar reports the real fill time for the selected dataset.

## Architecture

```mermaid
flowchart TB
  subgraph view["@lattice/grid — render + input"]
    GRID["Canvas renderer · viewport · Fenwick dims"]
    OPS["ops: clipboard · format · fill · data"]
    EDIT["DOM overlay editor + autocomplete"]
  end
  subgraph core["@lattice/core — DOM-free engine"]
    PARSE["formula: lexer → Pratt → AST → evaluate"]
    GRAPH["graph: precedents/dependents · recalc · cycles"]
    MODEL["model: sparse cells · styles · dims"]
  end
  DEMO["apps/demo — React 19 + Vite"]
  DEMO --> GRID --> core
  EDIT --> GRID
  OPS --> core
```

The boundary between `core` (engine) and `grid` (view) is an enforced invariant: `core` has **no DOM
access** — at compile time (its tsconfig omits the `DOM` lib) and at lint time
(`no-restricted-globals`/`no-restricted-imports`). So the engine is unit-testable without a browser
and embeddable on its own. A few choices carry the project: cell ids are packed by multiplication
(`row * COL_COUNT + col`, since `row << 14 | col` silently corrupts rows ≥ 2¹⁷), the grid reaches
1M+ rows via a clamped scroll spacer mapped to a logical offset, and engine values are
structured-clone-safe so recalc can move to a Web Worker unchanged.

```
packages/
  core/    engine: formula · functions · graph · model · refs · io   (@lattice/core, no DOM)
  grid/    Canvas renderer, virtualization, input/selection/editor   (@lattice/grid)
  worker/  off-main-thread engine host + main-thread proxy           (@lattice/worker)
apps/
  demo/    React 19 + Vite shell (ribbon + benchmark mode)           (@lattice/demo)
bench/     tinybench performance harness                             (@lattice/bench)
```

## Run it locally

```bash
pnpm install
pnpm dev            # demo at http://localhost:5173

pnpm typecheck      # tsc --noEmit across every package
pnpm lint           # ESLint (incl. the core-stays-DOM-free invariant)
pnpm format:check   # Prettier
pnpm build          # tsup builds the libraries; Vite builds the demo
pnpm test           # Vitest — 337 unit/integration tests
pnpm bench          # the performance harness above
```

## Testing & quality

**337 tests** (Vitest) cover the engine, graph, model, IO and grid; the formula evaluator is also
property-fuzzed to guarantee it only ever returns a value or an error and never throws. Every push
runs the same gate in [GitHub Actions](.github/workflows/ci.yml): typecheck · lint · format · build ·
test, plus the benchmarks as an informational job. The demo deploys to GitHub Pages on green `main`.

## Tech stack

Node 22 · TypeScript (strict, ESM, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`) ·
Canvas 2D (no render library) · React 19 + Vite (demo shell only) · Vitest + tinybench · tsup ·
pnpm workspaces · flat ESLint config · GitHub Actions.

## License

[MIT](LICENSE) © Serhii Bizin
