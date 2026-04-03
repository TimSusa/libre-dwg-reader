import { worldToView } from "../../cad/geometry/bounds";
import type { Bounds, SceneObject } from "../../cad/types";
import { escapeXml, formatNumber } from "./format";
import {
  getRenderedTextHeight,
  TEXT_HALO_COLOR,
  TEXT_HALO_WIDTH,
} from "./textPresentation";

export function renderText(
  object: Extract<SceneObject, { kind: "text" }>,
  bounds: Bounds,
  padding: number,
) {
  const origin = worldToView(object.x, object.y, bounds, padding);
  const rotation = object.rotation != null ? (-object.rotation * 180) / Math.PI : 0;
  const fontSize = getRenderedTextHeight(object.height, {
    sourceEntityType: object.sourceEntityType,
    layer: object.layer,
    text: object.text,
  });
  const lines = object.text.split(/\n/g);
  const content = lines
    .map((line, index) => {
      const dy = index === 0 ? "0" : formatNumber(fontSize * 1.2);
      return `<tspan x="${formatNumber(origin.x)}" dy="${dy}">${escapeXml(line)}</tspan>`;
    })
    .join("");

  return `<text x="${formatNumber(origin.x)}" y="${formatNumber(
    origin.y,
  )}" fill="${object.color ?? "#1f2933"}" font-size="${formatNumber(
    fontSize,
  )}" font-weight="${fontSize <= 2.6 ? 500 : 400}" paint-order="stroke" stroke="${TEXT_HALO_COLOR}" stroke-width="${formatNumber(
    TEXT_HALO_WIDTH,
  )}" text-anchor="${object.align ?? "start"}" transform="rotate(${formatNumber(
    rotation,
  )} ${formatNumber(origin.x)} ${formatNumber(origin.y)})">${content}</text>`;
}
