import type { DwgPointEntity } from "@mlightcad/libredwg-web";
import { applyMatrix } from "../geometry/transform";
import type { SceneObject } from "../types";
import { createObjectId, getMatrix, resolveStyle } from "./common";
import type { MapperContext, MapperOptions } from "./context";

export function mapPointEntity(
  entity: DwgPointEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const matrix = getMatrix(options);
  const position = applyMatrix(entity.position, matrix);

  return [
    {
      kind: "point",
      id: createObjectId(entity, options),
      layer: style.layer,
      color: style.color,
      x: position.x,
      y: position.y,
      size: 0.75,
    },
  ];
}
