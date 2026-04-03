import type { DwgDimensionEntity } from "@mlightcad/libredwg-web";
import { buildTextSceneObject } from "./mapText";
import { createObjectId, resolveStyle, recordUnsupportedEntity, getMatrix } from "./common";
import type { MapperContext, MapperOptions } from "./context";
import type { SceneObject } from "../types";

export function mapDimensionEntity(
  entity: DwgDimensionEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const block = context.blockEntries.get(entity.name);
  if (block) {
    const objects: SceneObject[] = [];
    const pathPrefix = `${createObjectId(entity, options)}:dim`;
    for (const blockEntity of block.entities) {
      objects.push(
        ...context.dispatchEntity(blockEntity, {
          matrix: options?.matrix,
          inheritedLayer: style.layer,
          inheritedColor: style.color,
          sourceHandleOverride: entity.handle,
          sourceEntityTypeOverride: entity.type,
          pathPrefix,
          ancestry: [...(options?.ancestry ?? []), entity.name],
        }),
      );
    }

    if (objects.length > 0) {
      return objects;
    }
  }

  if (entity.text && entity.text.trim() && entity.text !== "<>") {
    const matrix = getMatrix(options);
    return [
      buildTextSceneObject({
        id: `${createObjectId(entity, options)}:fallback-text`,
        layer: style.layer,
        color: style.color,
        text: entity.text,
        x: entity.textPoint.x,
        y: entity.textPoint.y,
        rotation: entity.textRotation ?? 0,
        height: 2.5,
        alignCode: entity.attachmentPoint,
        matrix,
      }),
    ];
  }

  recordUnsupportedEntity(
    entity,
    context,
    `DIMENSION ${entity.handle} could not be resolved from its generated block "${entity.name}".`,
  );
  return [];
}
