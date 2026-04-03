import type { DwgEntity } from "@mlightcad/libredwg-web";
import { resolveEntityColor, resolveEntityLayerName } from "../color";
import { IDENTITY_MATRIX } from "../geometry/transform";
import { incrementCount, pushSample } from "../inventory";
import type { MapperContext, MapperOptions, ResolvedStyle } from "./context";

export function getMatrix(options?: MapperOptions) {
  return options?.matrix ?? IDENTITY_MATRIX;
}

export function resolveStyle(
  entity: DwgEntity,
  context: MapperContext,
  options?: MapperOptions,
): ResolvedStyle {
  const layer = resolveEntityLayerName(entity, options?.inheritedLayer);
  const layerEntry = context.layerEntries.get(layer);
  const isVisible =
    entity.isVisible !== false &&
    entity.colorIndex !== -1 &&
    !(layerEntry?.off ?? false) &&
    !(layerEntry?.frozen ?? false);

  return {
    layer,
    color: resolveEntityColor(entity, context.layerEntries, {
      inheritedLayer: options?.inheritedLayer,
      inheritedColor: options?.inheritedColor,
    }),
    visible: isVisible,
  };
}

export function createObjectId(
  entity: DwgEntity,
  options?: MapperOptions,
  suffix?: string,
) {
  const prefix = options?.pathPrefix ?? "";
  const parts = [prefix, entity.handle];
  if (suffix) {
    parts.push(suffix);
  }
  return parts.join(":");
}

export function recordUnsupportedEntity(
  entity: DwgEntity,
  context: MapperContext,
  message?: string,
) {
  incrementCount(context.diagnostics.unsupportedCounts, entity.type);
  pushSample(context.diagnostics.unsupportedSamples, entity.type, entity);
  if (message) {
    context.diagnostics.renderWarnings.push(message);
  }
}
