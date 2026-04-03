import { worldToView } from "../../cad/geometry/bounds";
import type { Bounds, SceneObject } from "../../cad/types";
import { formatNumber } from "./format";
import { shouldFillClosedPolyline } from "./textPresentation";

function toPath(
  points: Array<[number, number]>,
  bounds: Bounds,
  padding: number,
  closed: boolean,
) {
  return points
    .map(([x, y], index) => {
      const point = worldToView(x, y, bounds, padding);
      const command = index === 0 ? "M" : "L";
      return `${command} ${formatNumber(point.x)} ${formatNumber(point.y)}`;
    })
    .join(" ")
    .concat(closed ? " Z" : "");
}

export function renderPolyline(
  object: Extract<SceneObject, { kind: "polyline" }>,
  bounds: Bounds,
  padding: number,
) {
  const fill =
    object.closed && shouldFillClosedPolyline(object.points)
      ? object.color ?? "#1f2933"
      : "none";

  return `<path d="${toPath(
    object.points,
    bounds,
    padding,
    object.closed ?? false,
  )}" fill="${fill}" stroke="${object.color ?? "#1f2933"}" vector-effect="non-scaling-stroke" />`;
}
