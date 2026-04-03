import { describe, expect, it } from "vitest";
import {
  classifyEngineeringAnnotation,
  normalizeFeatureText,
  splitFeatureControlSegments,
} from "./annotations";

describe("annotations helpers", () => {
  it("normalizes CAD text and keeps engineering symbols readable", () => {
    expect(normalizeFeatureText("%%c82,5 \\P2X45%%d")).toBe("Ø82,5\n2X45°");
  });

  it("splits simple feature-control content into compartments", () => {
    expect(splitFeatureControlSegments("0,05 A B")).toEqual(["0,05", "A", "B"]);
    expect(splitFeatureControlSegments("0,05|A")).toEqual(["0,05", "A"]);
  });

  it("classifies common engineering note patterns", () => {
    expect(classifyEngineeringAnnotation("Ra6,3")).toBe("Surface note");
    expect(classifyEngineeringAnnotation("M80x2-6g")).toBe("Thread note");
    expect(classifyEngineeringAnnotation("Sharp edges removed 0.2 - 0.5")).toBe(
      "Manufacturing note",
    );
  });
});
