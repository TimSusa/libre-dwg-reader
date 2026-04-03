import type { DwgSplineEntity } from "@mlightcad/libredwg-web";
import { interpolateBSpline, applyMatrixToPoints } from "../geometry/curves";
import { getMatrix, resolveStyle, createObjectId } from "./common";
import type { MapperContext, MapperOptions } from "./context";
import type { SceneObject } from "../types";

export function mapSplineEntity(
  entity: DwgSplineEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const matrix = getMatrix(options);
  const controlPoints = entity.controlPoints.map((point) => ({ x: point.x, y: point.y }));
  const fallbackPoints = entity.fitPoints.map((point) => ({ x: point.x, y: point.y }));
  const sampled =
    controlPoints.length >= 2 && entity.knots.length > 0
      ? interpolateBSpline(controlPoints, entity.degree, entity.knots, entity.weights)
      : fallbackPoints;

  if (sampled.length < 2) {
    return [];
  }

  return [
    {
      kind: "polyline",
      id: createObjectId(entity, options),
      layer: style.layer,
      color: style.color,
      points: applyMatrixToPoints(sampled, matrix).map((point) => [point.x, point.y] as [number, number]),
    },
  ];
}
