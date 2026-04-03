import type { DwgToleranceEntity } from "@mlightcad/libredwg-web";
import { applyMatrix } from "../geometry/transform";
import { splitFeatureControlSegments } from "../annotations";
import { buildTextSceneObject, normalizeCadText } from "./mapText";
import { createObjectId, getMatrix, resolveStyle } from "./common";
import type { MapperContext, MapperOptions } from "./context";
import type { SceneObject } from "../types";

export function mapToleranceEntity(
  entity: DwgToleranceEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible || !entity.text.trim()) {
    return [];
  }

  const text = normalizeCadText(entity.text);
  const height = 2.5;
  const rotation = Math.atan2(entity.xAxisDirection.y, entity.xAxisDirection.x);
  const matrix = getMatrix(options);
  const segments = splitFeatureControlSegments(text);
  const displaySegments = segments.length > 0 ? segments : [text];
  const lineCount = Math.max(
    ...displaySegments.map((segment) => segment.split(/\n/g).filter(Boolean).length),
    1,
  );
  const segmentWidths = displaySegments.map((segment) => {
    const longestLine = Math.max(
      ...segment.split(/\n/g).map((line) => line.trim().length),
      1,
    );
    return Math.max(height * 2.3, longestLine * height * 0.72 + height * 1.2);
  });
  const frameWidth = Math.max(height * 2.8, segmentWidths.reduce((sum, width) => sum + width, 0));
  const frameHeight = Math.max(height * 1.85, lineCount * height * 1.2 + height * 0.7);
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const halfWidth = frameWidth / 2;
  const halfHeight = frameHeight / 2;
  const center = entity.insertionPoint;
  const corners = [
    { x: -halfWidth, y: -halfHeight },
    { x: halfWidth, y: -halfHeight },
    { x: halfWidth, y: halfHeight },
    { x: -halfWidth, y: halfHeight },
  ].map((corner) =>
    applyMatrix(
      {
        x: center.x + corner.x * cos - corner.y * sin,
        y: center.y + corner.x * sin + corner.y * cos,
      },
      matrix,
    ),
  );

  const objects: SceneObject[] = [
    {
      kind: "polyline" as const,
      id: `${createObjectId(entity, options)}:frame`,
      layer: style.layer,
      color: style.color,
      closed: true,
      points: corners.map((point) => [point.x, point.y] as [number, number]),
    },
  ];

  let xOffset = -halfWidth;

  displaySegments.forEach((segment, index) => {
    const segmentWidth = segmentWidths[index];
    const segmentCenterOffset = xOffset + segmentWidth / 2;

    objects.push(
      buildTextSceneObject({
        id: `${createObjectId(entity, options)}:segment:${index}`,
        layer: style.layer,
        color: style.color,
        text: segment,
        x: center.x + segmentCenterOffset * cos,
        y: center.y + segmentCenterOffset * sin,
        rotation,
        height,
        alignCode: 1,
        matrix,
      }),
    );

    xOffset += segmentWidth;
    if (index === displaySegments.length - 1) {
      return;
    }

    const dividerOffset = xOffset;
    const top = applyMatrix(
      {
        x: center.x + dividerOffset * cos + halfHeight * sin,
        y: center.y + dividerOffset * sin - halfHeight * cos,
      },
      matrix,
    );
    const bottom = applyMatrix(
      {
        x: center.x + dividerOffset * cos - halfHeight * sin,
        y: center.y + dividerOffset * sin + halfHeight * cos,
      },
      matrix,
    );

    objects.push({
      kind: "line",
      id: `${createObjectId(entity, options)}:divider:${index}`,
      layer: style.layer,
      color: style.color,
      x1: top.x,
      y1: top.y,
      x2: bottom.x,
      y2: bottom.y,
    });
  });

  return objects;
}
