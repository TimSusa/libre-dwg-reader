import { describe, expect, it } from "vitest";
import { arcToSvgPath } from "./arcToPath";

describe("arcToSvgPath", () => {
  it("creates an SVG arc command in flipped view coordinates", () => {
    const path = arcToSvgPath(
      {
        cx: 0,
        cy: 0,
        r: 5,
        startAngle: 0,
        endAngle: Math.PI / 2,
      },
      {
        minX: -5,
        minY: -5,
        maxX: 5,
        maxY: 5,
      },
      10,
    );

    expect(path).toBe("M 20 15 A 5 5 0 0 1 15 10");
  });
});
