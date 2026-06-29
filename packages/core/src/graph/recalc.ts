import type { CellId, Scalar } from "../contracts";
import type { DependencyGraph } from "./dep-graph";

export interface RecalcHooks {
  isFormula(id: CellId): boolean;
  evaluate(id: CellId): Scalar;
  getValue(id: CellId): Scalar;
  setValue(id: CellId, value: Scalar): void;
  equals(a: Scalar, b: Scalar): boolean;
  cycleValue(): Scalar;
}

export interface RecalcResult {
  changed: CellId[];

  cyclic: CellId[];

  evaluated: number;
}

export function recalc(
  graph: DependencyGraph,
  seeds: Iterable<CellId>,
  hooks: RecalcHooks,
): RecalcResult {
  const affected = new Set<CellId>();
  const seedSet = new Set<CellId>();
  const indeg = new Map<CellId, number>();
  const succ = new Map<CellId, CellId[]>();

  const queue: CellId[] = [];
  for (const s of seeds) {
    seedSet.add(s);
    if (!affected.has(s)) {
      affected.add(s);
      queue.push(s);
    }
  }

  for (let head = 0; head < queue.length; head++) {
    const n = queue[head]!;
    const targets = new Set<CellId>();
    graph.collectDependents(n, (d) => targets.add(d));
    if (targets.size === 0) continue;
    succ.set(n, [...targets]);
    for (const t of targets) {
      indeg.set(t, (indeg.get(t) ?? 0) + 1);
      if (!affected.has(t)) {
        affected.add(t);
        queue.push(t);
      }
    }
  }

  const ready: CellId[] = [];
  for (const n of affected) if ((indeg.get(n) ?? 0) === 0) ready.push(n);

  const inputChanged = new Set<CellId>();
  const changed: CellId[] = [];
  let evaluated = 0;
  let processed = 0;
  for (let head = 0; head < ready.length; head++) {
    const n = ready[head]!;
    processed += 1;
    const isFormula = hooks.isFormula(n);
    let valueChanged = false;
    if (isFormula && (seedSet.has(n) || inputChanged.has(n))) {
      evaluated += 1;
      const prev = hooks.getValue(n);
      const next = hooks.evaluate(n);
      if (!hooks.equals(prev, next)) {
        hooks.setValue(n, next);
        changed.push(n);
        valueChanged = true;
      }
    }

    const activated = valueChanged || (seedSet.has(n) && !isFormula);
    const out = succ.get(n);
    if (out) {
      for (const t of out) {
        if (activated) inputChanged.add(t);
        const d = (indeg.get(t) ?? 0) - 1;
        indeg.set(t, d);
        if (d === 0) ready.push(t);
      }
    }
  }

  const cyclic: CellId[] = [];
  if (processed < affected.size) {
    const cycleVal = hooks.cycleValue();
    for (const n of affected) {
      if ((indeg.get(n) ?? 0) > 0 && hooks.isFormula(n)) {
        cyclic.push(n);

        if (!hooks.equals(hooks.getValue(n), cycleVal)) {
          hooks.setValue(n, cycleVal);
          changed.push(n);
        }
      }
    }
  }

  changed.sort((a, b) => a - b);
  cyclic.sort((a, b) => a - b);
  return { changed, cyclic, evaluated };
}
