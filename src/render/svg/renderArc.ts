import { arcToSvgPath } from "../../cad/geometry/arcToPath";
import type { Bounds, SceneObject } from "../../cad/types";

export function renderArc(
  object: Extract<SceneObject, { kind: "arc" }>,
  bounds: Bounds,
  padding: number,
) {
  return `<path d="${arcToSvgPath(object, bounds, padding)}" fill="none" stroke="${
    object.color ?? "#1f2933"
  }" vector-effect="non-scaling-stroke" />`;
}
