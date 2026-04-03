import type { DwgLeaderEntity } from "@mlightcad/libredwg-web";
import { applyMatrix } from "../geometry/transform";
import { getMatrix, resolveStyle, createObjectId } from "./common";
import type { MapperContext, MapperOptions } from "./context";
import type { SceneObject } from "../types";

export function mapLeaderEntity(
  entity: DwgLeaderEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible || entity.vertices.length < 2) {
    return [];
  }

  const matrix = getMatrix(options);
  const path = entity.vertices
    .map((vertex) => applyMatrix(vertex, matrix))
    .map((point) => [point.x, point.y] as [number, number]);

  return [
    {
      kind: "polyline",
      id: createObjectId(entity, options),
      layer: style.layer,
      color: style.color,
      points: path,
    },
  ];
}
