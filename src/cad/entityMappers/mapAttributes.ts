import type { DwgAttdefEntity, DwgAttribEntity } from "@mlightcad/libredwg-web";
import { buildTextSceneObject } from "./mapText";
import { getMatrix, resolveStyle, createObjectId } from "./common";
import type { MapperContext, MapperOptions } from "./context";
import type { SceneObject } from "../types";

const ATTRIBUTE_FLAG_INVISIBLE = 1;
const ATTRIBUTE_FLAG_CONSTANT = 2;

export function mapAttdefEntity(
  entity: DwgAttdefEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible || (entity.flags & ATTRIBUTE_FLAG_INVISIBLE) !== 0) {
    return [];
  }

  // Non-constant ATTDEF entries are usually placeholders/prompts that are replaced by ATTRIBs on INSERT.
  if ((entity.flags & ATTRIBUTE_FLAG_CONSTANT) === 0) {
    return [];
  }

  const matrix = getMatrix(options);
  return [
    buildTextSceneObject({
      id: createObjectId(entity, options),
      layer: style.layer,
      color: style.color,
      text: entity.text.text || entity.tag || entity.prompt,
      x: entity.text.startPoint.x,
      y: entity.text.startPoint.y,
      rotation: entity.text.rotation,
      height: entity.text.textHeight,
      alignCode: entity.text.halign,
      matrix,
    }),
  ];
}

export function mapAttribEntity(
  entity: DwgAttribEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible || (entity.flags & ATTRIBUTE_FLAG_INVISIBLE) !== 0) {
    return [];
  }

  const matrix = getMatrix(options);
  return [
    buildTextSceneObject({
      id: createObjectId(entity, options),
      layer: style.layer,
      color: style.color,
      text: entity.text.text || entity.tag || entity.attrTag,
      x: entity.text.startPoint.x,
      y: entity.text.startPoint.y,
      rotation: entity.text.rotation,
      height: entity.text.textHeight,
      alignCode: entity.text.halign,
      matrix,
    }),
  ];
}
