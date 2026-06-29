import { describe, expect, it } from "vitest";
import { SAFE_SPACER_PX, scrollScale, spacerExtent } from "../src/render/scroll-controller";

describe("hybrid scroll math", () => {
  it("leaves content below the ceiling unscaled (native scroll)", () => {
    expect(spacerExtent(500_000)).toBe(500_000);
    expect(scrollScale(500_000)).toBe(1);
  });

  it("clamps content above the ceiling and derives scale > 1", () => {
    const content = 24_000_000;
    expect(spacerExtent(content)).toBe(SAFE_SPACER_PX);
    expect(scrollScale(content)).toBeCloseTo(2.4, 5);
  });

  it("degrades gracefully for empty content", () => {
    expect(spacerExtent(0)).toBe(1);
    expect(scrollScale(0)).toBe(0);
  });
});
