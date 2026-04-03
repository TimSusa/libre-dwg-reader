import { worldToView } from "../../cad/geometry/bounds";
import type { Bounds, SceneObject } from "../../cad/types";
import { formatNumber } from "./format";

export function renderLine(
  object: Extract<SceneObject, { kind: "line" }>,
  bounds: Bounds,
  padding: number,
) {
  const start = worldToView(object.x1, object.y1, bounds, padding);
  const end = worldToView(object.x2, object.y2, bounds, padding);

  return `<line x1="${formatNumber(start.x)}" y1="${formatNumber(
    start.y,
  )}" x2="${formatNumber(end.x)}" y2="${formatNumber(
    end.y,
  )}" stroke="${object.color ?? "#1f2933"}" vector-effect="non-scaling-stroke" />`;
}
