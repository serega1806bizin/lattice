import type { Command } from "../commands/command-bus";
import type { SelRect } from "../input/selection";

export function rectCommands(
  rect: SelRect,
  build: (row: number, col: number) => Command | Command[] | null,
): Command[] {
  const cmds: Command[] = [];
  for (let r = rect.r0; r <= rect.r1; r++) {
    for (let c = rect.c0; c <= rect.c1; c++) {
      const cmd = build(r, c);
      if (Array.isArray(cmd)) cmds.push(...cmd);
      else if (cmd) cmds.push(cmd);
    }
  }
  return cmds;
}
