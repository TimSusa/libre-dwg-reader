import type { DwgEllipseEntity } from "@mlightcad/libredwg-web";
import { sampleEllipse, applyMatrixToPoints } from "../geometry/curves";
import { getMatrix, resolveStyle, createObjectId } from "./common";
import type { MapperContext, MapperOptions } from "./context";
import type { SceneObject } from "../types";

export function mapEllipseEntity(
  entity: DwgEllipseEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const matrix = getMatrix(options);
  const sampled = sampleEllipse(
    entity.center,
    entity.majorAxisEndPoint,
    entity.axisRatio,
    entity.startAngle,
    entity.endAngle,
  );

  return [
    {
      kind: "polyline",
      id: createObjectId(entity, options),
      layer: style.layer,
      color: style.color,
      closed: sampled.closed,
      points: applyMatrixToPoints(sampled.points, matrix).map((point) => [point.x, point.y] as [number, number]),
    },
  ];
}
