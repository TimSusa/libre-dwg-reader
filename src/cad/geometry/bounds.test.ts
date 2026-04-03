import { describe, expect, it } from "vitest";
import { computeBounds, worldToView } from "./bounds";
import type { SceneObject } from "../types";

describe("computeBounds", () => {
  it("includes primitive and text extents", () => {
    const objects: SceneObject[] = [
      {
        kind: "line",
        id: "line-1",
        x1: -5,
        y1: 2,
        x2: 10,
        y2: 12,
      },
      {
        kind: "circle",
        id: "circle-1",
        cx: 20,
        cy: -4,
        r: 3,
      },
      {
        kind: "text",
        id: "text-1",
        x: 0,
        y: 0,
        text: "DWG",
        height: 2,
      },
    ];

    const bounds = computeBounds(objects);

    expect(bounds).toBeDefined();
    expect(bounds?.minX).toBeCloseTo(-5);
    expect(bounds?.minY).toBeCloseTo(-7);
    expect(bounds?.maxX).toBeCloseTo(23);
    expect(bounds?.maxY).toBeCloseTo(12);
  });
});

describe("worldToView", () => {
  it("flips the Y axis and applies padding", () => {
    const point = worldToView(
      5,
      7,
      {
        minX: 0,
        minY: 0,
        maxX: 20,
        maxY: 10,
      },
      12,
    );

    expect(point).toEqual({ x: 17, y: 15 });
  });
});
