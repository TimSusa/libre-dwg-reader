import { worldToView } from "../../cad/geometry/bounds";
import { DEFAULT_POINT_SIZE } from "../../cad/sceneConstants";
import type { Bounds, SceneObject } from "../../cad/types";
import { formatNumber } from "./format";

export function renderPoint(
  object: Extract<SceneObject, { kind: "point" }>,
  bounds: Bounds,
  padding: number,
) {
  const point = worldToView(object.x, object.y, bounds, padding);
  const size = object.size ?? DEFAULT_POINT_SIZE;

  return `<g stroke="${object.color ?? "#1f2933"}" fill="${object.color ?? "#1f2933"}" vector-effect="non-scaling-stroke">
  <line x1="${formatNumber(point.x - size)}" y1="${formatNumber(point.y)}" x2="${formatNumber(point.x + size)}" y2="${formatNumber(point.y)}" />
  <line x1="${formatNumber(point.x)}" y1="${formatNumber(point.y - size)}" x2="${formatNumber(point.x)}" y2="${formatNumber(point.y + size)}" />
  <circle cx="${formatNumber(point.x)}" cy="${formatNumber(point.y)}" r="${formatNumber(Math.max(0.6, size * 0.35))}" />
</g>`;
}
