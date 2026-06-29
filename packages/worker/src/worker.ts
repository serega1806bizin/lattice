import { Workbook } from "@lattice/core";
import { WorkbookHost } from "./host";
import type { Port } from "./protocol";

declare const self: {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: unknown }) => void) | null;
};

const workbook = Workbook.create();
workbook.addSheet("Sheet1");

const port: Port = {
  postMessage: (m) => self.postMessage(m),
  onMessage: (cb) => {
    self.onmessage = (e) => cb(e.data);
  },
};

new WorkbookHost(workbook, port);
