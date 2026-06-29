import { ARRAY_FUNCTIONS } from "./array";
import { CONDAGG_FUNCTIONS } from "./condagg";
import { DATE_FUNCTIONS } from "./date";
import { FINANCIAL_FUNCTIONS } from "./financial";
import { FUNCTION_HELP, type FunctionHelp } from "./help";
import { FINANCIAL_EXT_FUNCTIONS } from "./financial-ext";
import { INFO_FUNCTIONS } from "./info";
import { LOGICAL_FUNCTIONS } from "./logical";
import { LOOKUP_FUNCTIONS } from "./lookup";
import { MATH_FUNCTIONS } from "./math";
import { REFERENCE_FUNCTIONS } from "./reference";
import { REGRESSION_FUNCTIONS } from "./regression";
import { STAT_AGG_FUNCTIONS } from "./stat-agg";
import { STAT_DIST_FUNCTIONS } from "./stat-dist";
import { STATS_FUNCTIONS } from "./stats";
import { TEXT_FUNCTIONS } from "./text";
import type { FunctionDef } from "./types";

const REGISTRY = new Map<string, FunctionDef>();

function register(defs: FunctionDef[]): void {
  for (const def of defs) REGISTRY.set(def.name, def);
}

register(MATH_FUNCTIONS);
register(STATS_FUNCTIONS);
register(LOGICAL_FUNCTIONS);
register(TEXT_FUNCTIONS);
register(INFO_FUNCTIONS);
register(LOOKUP_FUNCTIONS);
register(CONDAGG_FUNCTIONS);
register(DATE_FUNCTIONS);
register(FINANCIAL_FUNCTIONS);
register(REFERENCE_FUNCTIONS);
register(ARRAY_FUNCTIONS);
register(STAT_DIST_FUNCTIONS);
register(STAT_AGG_FUNCTIONS);
register(REGRESSION_FUNCTIONS);
register(FINANCIAL_EXT_FUNCTIONS);

export function getFunction(name: string): FunctionDef | undefined {
  return REGISTRY.get(name.toUpperCase());
}

export function functionNames(): string[] {
  return [...REGISTRY.keys()];
}

export function functionHelp(name: string): FunctionHelp {
  const upper = name.toUpperCase();
  const help = FUNCTION_HELP[upper];
  if (help) return help;
  const def = REGISTRY.get(upper);
  const args = def && def.minArgs === 0 && def.maxArgs === 0 ? "" : "…";
  return { signature: `${upper}(${args})`, description: "" };
}

export function matchFunctions(prefix: string): string[] {
  const p = prefix.toUpperCase();
  if (p === "") return [];
  return [...REGISTRY.keys()].filter((n) => n.startsWith(p)).sort();
}
