import type { DwgMTextEntity, DwgTextEntity } from "@mlightcad/libredwg-web";
import { applyMatrix, averageScale, type Matrix2D } from "../geometry/transform";
import type { TextAlign, SceneObject } from "../types";
import { createObjectId, getMatrix, resolveStyle } from "./common";
import type { MapperContext, MapperOptions } from "./context";

const TEXT_ALIGN_CENTER = 1;
const TEXT_ALIGN_RIGHT = 2;
const ATTACHMENT_TOP_CENTER = 2;
const ATTACHMENT_TOP_RIGHT = 3;
const ATTACHMENT_MIDDLE_CENTER = 5;
const ATTACHMENT_MIDDLE_RIGHT = 6;
const ATTACHMENT_BOTTOM_CENTER = 8;
const ATTACHMENT_BOTTOM_RIGHT = 9;

function toTextAlign(value: number): TextAlign {
  if (
    value === TEXT_ALIGN_CENTER ||
    value === ATTACHMENT_BOTTOM_CENTER ||
    value === ATTACHMENT_MIDDLE_CENTER ||
    value === ATTACHMENT_TOP_CENTER
  ) {
    return "middle";
  }

  if (
    value === TEXT_ALIGN_RIGHT ||
    value === ATTACHMENT_BOTTOM_RIGHT ||
    value === ATTACHMENT_MIDDLE_RIGHT ||
    value === ATTACHMENT_TOP_RIGHT
  ) {
    return "end";
  }

  return "start";
}

export function normalizeCadText(input: string) {
  return input
    .replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, hex) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replace(/%%d/gi, "°")
    .replace(/%%p/gi, "±")
    .replace(/%%c/gi, "Ø")
    .replace(/%%%%/g, "%")
    .replace(/\\P/g, "\n")
    .replace(/\\S([^;^#]*)\^([^;]*);?/g, (_, top, bottom) => `${top}/${bottom}`)
    .replace(/\\S([^;#^]*)#([^;]*);?/g, (_, top, bottom) => `${top}/${bottom}`)
    .replace(/\\[LOlo]/g, "")
    .replace(/\\[Ff][^;\\]*?(?:\|[^;\\]*)*;/g, "")
    .replace(/\\[KkCcHhWwTtAa][^;\\]*;?/g, "")
    .replace(/\\[a-zA-Z]+;?/g, "")
    .replace(/\\\\/g, "\\")
    .replace(/\\~/g, "\u00a0")
    .replace(/∅/g, "Ø")
    .replace(/[{}]/g, "")
    .split("\n")
    .map((line) => line.replace(/\bn(?=\d)/g, "Ø").replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .trim();
}

export function buildTextSceneObject(options: {
  id: string;
  layer: string;
  color?: string;
  text: string;
  x: number;
  y: number;
  rotation: number;
  height: number;
  alignCode: number;
  matrix: Matrix2D;
}) {
  const origin = applyMatrix(
    {
      x: options.x,
      y: options.y,
    },
    options.matrix,
  );
  const direction = applyMatrix(
    {
      x: options.x + Math.cos(options.rotation),
      y: options.y + Math.sin(options.rotation),
    },
    options.matrix,
  );

  return {
    kind: "text" as const,
    id: options.id,
    layer: options.layer,
    color: options.color,
    x: origin.x,
    y: origin.y,
    text: normalizeCadText(options.text),
    rotation: Math.atan2(direction.y - origin.y, direction.x - origin.x),
    height: options.height * averageScale(options.matrix),
    align: toTextAlign(options.alignCode),
  };
}

export function mapTextEntity(
  entity: DwgTextEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const matrix = getMatrix(options);

  return [
    buildTextSceneObject({
      id: createObjectId(entity, options),
      layer: style.layer,
      color: style.color,
      x: entity.startPoint.x,
      y: entity.startPoint.y,
      text: entity.text,
      rotation: entity.rotation,
      height: entity.textHeight,
      alignCode: entity.halign,
      matrix,
    }),
  ];
}

export function mapMTextEntity(
  entity: DwgMTextEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const matrix = getMatrix(options);

  return [
    buildTextSceneObject({
      id: createObjectId(entity, options),
      layer: style.layer,
      color: style.color,
      x: entity.insertionPoint.x,
      y: entity.insertionPoint.y,
      text: entity.text,
      rotation: entity.rotation,
      height: entity.textHeight,
      alignCode: entity.attachmentPoint,
      matrix,
    }),
  ];
}
