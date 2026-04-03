import type {
  DwgAttdefEntity,
  DwgAttribEntity,
  DwgBlockRecordTableEntry,
  DwgDatabase,
  DwgInsertEntity,
  DwgLayoutObject,
  DwgPlotSettingObject,
  DwgViewportEntity,
} from "@mlightcad/libredwg-web";
import { buildScene, buildSceneFromEntities } from "./buildScene";
import { extractFeatures } from "./extractFeatures";
import { mergeDiagnostics } from "./inventory";
import { buildUnitInfo } from "./units";
import type {
  BlockAttributeDefinition,
  BlockCatalogEntry,
  BlockInstanceInfo,
  DocumentModel,
  DocumentViewport,
  ExtractedField,
  LayoutInfo,
  PlotInfo,
  SceneLayer,
  SceneObject,
  ViewportTableEntryInfo,
} from "./types";

function isModelSpaceBlock(entry: DwgBlockRecordTableEntry) {
  return entry.name.toUpperCase() === "*MODEL_SPACE";
}

function isPaperSpaceBlock(entry: DwgBlockRecordTableEntry) {
  return entry.name.toUpperCase().startsWith("*PAPER_SPACE");
}

function createSceneBoundsFromExtents(
  minExtent?: { x: number; y: number },
  maxExtent?: { x: number; y: number },
  minLimit?: { x: number; y: number },
  maxLimit?: { x: number; y: number },
  plot?: PlotInfo,
) {
  const effectiveMin = minExtent ?? minLimit;
  const effectiveMax = maxExtent ?? maxLimit;

  if (effectiveMin && effectiveMax) {
    if (
      Number.isFinite(effectiveMin.x) &&
      Number.isFinite(effectiveMin.y) &&
      Number.isFinite(effectiveMax.x) &&
      Number.isFinite(effectiveMax.y)
    ) {
      return {
        minX: effectiveMin.x,
        minY: effectiveMin.y,
        maxX: effectiveMax.x,
        maxY: effectiveMax.y,
      };
    }
  }

  if (
    plot?.paperWidth != null &&
    plot.paperHeight != null &&
    Number.isFinite(plot.paperWidth) &&
    Number.isFinite(plot.paperHeight) &&
    plot.paperWidth > 0 &&
    plot.paperHeight > 0
  ) {
    return {
      minX: 0,
      minY: 0,
      maxX: plot.paperWidth,
      maxY: plot.paperHeight,
    };
  }

  if (plot?.window) {
    return {
      minX: plot.window.minX,
      minY: plot.window.minY,
      maxX: plot.window.maxX,
      maxY: plot.window.maxY,
    };
  }

  return undefined;
}

function extractFieldsFromAttribs(attribs: DwgAttribEntity[]) {
  return attribs
    .map<ExtractedField | null>((attrib) => {
      const key = attrib.attrTag || attrib.tag;
      const value = attrib.text.text || attrib.attrTag || attrib.tag;
      if (!key || !value) {
        return null;
      }

      return {
        key,
        label: key,
        value,
      };
    })
    .filter((field): field is ExtractedField => field != null);
}

function extractAttributeDefinitions(block: DwgBlockRecordTableEntry): BlockAttributeDefinition[] {
  return block.entities
    .filter((entity): entity is DwgAttdefEntity => entity.type === "ATTDEF")
    .map((entity) => ({
      key: entity.attrTag || entity.tag,
      label: entity.prompt || entity.tag || entity.attrTag,
      defaultValue: entity.text.text || undefined,
    }));
}

function buildViewportFrameObjects(viewports: DocumentViewport[]): SceneObject[] {
  return viewports.map((viewport) => ({
    kind: "polyline" as const,
    id: `${viewport.id}:frame`,
    layer: viewport.layer,
    color: "#7f8a98",
    sourceHandle: viewport.id,
    sourceEntityType: "VIEWPORT",
    points: [
      [viewport.centerX - viewport.width / 2, viewport.centerY - viewport.height / 2],
      [viewport.centerX + viewport.width / 2, viewport.centerY - viewport.height / 2],
      [viewport.centerX + viewport.width / 2, viewport.centerY + viewport.height / 2],
      [viewport.centerX - viewport.width / 2, viewport.centerY + viewport.height / 2],
    ],
    closed: true,
  }));
}

function extractPlotInfo(layout: DwgLayoutObject): PlotInfo | undefined {
  const plotLayout = layout as DwgLayoutObject & Partial<DwgPlotSettingObject>;
  if (
    plotLayout.paperWidth == null &&
    plotLayout.paperHeight == null &&
    !plotLayout.paperSize &&
    !plotLayout.pageSetupName
  ) {
    return undefined;
  }

  return {
    pageSetupName: plotLayout.pageSetupName,
    configName: plotLayout.configName,
    paperSize: plotLayout.paperSize,
    paperWidth: plotLayout.paperWidth,
    paperHeight: plotLayout.paperHeight,
    marginLeft: plotLayout.marginLeft,
    marginBottom: plotLayout.marginBottom,
    marginRight: plotLayout.marginRight,
    marginTop: plotLayout.marginTop,
    printScaleNumerator: plotLayout.printScaleNominator,
    printScaleDenominator: plotLayout.printScaleDenominator,
    plotType: plotLayout.plotType,
    rotation: plotLayout.plotRotation,
    paperUnit: plotLayout.plotPaperUnit,
    window:
      plotLayout.windowAreaXMin != null &&
      plotLayout.windowAreaYMin != null &&
      plotLayout.windowAreaXMax != null &&
      plotLayout.windowAreaYMax != null
        ? {
            minX: plotLayout.windowAreaXMin,
            minY: plotLayout.windowAreaYMin,
            maxX: plotLayout.windowAreaXMax,
            maxY: plotLayout.windowAreaYMax,
          }
        : undefined,
  };
}

function extractViewports(
  entities: DwgViewportEntity[],
  layerNameByHandle: Map<string, string>,
): DocumentViewport[] {
  const filtered = entities.filter((entity) => entity.width > 0 && entity.height > 0);
  const effective = filtered.length > 1 ? filtered.filter((entity) => entity.viewportId !== 1) : filtered;

  return effective.map((entity) => ({
    id: entity.handle,
    name: entity.sheetName || `Viewport ${entity.viewportId}`,
    layer: entity.layer,
    centerX: entity.viewportCenter.x,
    centerY: entity.viewportCenter.y,
    width: entity.width,
    height: entity.height,
    displayCenterX: entity.displayCenter.x,
    displayCenterY: entity.displayCenter.y,
    viewHeight: entity.viewHeight || entity.height,
    viewTwistAngle: entity.viewTwistAngle,
    frozenLayerNames: (entity.frozenLayerIds ?? [])
      .map((id) => layerNameByHandle.get(id) ?? id)
      .filter(Boolean),
  }));
}

function resolveLayoutBlock(
  layout: DwgLayoutObject,
  blockEntries: DwgBlockRecordTableEntry[],
) {
  return (
    blockEntries.find((entry) => entry.handle === layout.paperSpaceTableId) ??
    blockEntries.find((entry) => entry.layout === layout.handle) ??
    blockEntries.find((entry) => isPaperSpaceBlock(entry) && entry.layout === layout.handle) ??
    blockEntries.find((entry) => isPaperSpaceBlock(entry) && entry.name.includes(layout.layoutName))
  );
}

function extractLayouts(db: DwgDatabase) {
  const blockEntries = db.tables.BLOCK_RECORD.entries;
  const layerNameByHandle = new Map(db.tables.LAYER.entries.map((entry) => [entry.handle, entry.name]));

  return db.objects.LAYOUT
    .filter((layout) => layout.layoutName.toUpperCase() !== "MODEL")
    .map((layout) => {
      const plot = extractPlotInfo(layout);
      const block = resolveLayoutBlock(layout, blockEntries);
      const layoutEntities = block?.entities ?? [];
      const viewportEntities = layoutEntities.filter(
        (entity): entity is DwgViewportEntity => entity.type === "VIEWPORT",
      );
      const viewports = extractViewports(viewportEntities, layerNameByHandle);
      const paperEntities = layoutEntities.filter((entity) => entity.type !== "VIEWPORT");
      const paperBuild = buildSceneFromEntities(db, paperEntities);
      const scene = {
        ...paperBuild.scene,
        objects: [...paperBuild.scene.objects, ...buildViewportFrameObjects(viewports)],
        bounds:
          paperBuild.scene.bounds ??
          createSceneBoundsFromExtents(
            layout.minExtent,
            layout.maxExtent,
            layout.minLimit,
            layout.maxLimit,
            plot,
          ),
      };

      const info: LayoutInfo = {
        id: layout.handle,
        targetId: `layout:${layout.handle}`,
        name: layout.layoutName,
        tabOrder: layout.tabOrder,
        blockRecordHandle: block?.handle,
        scene,
        viewports,
        plot,
      };

      return {
        info,
        diagnostics: paperBuild.diagnostics,
      };
    })
    .sort((left, right) => left.info.tabOrder - right.info.tabOrder);
}

function extractViewportTableEntries(db: DwgDatabase): ViewportTableEntryInfo[] {
  return db.tables.VPORT.entries.map((entry) => ({
    name: entry.name,
    centerX: entry.center.x,
    centerY: entry.center.y,
    viewHeight: entry.viewHeight,
    frozenLayerNames: entry.frozenLayers,
    styleSheet: entry.styleSheet,
  }));
}

function collectDocumentLayers(db: DwgDatabase, modelBuild: ReturnType<typeof buildScene>, layouts: LayoutInfo[]): SceneLayer[] {
  const counts = new Map<string, number>();

  for (const layer of modelBuild.scene.layers) {
    counts.set(layer.name, (counts.get(layer.name) ?? 0) + layer.entityCount);
  }

  for (const layout of layouts) {
    for (const layer of layout.scene.layers) {
      counts.set(layer.name, (counts.get(layer.name) ?? 0) + layer.entityCount);
    }
  }

  return db.tables.LAYER.entries
    .map((entry) => ({
      name: entry.name,
      visible: !entry.off && !entry.frozen,
      entityCount: counts.get(entry.name) ?? 0,
      color: modelBuild.scene.layers.find((layer) => layer.name === entry.name)?.color,
      frozen: entry.frozen,
      off: entry.off,
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function extractBlockCatalog(db: DwgDatabase, layouts: LayoutInfo[]) {
  const blockEntries = db.tables.BLOCK_RECORD.entries.filter(
    (entry) => !isModelSpaceBlock(entry) && !isPaperSpaceBlock(entry),
  );
  const instanceSources: Array<{ layoutId: string; entity: DwgInsertEntity }> = [
    ...db.entities
      .filter((entity): entity is DwgInsertEntity => entity.type === "INSERT")
      .map((entity) => ({ layoutId: "model", entity })),
    ...layouts.flatMap((layout) =>
      (db.tables.BLOCK_RECORD.entries.find((entry) => entry.handle === layout.blockRecordHandle)?.entities ?? [])
        .filter((entity): entity is DwgInsertEntity => entity.type === "INSERT")
        .map((entity) => ({ layoutId: layout.targetId, entity })),
    ),
  ];

  return blockEntries.map<BlockCatalogEntry>((block) => {
    const definitionScene = buildSceneFromEntities(db, block.entities).scene;
    const definitions = extractAttributeDefinitions(block);
    const instances: BlockInstanceInfo[] = instanceSources
      .filter(({ entity }) => entity.name === block.name)
      .map(({ layoutId, entity }) => ({
        id: entity.handle,
        layoutId,
        layer: entity.layer,
        x: entity.insertionPoint.x,
        y: entity.insertionPoint.y,
        attributes: extractFieldsFromAttribs(entity.attribs),
      }));

    const sampleAttributeValues = Object.fromEntries(
      definitions.map((definition) => {
        const values = Array.from(
          new Set(
            instances
              .flatMap((instance) => instance.attributes)
              .filter((field) => field.key === definition.key)
              .map((field) => field.value),
          ),
        ).slice(0, 3);

        return [definition.key, values];
      }),
    );

    return {
      name: block.name,
      handle: block.handle,
      description: block.description,
      sourceEntityCount: block.entities.length,
      bounds: definitionScene.bounds,
      attributeDefinitions: definitions,
      sampleAttributeValues,
      instances,
      instanceCount: instances.length,
    };
  });
}

export function buildDocumentModel(
  db: DwgDatabase,
  metadata: { id: string; name: string },
): { document: DocumentModel; diagnostics: ReturnType<typeof mergeDiagnostics> } {
  const modelBuild = buildScene(db);
  const features = extractFeatures(db, modelBuild.scene);
  const layoutBuilds = extractLayouts(db);
  const layouts = layoutBuilds.map((entry) => entry.info);
  const diagnostics = mergeDiagnostics(
    modelBuild.diagnostics,
    ...layoutBuilds.map((entry) => entry.diagnostics),
  );
  const emptyLayouts = layouts.filter(
    (layout) =>
      layout.scene.objects.length === 0 &&
      layout.viewports.length === 0 &&
      !layout.plot &&
      !layout.scene.bounds,
  );

  for (const layout of emptyLayouts) {
    diagnostics.renderWarnings.push(
      `Layout "${layout.name}" contains no renderable paper-space geometry or viewports.`,
    );
  }

  return {
    document: {
      id: metadata.id,
      name: metadata.name,
      units: buildUnitInfo(db.header),
      layers: collectDocumentLayers(db, modelBuild, layouts),
      modelScene: modelBuild.scene,
      layouts,
      blockCatalog: extractBlockCatalog(db, layouts),
      features,
      viewportTableEntries: extractViewportTableEntries(db),
    },
    diagnostics,
  };
}
