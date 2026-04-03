import type { DwgInsertEntity } from "@mlightcad/libredwg-web";
import { IDENTITY_MATRIX } from "../geometry/transform";
import { composeInsertMatrix, multiplyMatrices } from "../geometry/transform";
import { MAX_INSERT_DEPTH } from "../sceneConstants";
import type { SceneObject } from "../types";
import { createObjectId, recordUnsupportedEntity, resolveStyle } from "./common";
import type { MapperContext, MapperOptions } from "./context";

export function mapInsertEntity(
  entity: DwgInsertEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const block = context.blockEntries.get(entity.name);
  if (!block) {
    recordUnsupportedEntity(
      entity,
      context,
      `INSERT ${entity.handle} references missing block "${entity.name}".`,
    );
    return [];
  }

  const ancestry = options?.ancestry ?? [];
  if (ancestry.length >= MAX_INSERT_DEPTH) {
    context.diagnostics.renderWarnings.push(
      `Skipped INSERT ${entity.handle} because nesting exceeded ${MAX_INSERT_DEPTH} levels.`,
    );
    return [];
  }

  if (ancestry.includes(entity.name)) {
    context.diagnostics.renderWarnings.push(
      `Skipped recursive INSERT chain: ${[...ancestry, entity.name].join(" -> ")}`,
    );
    return [];
  }

  const rows = Math.max(1, entity.rowCount || 1);
  const columns = Math.max(1, entity.columnCount || 1);
  const objects: SceneObject[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const insertMatrix = composeInsertMatrix({
        insertionX: entity.insertionPoint.x,
        insertionY: entity.insertionPoint.y,
        rotation: entity.rotation,
        scaleX: entity.xScale || 1,
        scaleY: entity.yScale || 1,
        baseX: block.basePoint.x,
        baseY: block.basePoint.y,
        arrayOffsetX: column * (entity.columnSpacing || 0),
        arrayOffsetY: row * (entity.rowSpacing || 0),
      });
      const matrix = multiplyMatrices(options?.matrix ?? IDENTITY_MATRIX, insertMatrix);
      const pathPrefix = `${createObjectId(entity, options)}:r${row}:c${column}`;

      for (const blockEntity of block.entities) {
        objects.push(
          ...context.dispatchEntity(blockEntity, {
            matrix,
            inheritedLayer: style.layer,
            inheritedColor: style.color,
            instanceBlockName: options?.instanceBlockName ?? entity.name,
            sourceHandleOverride: options?.sourceHandleOverride ?? entity.handle,
            sourceEntityTypeOverride: options?.sourceEntityTypeOverride ?? entity.type,
            pathPrefix,
            ancestry: [...ancestry, entity.name],
          }),
        );
      }
    }
  }

  return objects;
}
