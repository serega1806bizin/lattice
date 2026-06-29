import type { ChartType, Grid } from "@lattice/grid";
import type { ReactElement, ReactNode } from "react";
import type { Strings } from "./i18n";

export const RIBBON_TABS = ["Home", "Insert", "Data", "View"] as const;
export type RibbonTab = (typeof RIBBON_TABS)[number];

interface ToolDef {
  icon: string;
  label: string;
  title: string;
  active: boolean;
  onClick: () => void;
}
interface GroupDef {
  name: string;
  tools: ToolDef[];
}

export interface RibbonDeps {
  t: Strings;
  run: (fn: (grid: Grid) => void) => void;
  makeChart: (type: ChartType) => void;
  toggleFreeze: () => void;
  toggleGridlines: () => void;
  toggleHeadings: () => void;
  frozen: boolean;
  gridlines: boolean;
  headings: boolean;
}

function Tool(props: ToolDef): ReactElement {
  return (
    <button
      type="button"
      className={props.active ? "tool tool--on" : "tool"}
      title={props.title}
      onClick={props.onClick}
    >
      <span className="tool__i" aria-hidden>
        {props.icon}
      </span>
      <span className="tool__l">{props.label}</span>
    </button>
  );
}

function Group(props: { name: string; children: ReactNode }): ReactElement {
  return (
    <div className="rg">
      <div className="rg__row">{props.children}</div>
      <div className="rg__name">{props.name}</div>
    </div>
  );
}

function buildRibbon(d: RibbonDeps): Record<RibbonTab, GroupDef[]> {
  const { t, run, makeChart, frozen, gridlines, headings } = d;
  const T = t.tool;
  const mk = (
    icon: string,
    s: { l: string; t: string },
    onClick: () => void,
    active = false,
  ): ToolDef => ({ icon, label: s.l, title: s.t, onClick, active });

  return {
    Home: [
      {
        name: t.groups.clipboard,
        tools: [
          mk("🖌", T.copyFmt, () => run((x) => x.copyFormat())),
          mk("🪣", T.applyFmt, () => run((x) => x.pasteFormat())),
          mk("📋", T.values, () => run((x) => x.pasteSpecial("values"))),
          mk("🧽", T.clrFmt, () => run((x) => x.clearFormats())),
        ],
      },
      {
        name: t.groups.font,
        tools: [
          mk("𝐁", T.bold, () => run((x) => x.applyStyle({ bold: !x.activeStyle().bold }))),
          mk("𝐼", T.italic, () => run((x) => x.applyStyle({ italic: !x.activeStyle().italic }))),
          mk("U̲", T.underline, () =>
            run((x) => x.applyStyle({ underline: !x.activeStyle().underline })),
          ),
          mk("🎨", T.fill, () => run((x) => x.applyStyle({ background: "#fff3a3" }))),
          mk("▦", T.borders, () => run((x) => x.setBorder("all"))),
          mk("▢", T.noBorder, () => run((x) => x.setBorder("none"))),
        ],
      },
      {
        name: t.groups.alignment,
        tools: [
          mk("↵", T.wrap, () => run((x) => x.applyStyle({ wrap: !x.activeStyle().wrap }))),
          mk("⬌", T.merge, () => run((x) => x.mergeSelection())),
          mk("⬍", T.unmerge, () => run((x) => x.unmergeSelection())),
        ],
      },
      {
        name: t.groups.number,
        tools: [
          mk("🔢", T.number, () => run((x) => x.setNumberFormat("#,##0.00"))),
          mk("％", T.percent, () => run((x) => x.setNumberFormat("0%"))),
          mk("📅", T.date, () => run((x) => x.setNumberFormat("dd.mm.yyyy"))),
        ],
      },
      {
        name: t.groups.styles,
        tools: [
          mk("🎯", T.rule, () =>
            run((x) => x.addConditionalRule({ op: ">", value: 50 }, { background: "#ffd0d0" })),
          ),
          mk("🌈", T.scale, () => run((x) => x.addColorScale())),
          mk("📶", T.bars, () => run((x) => x.addDataBar())),
          mk("🚦", T.icons, () => run((x) => x.addIconSet())),
          mk("✅", T.good, () => run((x) => x.applyNamedStyle("Good"))),
        ],
      },
      {
        name: t.groups.cells,
        tools: [
          mk("⤓", T.insRow, () => run((x) => x.insertRow())),
          mk("⤒", T.delRow, () => run((x) => x.deleteRow())),
          mk("⇥", T.insCol, () => run((x) => x.insertColumn())),
          mk("⇤", T.delCol, () => run((x) => x.deleteColumn())),
          mk("↔", T.autofit, () => run((x) => x.autofitColumn(x.getActive().col))),
        ],
      },
      {
        name: t.groups.editing,
        tools: [mk("∑", T.autoSum, () => run((x) => x.autoSum()))],
      },
    ],
    Insert: [
      {
        name: t.groups.charts,
        tools: [
          mk("📊", T.column, () => makeChart("column")),
          mk("📈", T.line, () => makeChart("line")),
          mk("🥧", T.pie, () => makeChart("pie")),
        ],
      },
    ],
    Data: [
      {
        name: t.groups.sort,
        tools: [
          mk("🔼", T.sortAsc, () => run((x) => x.sortSelection(true))),
          mk("🔽", T.sortDesc, () => run((x) => x.sortSelection(false))),
        ],
      },
      {
        name: t.groups.dataTools,
        tools: [
          mk("🧹", T.dedupe, () => run((x) => x.removeDuplicatesSelection())),
          mk("✂", T.split, () => run((x) => x.textToColumnsSelection(","))),
          mk("☑", T.validate, () =>
            run((x) => x.setValidation({ kind: "list", values: ["yes", "no"] })),
          ),
        ],
      },
    ],
    View: [
      {
        name: t.groups.show,
        tools: [
          mk("▦", T.gridlines, d.toggleGridlines, gridlines),
          mk("🔠", T.headings, d.toggleHeadings, headings),
        ],
      },
      {
        name: t.groups.window,
        tools: [mk("🧊", frozen ? T.unfreeze : T.freeze, d.toggleFreeze, frozen)],
      },
      {
        name: t.groups.comments,
        tools: [mk("💬", T.note, () => run((x) => x.setComment("note")))],
      },
    ],
  };
}

export function Ribbon(props: { tab: RibbonTab; deps: RibbonDeps }): ReactElement {
  const groups = buildRibbon(props.deps)[props.tab];
  return (
    <div className="app__ribbon">
      {groups.map((grp) => (
        <Group key={grp.name} name={grp.name}>
          {grp.tools.map((tl, i) => (
            <Tool key={i} {...tl} />
          ))}
        </Group>
      ))}
    </div>
  );
}
