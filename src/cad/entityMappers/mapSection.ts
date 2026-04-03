import type { DwgSectionEntity } from "@mlightcad/libredwg-web";
import { applyMatrix } from "../geometry/transform";
import type { SceneObject } from "../types";
import { createObjectId, getMatrix, resolveStyle } from "./common";
import type { MapperContext, MapperOptions } from "./context";

export function mapSectionEntity(
  entity: DwgSectionEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible || entity.vertices.length === 0) {
    return [];
  }

  const matrix = getMatrix(options);
  const objects: SceneObject[] = [];
  const mainPath = entity.vertices
    .map((vertex) => applyMatrix(vertex, matrix))
    .map((point) => [point.x, point.y] as [number, number]);

  objects.push({
    kind: "polyline",
    id: createObjectId(entity, options, "main"),
    layer: style.layer,
    color: style.color,
    points: mainPath,
  });

  if (entity.backLineVertices.length > 1) {
    objects.push({
      kind: "polyline",
      id: createObjectId(entity, options, "back"),
      layer: style.layer,
      color: style.color,
      points: entity.backLineVertices
        .map((vertex) => applyMatrix(vertex, matrix))
        .map((point) => [point.x, point.y] as [number, number]),
    });
  }

  const labelAnchor = applyMatrix(entity.vertices[0], matrix);
  objects.push({
    kind: "text",
    id: createObjectId(entity, options, "label"),
    layer: style.layer,
    color: style.color,
    x: labelAnchor.x,
    y: labelAnchor.y,
    text: entity.name,
    height: 2.5,
  });

  return objects;
}
