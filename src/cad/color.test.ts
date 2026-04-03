import { describe, expect, it } from "vitest";
import { colorNumberToHex, resolveEntityColor } from "./color";

describe("color display normalization", () => {
  it("maps pure white CAD colors to a dark visible stroke on the light canvas", () => {
    expect(colorNumberToHex(0xffffff)).toBe("#1f2933");
  });

  it("normalizes explicit white color names", () => {
    const entity = {
      layer: "0",
      colorIndex: 256,
      colorName: "white",
    } as any;

    expect(resolveEntityColor(entity, new Map())).toBe("#1f2933");
  });

  it("resolves extended AutoCAD color indices beyond the first nine", () => {
    const entity = {
      layer: "0",
      colorIndex: 10,
    } as any;

    expect(resolveEntityColor(entity, new Map())).toBe("#ff0000");
  });
});
