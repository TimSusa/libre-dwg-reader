import type {
  DwgDatabase,
  DwgInsertEntity,
  DwgLineEntity,
  DwgTextEntity,
} from "@mlightcad/libredwg-web";
import {
  DwgTextGenerationFlag,
  DwgTextHorizontalAlign,
  DwgTextVerticalAlign,
} from "@mlightcad/libredwg-web";
import { describe, expect, it } from "vitest";
import { buildScene } from "./buildScene";

function createDatabase(): DwgDatabase {
  const blockLine: DwgLineEntity = {
    type: "LINE",
    handle: "line:block",
    ownerBlockRecordSoftId: "block:symbol",
    layer: "0",
    transparencyType: 0,
    thickness: 0,
    startPoint: { x: 0, y: 0, z: 0 },
    endPoint: { x: 2, y: 0, z: 0 },
    extrusionDirection: { x: 0, y: 0, z: 1 },
  };

  const blockText: DwgTextEntity = {
    type: "TEXT",
    handle: "text:block",
    ownerBlockRecordSoftId: "block:symbol",
    layer: "0",
    transparencyType: 0,
    text: "ID",
    thickness: 0,
    startPoint: { x: 0, y: 1 },
    endPoint: { x: 2, y: 1 },
    textHeight: 1.5,
    rotation: 0,
    xScale: 1,
    obliqueAngle: 0,
    styleName: "STANDARD",
    generationFlag: DwgTextGenerationFlag.NONE,
    halign: DwgTextHorizontalAlign.LEFT,
    valign: DwgTextVerticalAlign.BASELINE,
    extrusionDirection: { x: 0, y: 0, z: 1 },
  };

  const modelLine: DwgLineEntity = {
    type: "LINE",
    handle: "line:model",
    ownerBlockRecordSoftId: "block:model",
    layer: "SYMBOLS",
    transparencyType: 0,
    thickness: 0,
    startPoint: { x: 0, y: 0, z: 0 },
    endPoint: { x: 4, y: 0, z: 0 },
    extrusionDirection: { x: 0, y: 0, z: 1 },
  };

  const insertEntity: DwgInsertEntity = {
    type: "INSERT",
    handle: "insert:model",
    ownerBlockRecordSoftId: "block:model",
    layer: "SYMBOLS",
    transparencyType: 0,
    name: "SYMBOL_A",
    insertionPoint: { x: 10, y: 5, z: 0 },
    xScale: 2,
    yScale: 2,
    zScale: 1,
    rotation: 0,
    columnCount: 1,
    rowCount: 1,
    columnSpacing: 0,
    rowSpacing: 0,
    extrusionDirection: { x: 0, y: 0, z: 1 },
    attribs: [],
  };

  return {
    tables: {
      APPID: { entries: [] },
      BLOCK_RECORD: {
        entries: [
          {
            name: "*Model_Space",
            handle: "block:model",
            ownerHandle: "owner:model",
            flags: 0,
            basePoint: { x: 0, y: 0, z: 0 },
            layout: "layout:model",
            insertionUnits: 0,
            explodability: 1,
            scalability: 1,
            entities: [],
          },
          {
            name: "SYMBOL_A",
            handle: "block:symbol",
            ownerHandle: "owner:symbol",
            flags: 0,
            basePoint: { x: 0, y: 0, z: 0 },
            layout: "layout:symbol",
            insertionUnits: 0,
            explodability: 1,
            scalability: 1,
            entities: [blockLine, blockText],
          },
        ],
      },
      DIMSTYLE: { entries: [] },
      LAYER: {
        entries: [
          {
            name: "0",
            handle: "layer:0",
            ownerHandle: "owner:0",
            standardFlag: 0,
            colorIndex: 7,
            color: 0xffffff,
            transparency: 0,
            lineType: "Continuous",
            frozen: false,
            off: false,
            frozenInNew: false,
            locked: false,
            plotFlag: 1,
            lineweight: 0,
          },
          {
            name: "SYMBOLS",
            handle: "layer:symbols",
            ownerHandle: "owner:symbols",
            standardFlag: 0,
            colorIndex: 3,
            color: 0x57a918,
            transparency: 0,
            lineType: "Continuous",
            frozen: false,
            off: false,
            frozenInNew: false,
            locked: false,
            plotFlag: 1,
            lineweight: 0,
          },
        ],
      },
      LTYPE: { entries: [] },
      STYLE: { entries: [] },
      VPORT: { entries: [] },
    },
    objects: {
      DICTIONARY: [],
      IMAGEDEF: [],
      LAYOUT: [],
      SPATIAL_FILTER: [],
    },
    header: {} as never,
    entities: [
      modelLine,
      insertEntity,
      {
        type: "WIPEOUT",
        handle: "wipeout:model",
        ownerBlockRecordSoftId: "block:model",
        layer: "SYMBOLS",
        transparencyType: 0,
      } as never,
    ],
    classes: [],
  };
}

describe("buildScene", () => {
  it("maps supported entities and flattens simple inserts", () => {
    const { scene, diagnostics } = buildScene(createDatabase());

    expect(scene.objects).toHaveLength(3);
    expect(scene.blocks).toHaveLength(1);
    expect(scene.layers.find((layer) => layer.name === "SYMBOLS")?.entityCount).toBe(3);
    expect(scene.objects.map((object) => object.layer)).toEqual([
      "SYMBOLS",
      "SYMBOLS",
      "SYMBOLS",
    ]);

    const insertedLine = scene.objects.find((object) => object.id.includes("line:block"));
    expect(insertedLine).toMatchObject({
      kind: "line",
      x1: 10,
      y1: 5,
      x2: 14,
      y2: 5,
    });

    const insertedText = scene.objects.find((object) => object.id.includes("text:block"));
    expect(insertedText).toMatchObject({
      kind: "text",
      x: 10,
      y: 7,
      text: "ID",
    });

    expect(diagnostics.unsupportedCounts.WIPEOUT).toBe(1);
  });
});
