import { afterEach, describe, expect, it } from "vitest";
import { Autocomplete, CellEditor } from "../src/index";

const RECT = { left: 0, top: 0, width: 80, height: 20 };

function host(): HTMLElement {
  const el = document.createElement("div");
  document.body.appendChild(el);
  return el;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("CellEditor formula pointing", () => {
  it("recognises formula mode and a point-insertable caret", () => {
    const ed = new CellEditor(host(), "12px sans-serif");
    ed.show(RECT, "=");
    expect(ed.isFormula()).toBe(true);
    expect(ed.canPointInsert()).toBe(true);
    ed.hide();
    ed.show(RECT, "hello");
    expect(ed.isFormula()).toBe(false);
    expect(ed.canPointInsert()).toBe(false);
  });

  it("inserts a reference at the caret, then replaces it while extending", () => {
    const ed = new CellEditor(host(), "12px sans-serif");
    ed.show(RECT, "=");
    ed.insertReference("B2");
    expect(ed.value).toBe("=B2");

    ed.insertReference("B2:C3");
    expect(ed.value).toBe("=B2:C3");
  });

  it("appends a second reference after an operator", () => {
    const ed = new CellEditor(host(), "12px sans-serif");
    ed.show(RECT, "=");
    ed.insertReference("A1");
    ed.setValueAndCaret("=A1+", 4);
    expect(ed.canPointInsert()).toBe(true);
    ed.insertReference("B1");
    expect(ed.value).toBe("=A1+B1");
  });

  it("cycles $ anchors with F4 on the ref at the caret", () => {
    const ed = new CellEditor(host(), "12px sans-serif");
    ed.show(RECT, "=A1");
    const input = document.querySelector("input")!;
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "F4" }));
    expect(ed.value).toBe("=$A$1");
  });
});

describe("Autocomplete", () => {
  it("opens a function list, navigates and picks", () => {
    let picked = "";
    const ac = new Autocomplete(host(), "12px sans-serif");
    ac.onPick = (n) => (picked = n);
    expect(ac.listOpen).toBe(false);
    ac.showFunctions({ left: 0, top: 0, height: 20 }, ["SUM", "SUMIF", "SUMPRODUCT"]);
    expect(ac.listOpen).toBe(true);
    expect(ac.current()).toBe("SUM");
    ac.move(1);
    expect(ac.current()).toBe("SUMIF");
    ac.onPick(ac.current()!);
    expect(picked).toBe("SUMIF");
    ac.hide();
    expect(ac.listOpen).toBe(false);
  });
});
