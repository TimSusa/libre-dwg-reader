import type { DwgArcEntity } from "@mlightcad/libredwg-web";
import { applyMatrix, isSimilarityTransform, vectorLength } from "../geometry/transform";
import { sampleArc } from "../geometry/polyline";
import type { SceneObject } from "../types";
import { createObjectId, getMatrix, resolveStyle } from "./common";
import type { MapperContext, MapperOptions } from "./context";

export function mapArcEntity(
  entity: DwgArcEntity,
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
    const startWorld = {
      x: entity.center.x + Math.cos(entity.startAngle) * entity.radius,
      y: entity.center.y + Math.sin(entity.startAngle) * entity.radius,
    };
    const endWorld = {
      x: entity.center.x + Math.cos(entity.endAngle) * entity.radius,
      y: entity.center.y + Math.sin(entity.endAngle) * entity.radius,
    };
    const start = applyMatrix(startWorld, matrix);
    const end = applyMatrix(endWorld, matrix);

    return [
      {
        kind: "arc",
        id: createObjectId(entity, options),
        layer: style.layer,
        color: style.color,
        cx: center.x,
        cy: center.y,
        r: vectorLength({ x: start.x - center.x, y: start.y - center.y }),
        startAngle: Math.atan2(start.y - center.y, start.x - center.x),
        endAngle: Math.atan2(end.y - center.y, end.x - center.x),
      },
    ];
  }

  return [
    {
      kind: "polyline",
      id: createObjectId(entity, options, "approx"),
      layer: style.layer,
      color: style.color,
      points: sampleArc(
        entity.center,
        entity.radius,
        entity.startAngle,
        entity.endAngle,
      )
        .map((point) => applyMatrix(point, matrix))
        .map((point) => [point.x, point.y] as [number, number]),
    },
  ];
}
