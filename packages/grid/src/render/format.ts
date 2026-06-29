import { formatValue } from "@lattice/core";
import type { Scalar } from "@lattice/core";

export function formatScalar(v: Scalar): string {
  return formatValue(v);
}
