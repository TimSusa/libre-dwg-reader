import type {
  DwgBlockRecordTableEntry,
  DwgEntity,
  DwgLayerTableEntry,
} from "@mlightcad/libredwg-web";
import type { Diagnostics, SceneObject } from "../types";
import type { Matrix2D } from "../geometry/transform";

export interface MapperOptions {
  matrix?: Matrix2D;
  inheritedLayer?: string;
  inheritedColor?: string;
  instanceBlockName?: string;
  sourceHandleOverride?: string;
  sourceEntityTypeOverride?: string;
  pathPrefix?: string;
  ancestry?: string[];
}

export interface MapperContext {
  layerEntries: Map<string, DwgLayerTableEntry>;
  blockEntries: Map<string, DwgBlockRecordTableEntry>;
  diagnostics: Diagnostics;
  dispatchEntity: (entity: DwgEntity, options?: MapperOptions) => SceneObject[];
}

export interface ResolvedStyle {
  layer: string;
  color?: string;
  visible: boolean;
}
