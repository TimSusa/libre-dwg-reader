import { describe, expect, it } from "vitest";
import { filterSceneObjects } from "./filterScene";
import type { Scene } from "./types";

describe("filterSceneObjects", () => {
  it("keeps only objects on visible layers", () => {
    const scene: Scene = {
      objects: [
        { kind: "line", id: "1", layer: "A", x1: 0, y1: 0, x2: 1, y2: 1 },
        { kind: "line", id: "2", layer: "B", x1: 1, y1: 1, x2: 2, y2: 2 },
        { kind: "text", id: "3", x: 0, y: 0, text: "free" },
      ],
      layers: [],
      blocks: [],
    };

    const filtered = filterSceneObjects(scene, ["B"]);

    expect(filtered.map((object) => object.id)).toEqual(["2", "3"]);
  });

  it("can hide and isolate block instances", () => {
    const scene: Scene = {
      objects: [
        {
          kind: "line",
          id: "frame",
          layer: "A",
          instanceBlockName: "FRAME",
          x1: 0,
          y1: 0,
          x2: 1,
          y2: 1,
        },
        {
          kind: "line",
          id: "pump",
          layer: "A",
          instanceBlockName: "PUMP",
          x1: 1,
          y1: 1,
          x2: 2,
          y2: 2,
        },
      ],
      layers: [],
      blocks: [],
    };

    expect(
      filterSceneObjects(scene, ["A"], {
        hiddenBlockNames: ["FRAME"],
      }).map((object) => object.id),
    ).toEqual(["pump"]);

    expect(
      filterSceneObjects(scene, ["A"], {
        isolatedBlockNames: ["FRAME"],
      }).map((object) => object.id),
    ).toEqual(["frame"]);
  });
});
