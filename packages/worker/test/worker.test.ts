import { encodeCellId, Workbook } from "@lattice/core";
import { describe, expect, it } from "vitest";
import { WorkbookHost } from "../src/host";
import type { Port } from "../src/protocol";
import { WorkbookProxy } from "../src/proxy";

function linkedPorts(): [Port, Port] {
  let aHandler: ((m: unknown) => void) | null = null;
  let bHandler: ((m: unknown) => void) | null = null;
  return [
    {
      postMessage: (m) => bHandler?.(m),
      onMessage: (cb) => {
        aHandler = cb;
      },
    },
    {
      postMessage: (m) => aHandler?.(m),
      onMessage: (cb) => {
        bHandler = cb;
      },
    },
  ];
}

describe("WorkbookHost ⇄ WorkbookProxy over a port", () => {
  it("propagates an edit + its cascade into the proxy mirror", () => {
    const wb = Workbook.create();
    const sheet = wb.addSheet("S");
    sheet.set(0, 0, "10");
    sheet.set(0, 1, "=A1+1");

    const [mainPort, workerPort] = linkedPorts();
    new WorkbookHost(wb, workerPort);
    const proxy = new WorkbookProxy(mainPort);
    let changes = 0;
    proxy.onChange(() => (changes += 1));

    proxy.setCell(0, 0, 0, "5");
    expect(changes).toBe(1);
    expect(proxy.getValue(0, 0, 0)).toBe(5);
    expect(proxy.getValue(0, 0, 1)).toBe(6);
  });

  it("fetch pulls a window of values into the mirror", async () => {
    const wb = Workbook.create();
    const sheet = wb.addSheet("S");
    sheet.set(0, 0, "hi");
    sheet.set(1, 0, "42");

    const [mainPort, workerPort] = linkedPorts();
    new WorkbookHost(wb, workerPort);
    const proxy = new WorkbookProxy(mainPort);

    expect(proxy.getValue(0, 0, 0)).toBeNull();
    await proxy.fetch(0, [encodeCellId(0, 0), encodeCellId(1, 0)]);
    expect(proxy.getValue(0, 0, 0)).toBe("hi");
    expect(proxy.getValue(0, 1, 0)).toBe(42);
  });
});
