import type { DwgLineEntity } from "@mlightcad/libredwg-web";
import { applyMatrix } from "../geometry/transform";
import type { SceneObject } from "../types";
import { createObjectId, getMatrix, resolveStyle } from "./common";
import type { MapperContext, MapperOptions } from "./context";

export function mapLineEntity(
  entity: DwgLineEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const matrix = getMatrix(options);
  const start = applyMatrix(entity.startPoint, matrix);
  const end = applyMatrix(entity.endPoint, matrix);

  return [
    {
      kind: "line",
      id: createObjectId(entity, options),
      layer: style.layer,
      color: style.color,
      x1: start.x,
      y1: start.y,
      x2: end.x,
      y2: end.y,
    },
  ];
}
