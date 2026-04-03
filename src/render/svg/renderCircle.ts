import { worldToView } from "../../cad/geometry/bounds";
import type { Bounds, SceneObject } from "../../cad/types";
import { formatNumber } from "./format";

export function renderCircle(
  object: Extract<SceneObject, { kind: "circle" }>,
  bounds: Bounds,
  padding: number,
) {
  const center = worldToView(object.cx, object.cy, bounds, padding);

  return `<circle cx="${formatNumber(center.x)}" cy="${formatNumber(
    center.y,
  )}" r="${formatNumber(object.r)}" fill="none" stroke="${
    object.color ?? "#1f2933"
  }" vector-effect="non-scaling-stroke" />`;
}
