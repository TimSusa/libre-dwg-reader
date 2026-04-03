export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type TextAlign = "start" | "middle" | "end";

export type SceneObject =
  | {
      kind: "line";
      id: string;
      layer?: string;
      color?: string;
      instanceBlockName?: string;
      sourceHandle?: string;
      sourceEntityType?: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }
  | {
      kind: "polyline";
      id: string;
      layer?: string;
      color?: string;
      instanceBlockName?: string;
      sourceHandle?: string;
      sourceEntityType?: string;
      closed?: boolean;
      points: Array<[number, number]>;
    }
  | {
      kind: "circle";
      id: string;
      layer?: string;
      color?: string;
      instanceBlockName?: string;
      sourceHandle?: string;
      sourceEntityType?: string;
      cx: number;
      cy: number;
      r: number;
    }
  | {
      kind: "point";
      id: string;
      layer?: string;
      color?: string;
      instanceBlockName?: string;
      sourceHandle?: string;
      sourceEntityType?: string;
      x: number;
      y: number;
      size?: number;
    }
  | {
      kind: "arc";
      id: string;
      layer?: string;
      color?: string;
      instanceBlockName?: string;
      sourceHandle?: string;
      sourceEntityType?: string;
      cx: number;
      cy: number;
      r: number;
      startAngle: number;
      endAngle: number;
    }
  | {
      kind: "text";
      id: string;
      layer?: string;
      color?: string;
      instanceBlockName?: string;
      sourceHandle?: string;
      sourceEntityType?: string;
      x: number;
      y: number;
      text: string;
      rotation?: number;
      height?: number;
      align?: TextAlign;
    };

export interface SceneLayer {
  name: string;
  visible: boolean;
  entityCount: number;
  color?: string;
  frozen?: boolean;
  off?: boolean;
}

export interface SceneBlock {
  name: string;
  basePoint: { x: number; y: number };
  sourceEntityCount: number;
}

export interface Scene {
  objects: SceneObject[];
  layers: SceneLayer[];
  blocks: SceneBlock[];
  bounds?: Bounds;
}

export interface EntityInventory {
  entitiesInspected: number;
  entityCounts: Array<{ type: string; count: number }>;
  layerNames: string[];
  topEntityTypes: string[];
  samplesByType: Record<string, unknown[]>;
}

export interface Diagnostics {
  entityCounts: Record<string, number>;
  unsupportedCounts: Record<string, number>;
  unsupportedSamples: Record<string, unknown[]>;
  layerCounts: Record<string, number>;
  parseWarnings: string[];
  renderWarnings: string[];
}

export interface ViewportState {
  zoom: number;
  panX: number;
  panY: number;
  padding: number;
  visibleLayerNames: string[];
}

export interface ExtractedRadius {
  id: string;
  sourceType: "ARC" | "CIRCLE" | "DIMENSION";
  layer?: string;
  value: number;
  centerX?: number;
  centerY?: number;
  text?: string;
}

export interface ExtractedDiameter {
  id: string;
  sourceType: "CIRCLE" | "DIMENSION";
  layer?: string;
  value: number;
  text?: string;
}

export interface ExtractedDimension {
  id: string;
  layer?: string;
  kind: string;
  styleName: string;
  text: string;
  measurement?: number;
  blockName: string;
}

export interface ExtractedAnnotation {
  id: string;
  sourceHandle: string;
  sourceType: "DIMENSION" | "TOLERANCE" | "TEXT" | "MTEXT" | "ATTRIB" | "ATTDEF" | "INSERT";
  layer?: string;
  kind: string;
  text: string;
  measurement?: number;
  styleName?: string;
  blockName?: string;
  segments: string[];
}

export interface ExtractedSurfaceParameter {
  id: string;
  blockName?: string;
  layer?: string;
  label: string;
  value: string;
}

export interface ExtractedField {
  key: string;
  label: string;
  value: string;
}

export interface ExtractedTitleBlock {
  id: string;
  name: string;
  layer?: string;
  fields: ExtractedField[];
}

export interface ExtractedFeatureTable {
  id: string;
  sourceHandle?: string;
  title: string;
  kind: "bom" | "material";
  sourceType: string;
  headers: string[];
  rows: string[][];
}

export interface ExtractedSection {
  id: string;
  name: string;
  layer?: string;
  sourceType: "SECTION" | "INSERT" | "LAYER";
  pointCount?: number;
  topHeight?: number;
  bottomHeight?: number;
}

export interface DrawingFeatures {
  layers: SceneLayer[];
  bounds?: Bounds;
  surfaceParameters: ExtractedSurfaceParameter[];
  radii: ExtractedRadius[];
  diameters: ExtractedDiameter[];
  dimensions: ExtractedDimension[];
  annotations: ExtractedAnnotation[];
  bomTables: ExtractedFeatureTable[];
  materialTables: ExtractedFeatureTable[];
  titleBlocks: ExtractedTitleBlock[];
  sections: ExtractedSection[];
}

export interface UnitDefinition {
  code: number;
  key: string;
  label: string;
  system: "unitless" | "metric" | "imperial" | "other";
  meters?: number;
}

export interface UnitInfo {
  native: UnitDefinition;
  format?: number;
  precision?: number;
  measurementSystem?: number;
  availableUnits: UnitDefinition[];
}

export interface PlotWindow {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface PlotInfo {
  pageSetupName?: string;
  configName?: string;
  paperSize?: string;
  paperWidth?: number;
  paperHeight?: number;
  marginLeft?: number;
  marginBottom?: number;
  marginRight?: number;
  marginTop?: number;
  printScaleNumerator?: number;
  printScaleDenominator?: number;
  plotType?: number;
  rotation?: number;
  paperUnit?: number;
  window?: PlotWindow;
}

export interface DocumentViewport {
  id: string;
  name: string;
  layer?: string;
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  displayCenterX: number;
  displayCenterY: number;
  viewHeight: number;
  viewTwistAngle: number;
  frozenLayerNames: string[];
}

export interface LayoutInfo {
  id: string;
  targetId: string;
  name: string;
  tabOrder: number;
  blockRecordHandle?: string;
  scene: Scene;
  viewports: DocumentViewport[];
  plot?: PlotInfo;
}

export interface BlockAttributeDefinition {
  key: string;
  label: string;
  defaultValue?: string;
}

export interface BlockInstanceInfo {
  id: string;
  layoutId: string;
  layer?: string;
  x: number;
  y: number;
  attributes: ExtractedField[];
}

export interface BlockCatalogEntry {
  name: string;
  handle: string;
  description?: string;
  sourceEntityCount: number;
  bounds?: Bounds;
  attributeDefinitions: BlockAttributeDefinition[];
  sampleAttributeValues: Record<string, string[]>;
  instances: BlockInstanceInfo[];
  instanceCount: number;
}

export interface ViewportTableEntryInfo {
  name: string;
  centerX: number;
  centerY: number;
  viewHeight: number;
  frozenLayerNames: string[];
  styleSheet: string;
}

export interface DocumentModel {
  id: string;
  name: string;
  units: UnitInfo;
  layers: SceneLayer[];
  modelScene: Scene;
  layouts: LayoutInfo[];
  blockCatalog: BlockCatalogEntry[];
  features: DrawingFeatures;
  viewportTableEntries: ViewportTableEntryInfo[];
}

export interface ViewportSnapshot {
  zoom: number;
  panX: number;
  panY: number;
  padding: number;
}

export interface SavedView {
  id: string;
  name: string;
  targetId: string;
  viewport: ViewportSnapshot;
}

export interface LayerStatePreset {
  id: string;
  name: string;
  visibleLayerNames: string[];
}

export interface MeasurePoint {
  x: number;
  y: number;
  targetId: string;
}

export interface MeasureValue {
  label: string;
  value: number;
  unitLabel?: string;
}

export interface MeasureResult {
  title: string;
  detail?: string;
  values: MeasureValue[];
}
