import { filterSceneObjects } from "../../cad/filterScene";
import { getPaddedSceneSize } from "../../cad/geometry/bounds";
import type { Scene, SceneObject, ViewportState } from "../../cad/types";
import { renderArc } from "./renderArc";
import { renderCircle } from "./renderCircle";
import { renderLine } from "./renderLine";
import { renderPoint } from "./renderPoint";
import { renderPolyline } from "./renderPolyline";
import { renderText } from "./renderText";

function renderObject(
  object: SceneObject,
  scene: Scene,
  viewport: ViewportState,
) {
  if (!scene.bounds) {
    return "";
  }

  if (object.kind === "line") {
    return renderLine(object, scene.bounds, viewport.padding);
  }

  if (object.kind === "polyline") {
    return renderPolyline(object, scene.bounds, viewport.padding);
  }

  if (object.kind === "circle") {
    return renderCircle(object, scene.bounds, viewport.padding);
  }

  if (object.kind === "point") {
    return renderPoint(object, scene.bounds, viewport.padding);
  }

  if (object.kind === "arc") {
    return renderArc(object, scene.bounds, viewport.padding);
  }

  return renderText(object, scene.bounds, viewport.padding);
}

export function renderSceneSvg(
  scene: Scene,
  viewport: ViewportState,
  options?: {
    hiddenBlockNames?: string[];
    isolatedBlockNames?: string[] | null;
  },
) {
  if (!scene.bounds) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="#f7f3ea" />
  <text x="50" y="50" text-anchor="middle" fill="#5f6b7a" font-size="8">No renderable entities</text>
</svg>`;
  }

  const visibleObjects = filterSceneObjects(scene, viewport.visibleLayerNames, options);
  const size = getPaddedSceneSize(scene.bounds, viewport.padding);
  const elements = visibleObjects
    .map((object) => renderObject(object, scene, viewport))
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${size.width} ${size.height}" preserveAspectRatio="xMidYMid meet">
  <rect width="${size.width}" height="${size.height}" fill="#fffdf8" />
  <g stroke-linecap="round" stroke-linejoin="round">${elements}</g>
</svg>`;
}
