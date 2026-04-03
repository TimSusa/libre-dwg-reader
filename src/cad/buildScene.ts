import type {
  DwgAttdefEntity,
  DwgAttribEntity,
  DwgArcEntity,
  DwgCircleEntity,
  DwgDatabase,
  DwgDimensionEntity,
  DwgEntity,
  DwgEllipseEntity,
  DwgHatchEntity,
  DwgInsertEntity,
  DwgLeaderEntity,
  DwgLWPolylineEntity,
  DwgLineEntity,
  DwgMTextEntity,
  DwgPointEntity,
  DwgPolyline2dEntity,
  DwgPolyline3dEntity,
  DwgSectionEntity,
  DwgSolidEntity,
  DwgSplineEntity,
  DwgTableEntity,
  DwgTextEntity,
  DwgToleranceEntity,
} from "@mlightcad/libredwg-web";
import { computeBounds } from "./geometry/bounds";
import { createDiagnostics, incrementCount } from "./inventory";
import { mapAttribEntity, mapAttdefEntity } from "./entityMappers/mapAttributes";
import { mapArcEntity } from "./entityMappers/mapArc";
import { mapCircleEntity } from "./entityMappers/mapCircle";
import { recordUnsupportedEntity } from "./entityMappers/common";
import type { MapperContext, MapperOptions } from "./entityMappers/context";
import { mapDimensionEntity } from "./entityMappers/mapDimension";
import { mapEllipseEntity } from "./entityMappers/mapEllipse";
import { mapHatchEntity } from "./entityMappers/mapHatch";
import { mapInsertEntity } from "./entityMappers/mapInsert";
import { mapLeaderEntity } from "./entityMappers/mapLeader";
import { mapLineEntity } from "./entityMappers/mapLine";
import { mapPointEntity } from "./entityMappers/mapPoint";
import { mapLWPolylineEntity, mapLegacyPolylineEntity } from "./entityMappers/mapPolyline";
import { mapSectionEntity } from "./entityMappers/mapSection";
import { mapSolidEntity } from "./entityMappers/mapSolid";
import { mapSplineEntity } from "./entityMappers/mapSpline";
import { mapTableEntity } from "./entityMappers/mapTable";
import { mapMTextEntity, mapTextEntity } from "./entityMappers/mapText";
import { mapToleranceEntity } from "./entityMappers/mapTolerance";
import { colorNumberToHex } from "./color";
import type { Scene, SceneObject } from "./types";

function isModelSpaceBlock(name: string) {
  return name.toUpperCase() === "*MODEL_SPACE";
}

export function buildSceneFromEntities(
  db: DwgDatabase,
  sourceEntities: DwgEntity[],
): { scene: Scene; diagnostics: ReturnType<typeof createDiagnostics> } {
  const diagnostics = createDiagnostics();
  const layerEntries = new Map(db.tables.LAYER.entries.map((entry) => [entry.name, entry]));
  const blockEntries = new Map(db.tables.BLOCK_RECORD.entries.map((entry) => [entry.name, entry]));

  const context: MapperContext = {
    layerEntries,
    blockEntries,
    diagnostics,
    dispatchEntity,
  };

  for (const entity of sourceEntities) {
    incrementCount(diagnostics.layerCounts, entity.layer);
  }

  function dispatchEntity(entity: DwgEntity, options?: MapperOptions): SceneObject[] {
    incrementCount(diagnostics.entityCounts, entity.type);

    let objects: SceneObject[];

    if (entity.type === "LINE") {
      objects = mapLineEntity(entity as DwgLineEntity, context, options);
    } else if (entity.type === "POINT") {
      objects = mapPointEntity(entity as DwgPointEntity, context, options);
    } else if (entity.type === "LWPOLYLINE") {
      objects = mapLWPolylineEntity(entity as DwgLWPolylineEntity, context, options);
    } else if (entity.type === "POLYLINE2D" || entity.type === "POLYLINE3D") {
      objects = mapLegacyPolylineEntity(
        entity as DwgPolyline2dEntity | DwgPolyline3dEntity,
        context,
        options,
      );
    } else if (entity.type === "CIRCLE") {
      objects = mapCircleEntity(entity as DwgCircleEntity, context, options);
    } else if (entity.type === "ARC") {
      objects = mapArcEntity(entity as DwgArcEntity, context, options);
    } else if (entity.type === "ELLIPSE") {
      objects = mapEllipseEntity(entity as DwgEllipseEntity, context, options);
    } else if (entity.type === "TEXT") {
      objects = mapTextEntity(entity as DwgTextEntity, context, options);
    } else if (entity.type === "MTEXT") {
      objects = mapMTextEntity(entity as DwgMTextEntity, context, options);
    } else if (entity.type === "INSERT") {
      objects = mapInsertEntity(entity as DwgInsertEntity, context, options);
    } else if (entity.type === "DIMENSION") {
      objects = mapDimensionEntity(entity as DwgDimensionEntity, context, options);
    } else if (entity.type === "SPLINE") {
      objects = mapSplineEntity(entity as DwgSplineEntity, context, options);
    } else if (entity.type === "SOLID") {
      objects = mapSolidEntity(entity as DwgSolidEntity, context, options);
    } else if (entity.type === "HATCH") {
      objects = mapHatchEntity(entity as DwgHatchEntity, context, options);
    } else if (entity.type === "ATTDEF") {
      objects = mapAttdefEntity(entity as DwgAttdefEntity, context, options);
    } else if (entity.type === "ATTRIB") {
      objects = mapAttribEntity(entity as DwgAttribEntity, context, options);
    } else if (entity.type === "LEADER") {
      objects = mapLeaderEntity(entity as DwgLeaderEntity, context, options);
    } else if (entity.type === "ACAD_TABLE") {
      objects = mapTableEntity(entity as DwgTableEntity, context, options);
    } else if (entity.type === "TOLERANCE") {
      objects = mapToleranceEntity(entity as DwgToleranceEntity, context, options);
    } else if (entity.type === "SECTION") {
      objects = mapSectionEntity(entity as DwgSectionEntity, context, options);
    } else {
      recordUnsupportedEntity(entity, context);
      return [];
    }

    return objects.map((object) => ({
      ...object,
      instanceBlockName: object.instanceBlockName ?? options?.instanceBlockName,
      sourceHandle: object.sourceHandle ?? options?.sourceHandleOverride ?? entity.handle,
      sourceEntityType:
        object.sourceEntityType ?? options?.sourceEntityTypeOverride ?? entity.type,
    }));
  }

  const objects = sourceEntities.flatMap((entity) => dispatchEntity(entity));
  const bounds = computeBounds(objects);

  const scene: Scene = {
    objects,
    bounds,
    layers: db.tables.LAYER.entries
      .map((entry) => ({
        name: entry.name,
        visible: !entry.off && !entry.frozen,
        entityCount:
          diagnostics.layerCounts[entry.name] ??
          sourceEntities.filter((entity) => entity.layer === entry.name).length,
        color: colorNumberToHex(entry.color),
        frozen: entry.frozen,
        off: entry.off,
      }))
      .sort((left, right) => left.name.localeCompare(right.name)),
    blocks: db.tables.BLOCK_RECORD.entries
      .filter((entry) => !isModelSpaceBlock(entry.name))
      .map((entry) => ({
        name: entry.name,
        basePoint: {
          x: entry.basePoint.x,
          y: entry.basePoint.y,
        },
        sourceEntityCount: entry.entities.length,
      }))
      .sort((left, right) => left.name.localeCompare(right.name)),
  };

  if (!bounds) {
    diagnostics.renderWarnings.push(
      "No visible scene objects were produced from the current DWG selection.",
    );
  }

  return { scene, diagnostics };
}

export function buildScene(db: DwgDatabase): { scene: Scene; diagnostics: ReturnType<typeof createDiagnostics> } {
  return buildSceneFromEntities(db, db.entities);
}
