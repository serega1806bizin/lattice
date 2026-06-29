import type { Border, CellStyle, NamedStyleName, Sheet } from "@lattice/core";
import { namedStyle } from "@lattice/core";
import type { Command } from "../commands/command-bus";
import { setNumberFormatCommand, setStyleCommand } from "../commands/edit-commands";
import type { SelRect } from "../input/selection";
import { rectCommands } from "./rect";

export type BorderKind = "all" | "outline" | "top" | "right" | "bottom" | "left" | "none";

export function styleCommands(sheet: Sheet, rect: SelRect, patch: Partial<CellStyle>): Command[] {
  return rectCommands(rect, (r, c) =>
    setStyleCommand(sheet, r, c, { ...sheet.styleAt(r, c), ...patch }),
  );
}

export function numberFormatCommands(sheet: Sheet, rect: SelRect, format: string): Command[] {
  return rectCommands(rect, (r, c) => setNumberFormatCommand(sheet, r, c, format));
}

export function namedStyleCommands(sheet: Sheet, rect: SelRect, name: NamedStyleName): Command[] {
  const preset = namedStyle(name);
  return rectCommands(rect, (r, c) => setStyleCommand(sheet, r, c, { ...preset }));
}

export function clearFormatCommands(sheet: Sheet, rect: SelRect): Command[] {
  return rectCommands(rect, (r, c) => [
    setStyleCommand(sheet, r, c, {}),
    setNumberFormatCommand(sheet, r, c, ""),
  ]);
}

export function brushCommands(
  sheet: Sheet,
  rect: SelRect,
  brush: { style: CellStyle; fmt: string },
): Command[] {
  return rectCommands(rect, (r, c) => [
    setStyleCommand(sheet, r, c, { ...brush.style }),
    setNumberFormatCommand(sheet, r, c, brush.fmt),
  ]);
}

const BORDER_SIDE = {
  top: "borderTop",
  right: "borderRight",
  bottom: "borderBottom",
  left: "borderLeft",
} as const;

export function borderCommands(
  sheet: Sheet,
  rect: SelRect,
  kind: BorderKind,
  border: Border = { style: "thin" },
): Command[] {
  return rectCommands(rect, (r, c) => {
    const patch: CellStyle = { ...sheet.styleAt(r, c) };
    paintBorder(patch, rect, kind, border, r, c);
    return setStyleCommand(sheet, r, c, patch);
  });
}

function paintBorder(
  patch: CellStyle,
  rect: SelRect,
  kind: BorderKind,
  b: Border,
  r: number,
  c: number,
): void {
  if (kind === "none") {
    delete patch.borderTop;
    delete patch.borderRight;
    delete patch.borderBottom;
    delete patch.borderLeft;
    return;
  }
  if (kind === "all") {
    patch.borderTop = b;
    patch.borderRight = b;
    patch.borderBottom = b;
    patch.borderLeft = b;
    return;
  }
  if (kind === "outline") {
    if (r === rect.r0) patch.borderTop = b;
    if (r === rect.r1) patch.borderBottom = b;
    if (c === rect.c0) patch.borderLeft = b;
    if (c === rect.c1) patch.borderRight = b;
    return;
  }
  patch[BORDER_SIDE[kind]] = b;
}
