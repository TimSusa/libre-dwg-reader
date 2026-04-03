import type {
  DwgDatabase,
  DwgSectionEntity,
  DwgTableEntity,
  DwgToleranceEntity,
} from "@mlightcad/libredwg-web";
import { DwgAttachmentPoint } from "@mlightcad/libredwg-web";
import { describe, expect, it } from "vitest";
import { buildScene } from "./buildScene";

function createDatabase(): DwgDatabase {
  const tableEntity: DwgTableEntity = {
    type: "ACAD_TABLE",
    handle: "table:1",
    ownerBlockRecordSoftId: "block:model",
    layer: "NOTES",
    transparencyType: 0,
    name: "Parts BOM",
    startPoint: { x: 0, y: 20, z: 0 },
    directionVector: { x: 1, y: 0, z: 0 },
    tableValue: 0,
    rowCount: 2,
    columnCount: 2,
    rowHeightArr: [4, 4],
    columnWidthArr: [10, 12],
    cells: [
      {
        text: "Item",
        attachmentPoint: DwgAttachmentPoint.TopLeft,
        cellType: 1,
        topBorderVisibility: true,
        bottomBorderVisibility: true,
        leftBorderVisibility: true,
        rightBorderVisibility: true,
        textHeight: 2.5,
      },
      {
        text: "Qty",
        attachmentPoint: DwgAttachmentPoint.TopLeft,
        cellType: 1,
        topBorderVisibility: true,
        bottomBorderVisibility: true,
        leftBorderVisibility: true,
        rightBorderVisibility: true,
        textHeight: 2.5,
      },
      {
        text: "A",
        attachmentPoint: DwgAttachmentPoint.TopLeft,
        cellType: 1,
        topBorderVisibility: true,
        bottomBorderVisibility: true,
        leftBorderVisibility: true,
        rightBorderVisibility: true,
        textHeight: 2.5,
      },
      {
        text: "2",
        attachmentPoint: DwgAttachmentPoint.TopLeft,
        cellType: 1,
        topBorderVisibility: true,
        bottomBorderVisibility: true,
        leftBorderVisibility: true,
        rightBorderVisibility: true,
        textHeight: 2.5,
      },
    ],
    bmpPreview: "",
  };

  const toleranceEntity: DwgToleranceEntity = {
    type: "TOLERANCE",
    handle: "tol:1",
    ownerBlockRecordSoftId: "block:model",
    layer: "NOTES",
    transparencyType: 0,
    styleName: "STANDARD",
    insertionPoint: { x: 2, y: 10, z: 0 },
    text: "0.05 A",
    extrusionDirection: { x: 0, y: 0, z: 1 },
    xAxisDirection: { x: 1, y: 0, z: 0 },
  };

  const sectionEntity: DwgSectionEntity = {
    type: "SECTION",
    handle: "sec:1",
    ownerBlockRecordSoftId: "block:model",
    layer: "SECTIONS",
    transparencyType: 0,
    state: 0,
    flags: 0,
    name: "A-A",
    verticalDirection: { x: 0, y: 0, z: 1 },
    topHeight: 10,
    bottomHeight: -10,
    indicatorTransparency: 0,
    indicatorColor: 7,
    numberOfVertices: 2,
    vertices: [
      { x: 0, y: 0, z: 0 },
      { x: 12, y: 0, z: 0 },
    ],
    numberOfBackLineVertices: 2,
    backLineVertices: [
      { x: 0, y: -2, z: 0 },
      { x: 12, y: -2, z: 0 },
    ],
    geometrySettingHardId: 0n,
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
        ],
      },
      DIMSTYLE: { entries: [] },
      LAYER: {
        entries: [
          {
            name: "NOTES",
            handle: "layer:notes",
            ownerHandle: "owner:notes",
            standardFlag: 0,
            colorIndex: 7,
            color: 0x1f2933,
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
            name: "SECTIONS",
            handle: "layer:sections",
            ownerHandle: "owner:sections",
            standardFlag: 0,
            colorIndex: 1,
            color: 0xd64545,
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
    entities: [tableEntity, toleranceEntity, sectionEntity],
    classes: [],
  };
}

describe("buildScene additional entities", () => {
  it("normalizes tables, tolerances, and sections into existing scene primitives", () => {
    const { scene, diagnostics } = buildScene(createDatabase());

    expect(scene.objects.some((object) => object.kind === "line")).toBe(true);
    expect(scene.objects.some((object) => object.kind === "text")).toBe(true);
    expect(scene.objects.some((object) => object.kind === "polyline")).toBe(true);
    expect(
      scene.objects.some(
        (object) =>
          object.kind === "polyline" &&
          object.id.includes("tol:1") &&
          object.id.includes("frame"),
      ),
    ).toBe(true);
    expect(
      scene.objects.some(
        (object) =>
          object.kind === "line" &&
          object.id.includes("tol:1") &&
          object.id.includes("divider"),
      ),
    ).toBe(true);
    expect(
      scene.objects.some(
        (object) =>
          object.kind === "text" &&
          object.id.includes("tol:1") &&
          object.text === "A",
      ),
    ).toBe(true);
    expect(diagnostics.unsupportedCounts.ACAD_TABLE).toBeUndefined();
    expect(diagnostics.unsupportedCounts.TOLERANCE).toBeUndefined();
    expect(diagnostics.unsupportedCounts.SECTION).toBeUndefined();
  });
});
