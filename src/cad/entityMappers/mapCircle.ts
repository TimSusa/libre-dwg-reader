import type { DwgCircleEntity } from "@mlightcad/libredwg-web";
import { applyMatrix, isSimilarityTransform, vectorLength } from "../geometry/transform";
import { sampleCircle } from "../geometry/polyline";
import type { SceneObject } from "../types";
import { createObjectId, getMatrix, resolveStyle } from "./common";
import type { MapperContext, MapperOptions } from "./context";

export function mapCircleEntity(
  entity: DwgCircleEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const matrix = getMatrix(options);
  const center = applyMatrix(entity.center, matrix);

  if (isSimilarityTransform(matrix)) {
    const edge = applyMatrix(
      {
        x: entity.center.x + entity.radius,
        y: entity.center.y,
      },
      matrix,
    );

    return [
      {
        kind: "circle",
        id: createObjectId(entity, options),
        layer: style.layer,
        color: style.color,
        cx: center.x,
        cy: center.y,
        r: vectorLength({ x: edge.x - center.x, y: edge.y - center.y }),
      },
    ];
  }

  return [
    {
      kind: "polyline",
      id: createObjectId(entity, options, "approx"),
      layer: style.layer,
      color: style.color,
      closed: true,
      points: sampleCircle(entity.center, entity.radius)
        .map((point) => applyMatrix(point, matrix))
        .map((point) => [point.x, point.y] as [number, number]),
    },
  ];
}
