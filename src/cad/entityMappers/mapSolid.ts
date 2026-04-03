import type { DwgSolidEntity } from "@mlightcad/libredwg-web";
import { applyMatrix } from "../geometry/transform";
import { getMatrix, resolveStyle, createObjectId } from "./common";
import type { MapperContext, MapperOptions } from "./context";
import type { SceneObject } from "../types";

export function mapSolidEntity(
  entity: DwgSolidEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const matrix = getMatrix(options);
  const fourthCorner = entity.corner4 ?? entity.corner3;
  const corners = [entity.corner1, entity.corner2, fourthCorner, entity.corner3]
    .map((corner) => applyMatrix(corner, matrix))
    .map((corner) => [corner.x, corner.y] as [number, number]);

  return [
    {
      kind: "polyline",
      id: createObjectId(entity, options),
      layer: style.layer,
      color: style.color,
      closed: true,
      points: corners,
    },
  ];
}
