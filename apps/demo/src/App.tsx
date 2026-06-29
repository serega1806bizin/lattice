import { Workbook } from "@lattice/core";
import { Grid, drawChart, type ChartType } from "@lattice/grid";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { FpsOverlay } from "./components/FpsOverlay";
import { fillDemoSheet } from "./data";
import { STRINGS, type Lang } from "./i18n";
import { Ribbon, RIBBON_TABS, type RibbonTab } from "./ribbon";

const SHEET_ROWS = 1_000_000;
const SHEET_COLS = 16_384;
const DATASETS = [1_000, 10_000, 100_000];

export function App(): ReactElement {
  const hostRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<Grid | null>(null);
  const wbRef = useRef<Workbook | null>(null);
  const [filled, setFilled] = useState(100_000);
  const [lang, setLang] = useState<Lang>("en");
  const [tab, setTab] = useState<RibbonTab>("Home");
  const [frozen, setFrozen] = useState(false);
  const [stats, setStats] = useState({ cells: 0, ms: 0 });
  const [addr, setAddr] = useState("A1");
  const [formulaText, setFormulaText] = useState("");
  const [gridlines, setGridlines] = useState(true);
  const [headings, setHeadings] = useState(true);
  const [sheets, setSheets] = useState<{ id: number; name: string }[]>([]);
  const [activeSheet, setActiveSheet] = useState(0);
  const chartRef = useRef<HTMLCanvasElement>(null);
  const [chart, setChart] = useState<{ type: ChartType; values: number[] } | null>(null);

  const g = (fn: (grid: Grid) => void): void => {
    if (gridRef.current) fn(gridRef.current);
  };

  const toggleFreeze = (): void => {
    const grid = gridRef.current;
    if (!grid) return;
    if (frozen) {
      grid.setFrozen(0, 0);
      setFrozen(false);
    } else {
      const a = grid.getActive();
      grid.setFrozen(a.row, a.col);
      setFrozen(true);
    }
  };

  useEffect(() => {
    const wb = Workbook.create();
    const sheet = wb.addSheet("Demo", { rows: SHEET_ROWS, cols: SHEET_COLS, colWidth: 110 });
    wb.addSheet("Sheet2", { rows: 1_000, cols: 64 });
    const t0 = performance.now();
    sheet.batch(() => fillDemoSheet(sheet, filled));
    setStats({ cells: sheet.cellCount, ms: Math.round(performance.now() - t0) });
    wbRef.current = wb;
    setSheets(wb.listSheets().map((s) => ({ id: s.id, name: s.name })));
    setActiveSheet(wb.listSheets()[0]?.id ?? 0);
  }, [filled]);

  useEffect(() => {
    const host = hostRef.current;
    const wb = wbRef.current;
    if (!host || !wb || !wb.getSheet(activeSheet)) return;
    const grid = new Grid(host, wb, { sheetId: activeSheet });
    grid.onSelectionChange(() => {
      setAddr(grid.activeAddress());
      setFormulaText(grid.getActiveRaw());
    });
    grid.onEditingChange((text) => setFormulaText(text ?? grid.getActiveRaw()));
    setFormulaText(grid.getActiveRaw());
    setFrozen(false);
    gridRef.current = grid;
    return () => {
      grid.destroy();
      gridRef.current = null;
    };
  }, [filled, activeSheet]);

  useEffect(() => {
    gridRef.current?.setGridlines(gridlines);
  }, [gridlines, filled, activeSheet]);
  useEffect(() => {
    gridRef.current?.setHeadings(headings);
  }, [headings, filled, activeSheet]);

  useEffect(() => {
    const canvas = chartRef.current;
    if (!canvas || !chart) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawChart(
      ctx,
      {
        type: chart.type,
        values: chart.values,
        title: `${chart.type} · ${chart.values.length} pts`,
      },
      canvas.width,
      canvas.height,
    );
  }, [chart]);

  const makeChart = (type: ChartType): void => {
    const values = gridRef.current?.selectionValues() ?? [];
    if (values.length) setChart({ type, values });
  };

  const addSheet = (): void => {
    const wb = wbRef.current;
    if (!wb) return;
    const s = wb.addSheet(`Sheet${wb.sheetCount + 1}`, { rows: 1_000, cols: 64 });
    setSheets(wb.listSheets().map((x) => ({ id: x.id, name: x.name })));
    setActiveSheet(s.id);
  };

  const t = STRINGS[lang];

  return (
    <div className="app">
      <header className="app__titlebar">
        <strong className="app__brand">lattice</strong>
        <label className="app__ctrl">
          {t.rows}&nbsp;
          <select value={filled} onChange={(e) => setFilled(Number(e.target.value))}>
            {DATASETS.map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString()}
              </option>
            ))}
          </select>
        </label>
        <span className="app__spacer" />
        <div className="app__lang" role="group" aria-label={t.language}>
          {(["en", "uk"] as const).map((code) => (
            <button
              key={code}
              type="button"
              className={lang === code ? "langbtn langbtn--on" : "langbtn"}
              onClick={() => setLang(code)}
            >
              {code === "en" ? "EN" : "УК"}
            </button>
          ))}
        </div>
        <span className="app__muted">
          {stats.cells.toLocaleString()} {t.cells} · {stats.ms} {t.ms}
        </span>
      </header>

      <nav className="app__ribtabs" role="tablist">
        {RIBBON_TABS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={tab === name}
            className={tab === name ? "ribtab ribtab--on" : "ribtab"}
            onClick={() => setTab(name)}
          >
            {t.tabs[name]}
          </button>
        ))}
      </nav>

      <Ribbon
        tab={tab}
        deps={{
          t,
          run: g,
          makeChart,
          toggleFreeze,
          toggleGridlines: () => setGridlines((v) => !v),
          toggleHeadings: () => setHeadings((v) => !v),
          frozen,
          gridlines,
          headings,
        }}
      />

      <div className="app__fxbar">
        <input
          className="app__namebox"
          aria-label={t.nameBox}
          value={addr}
          onChange={(e) => setAddr(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") gridRef.current?.gotoAddress(addr);
          }}
        />
        <span className="app__fx">fx</span>
        <input
          className="app__formula"
          aria-label={t.formulaBar}
          placeholder={t.formulaPlaceholder}
          value={formulaText}
          onChange={(e) => setFormulaText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              gridRef.current?.commitActiveRaw(formulaText);
            } else if (e.key === "Escape") {
              setFormulaText(gridRef.current?.getActiveRaw() ?? "");
            }
          }}
        />
      </div>
      <div className="app__grid">
        <div className="app__host" ref={hostRef} />
        <FpsOverlay />
        {chart && (
          <div className="app__chart">
            <button
              type="button"
              className="app__chart-close"
              onClick={() => setChart(null)}
              aria-label="close chart"
            >
              ×
            </button>
            <canvas ref={chartRef} width={320} height={220} />
          </div>
        )}
      </div>
      <div className="app__tabs">
        {sheets.map((s) => (
          <button
            key={s.id}
            type="button"
            className={s.id === activeSheet ? "app__tab app__tab--active" : "app__tab"}
            onClick={() => setActiveSheet(s.id)}
          >
            {s.name}
          </button>
        ))}
        <button type="button" className="app__tab app__tab--add" onClick={addSheet}>
          +
        </button>
      </div>
    </div>
  );
}
