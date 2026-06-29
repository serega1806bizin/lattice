import { Workbook } from "@lattice/core";
import { describe, expect, it } from "vitest";
import { CommandBus, compositeCommand, type Command } from "../src/commands/command-bus";
import {
  clearRangeCommand,
  fillCommand,
  pasteCommand,
  setCellCommand,
  structuralCommand,
} from "../src/commands/edit-commands";

const cmd = (log: string[], n: string): Command => ({
  label: n,
  do: () => log.push(`do${n}`),
  undo: () => log.push(`un${n}`),
});

describe("CommandBus", () => {
  it("executes, undoes, redoes and clears redo on a new edit", () => {
    const log: string[] = [];
    const bus = new CommandBus();
    bus.execute(cmd(log, "A"));
    bus.execute(cmd(log, "B"));
    expect(bus.undo()).toBe(true);
    expect(bus.canRedo).toBe(true);
    bus.redo();
    expect(log).toEqual(["doA", "doB", "unB", "doB"]);
    bus.undo();
    bus.execute(cmd(log, "C"));
    expect(bus.canRedo).toBe(false);
  });

  it("composite undoes its parts in reverse", () => {
    const log: string[] = [];
    const comp = compositeCommand("x", [cmd(log, "1"), cmd(log, "2")]);
    comp.do();
    comp.undo();
    expect(log).toEqual(["do1", "do2", "un2", "un1"]);
  });
});

describe("edit commands", () => {
  it("setCellCommand do/undo/redo restores the previous raw", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "old");
    const bus = new CommandBus();
    bus.execute(setCellCommand(s, 0, 0, "new"));
    expect(s.getValue(0, 0)).toBe("new");
    bus.undo();
    expect(s.getValue(0, 0)).toBe("old");
    bus.redo();
    expect(s.getValue(0, 0)).toBe("new");
  });

  it("undo reverts cascaded dependents", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "1");
    s.set(0, 1, "=A1+10");
    const bus = new CommandBus();
    bus.execute(setCellCommand(s, 0, 0, "5"));
    expect(s.getValue(0, 1)).toBe(15);
    bus.undo();
    expect(s.getValue(0, 1)).toBe(11);
  });

  it("clearRangeCommand clears non-empty cells and restores them on undo", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "a");
    s.set(1, 1, "b");
    const bus = new CommandBus();
    bus.execute(clearRangeCommand(s, { r0: 0, c0: 0, r1: 1, c1: 1 }));
    expect(s.cellCount).toBe(0);
    bus.undo();
    expect(s.getValue(0, 0)).toBe("a");
    expect(s.getValue(1, 1)).toBe("b");
  });

  it("pasteCommand shifts relative references by the paste offset", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "10");
    s.set(1, 0, "=A1*2");

    const rows = [["10"], ["=A1*2"]];
    const bus = new CommandBus();
    bus.execute(pasteCommand(s, rows, { r0: 0, c0: 0, r1: 1, c1: 0 }, 4, 1, 1000, 50));
    expect(s.getValue(4, 1)).toBe(10);
    expect(s.get(5, 1)?.raw).toBe("=B5*2");
    expect(s.getValue(5, 1)).toBe(20);
    bus.undo();
    expect(s.get(4, 1)).toBeUndefined();
  });

  it("fillCommand fills down with shifted references", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "5");
    s.set(0, 1, "=A1*10");
    const bus = new CommandBus();

    bus.execute(fillCommand(s, { r0: 0, c0: 1, r1: 2, c1: 1 }, "down"));
    expect(s.get(1, 1)?.raw).toBe("=A2*10");
    expect(s.get(2, 1)?.raw).toBe("=A3*10");
  });

  it("structuralCommand applies an insert and snapshot-undoes it", () => {
    const s = Workbook.create().addSheet("S");
    s.set(0, 0, "1");
    s.set(1, 0, "2");
    s.set(0, 1, "=A1+A2");
    const bus = new CommandBus();
    bus.execute(structuralCommand(s, "insert row", () => s.insertRows(1, 1)));
    expect(s.get(0, 1)?.raw).toBe("=A1+A3");
    expect(s.getValue(2, 0)).toBe(2);
    bus.undo();
    expect(s.get(0, 1)?.raw).toBe("=A1+A2");
    expect(s.getValue(1, 0)).toBe(2);
  });
});
