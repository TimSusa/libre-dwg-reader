import type {
  DwgLWPolylineEntity,
  DwgPolyline2dEntity,
  DwgPolyline3dEntity,
} from "@mlightcad/libredwg-web";
import { applyMatrix } from "../geometry/transform";
import { interpolatePolyline } from "../geometry/polyline";
import { POLYLINE_POINT_EPSILON } from "../sceneConstants";
import type { SceneObject } from "../types";
import { createObjectId, getMatrix, resolveStyle } from "./common";
import type { MapperContext, MapperOptions } from "./context";

const CLOSED_POLYLINE_FLAG = 1;

function normalizePoints(points: Array<{ x: number; y: number }>) {
  return points.map((point) => [point.x, point.y] as [number, number]);
}

export function mapLWPolylineEntity(
  entity: DwgLWPolylineEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const matrix = getMatrix(options);
  const closed = (entity.flag & 0x200) !== 0;
  const points = interpolatePolyline(entity.vertices, closed)
    .map((point) => applyMatrix(point, matrix))
    .map((point) => ({ x: point.x, y: point.y }));

  if (closed && points.length > 1) {
    const [first] = points;
    const last = points[points.length - 1];
    if (
      Math.abs(first.x - last.x) < POLYLINE_POINT_EPSILON &&
      Math.abs(first.y - last.y) < POLYLINE_POINT_EPSILON
    ) {
      points.pop();
    }
  }

  return [
    {
      kind: "polyline",
      id: createObjectId(entity, options),
      layer: style.layer,
      color: style.color,
      closed,
      points: normalizePoints(points),
    },
  ];
}

export function mapLegacyPolylineEntity(
  entity: DwgPolyline2dEntity | DwgPolyline3dEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const matrix = getMatrix(options);
  const closed = (entity.flag & CLOSED_POLYLINE_FLAG) !== 0;
  const points = entity.vertices.map((vertex) => applyMatrix(vertex, matrix));

  if (points.length === 0) {
    return [];
  }

  return [
    {
      kind: "polyline",
      id: createObjectId(entity, options),
      layer: style.layer,
      color: style.color,
      closed,
      points: normalizePoints(points),
    },
  ];
}
