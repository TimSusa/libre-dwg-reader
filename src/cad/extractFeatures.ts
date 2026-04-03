import type {
  DwgArcEntity,
  DwgAttdefEntity,
  DwgAttribEntity,
  DwgCircleEntity,
  DwgDatabase,
  DwgDimensionEntity,
  DwgEntity,
  DwgInsertEntity,
  DwgMTextEntity,
  DwgSectionEntity,
  DwgTableEntity,
  DwgTextEntity,
  DwgToleranceEntity,
} from "@mlightcad/libredwg-web";
import type {
  DrawingFeatures,
  ExtractedAnnotation,
  ExtractedDiameter,
  ExtractedDimension,
  ExtractedFeatureTable,
  ExtractedField,
  ExtractedRadius,
  ExtractedSection,
  ExtractedSurfaceParameter,
  ExtractedTitleBlock,
  Scene,
} from "./types";
import {
  classifyEngineeringAnnotation,
  normalizeFeatureText,
  splitFeatureControlSegments,
} from "./annotations";

const SURFACE_PATTERN = /\b(Ra|Rz)\s*[:=]?\s*([0-9]+(?:[.,][0-9]+)?)/i;
const BOM_PATTERN = /\b(item|part|qty|quantity|material|description|pos)\b/i;
const TITLE_BLOCK_PATTERN = /\b(title|border|frame|drawing)\b/i;
const SECTION_PATTERN = /\bsection\b/i;

function cleanText(value: string | undefined) {
  return normalizeFeatureText(value).replace(/\s*\n\s*/g, " ").trim();
}

function uniqueById<T extends { id: string }>(items: T[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) {
      return false;
    }
    seen.add(item.id);
    return true;
  });
}

function getDimensionKind(entity: DwgDimensionEntity) {
  return entity.subclassMarker.replace(/^AcDb/, "") || `Type ${entity.dimensionType}`;
}

function getDimensionText(entity: DwgDimensionEntity) {
  if (!entity.text || entity.text === "<>") {
    return entity.measurement != null ? normalizeFeatureText(String(entity.measurement)) : "";
  }

  return normalizeFeatureText(entity.text);
}

function extractRadii(db: DwgDatabase) {
  const radii: ExtractedRadius[] = [];

  for (const entity of db.entities) {
    if (entity.type === "CIRCLE") {
      const circle = entity as DwgCircleEntity;
      radii.push({
        id: circle.handle,
        sourceType: "CIRCLE",
        layer: circle.layer,
        value: circle.radius,
        centerX: circle.center.x,
        centerY: circle.center.y,
      });
      continue;
    }

    if (entity.type === "ARC") {
      const arc = entity as DwgArcEntity;
      radii.push({
        id: arc.handle,
        sourceType: "ARC",
        layer: arc.layer,
        value: arc.radius,
        centerX: arc.center.x,
        centerY: arc.center.y,
      });
      continue;
    }

    if (entity.type === "DIMENSION") {
      const dimension = entity as DwgDimensionEntity;
      if (
        dimension.subclassMarker !== "AcDbRadialDimension" ||
        dimension.measurement == null
      ) {
        continue;
      }

      radii.push({
        id: dimension.handle,
        sourceType: "DIMENSION",
        layer: dimension.layer,
        value: dimension.measurement,
        text: getDimensionText(dimension),
      });
    }
  }

  return radii;
}

function extractDiameters(db: DwgDatabase) {
  const diameters: ExtractedDiameter[] = [];

  for (const entity of db.entities) {
    if (entity.type === "CIRCLE") {
      const circle = entity as DwgCircleEntity;
      diameters.push({
        id: circle.handle,
        sourceType: "CIRCLE",
        layer: circle.layer,
        value: circle.radius * 2,
      });
      continue;
    }

    if (entity.type === "DIMENSION") {
      const dimension = entity as DwgDimensionEntity;
      if (
        dimension.subclassMarker !== "AcDbDiametricDimension" ||
        dimension.measurement == null
      ) {
        continue;
      }

      diameters.push({
        id: dimension.handle,
        sourceType: "DIMENSION",
        layer: dimension.layer,
        value: dimension.measurement,
        text: getDimensionText(dimension),
      });
    }
  }

  return diameters;
}

function extractDimensions(db: DwgDatabase) {
  return db.entities
    .filter((entity): entity is DwgDimensionEntity => entity.type === "DIMENSION")
    .map<ExtractedDimension>((entity) => ({
      id: entity.handle,
      layer: entity.layer,
      kind: getDimensionKind(entity),
      styleName: entity.styleName,
      text: getDimensionText(entity),
      measurement: entity.measurement,
      blockName: entity.name,
    }));
}

function extractAnnotations(db: DwgDatabase, surfaceParameters: ExtractedSurfaceParameter[]) {
  const annotations: ExtractedAnnotation[] = [];

  for (const entity of db.entities) {
    if (entity.type === "DIMENSION") {
      const dimension = entity as DwgDimensionEntity;
      const text = getDimensionText(dimension);
      if (!text) {
        continue;
      }

      annotations.push({
        id: `annotation:${dimension.handle}`,
        sourceHandle: dimension.handle,
        sourceType: "DIMENSION",
        layer: dimension.layer,
        kind: getDimensionKind(dimension),
        text,
        measurement: dimension.measurement,
        styleName: dimension.styleName,
        blockName: dimension.name,
        segments: splitFeatureControlSegments(text),
      });
      continue;
    }

    if (entity.type === "TOLERANCE") {
      const tolerance = entity as DwgToleranceEntity;
      const text = normalizeFeatureText(tolerance.text);
      if (!text) {
        continue;
      }

      annotations.push({
        id: `annotation:${tolerance.handle}`,
        sourceHandle: tolerance.handle,
        sourceType: "TOLERANCE",
        layer: tolerance.layer,
        kind: "Tolerance frame",
        text,
        styleName: tolerance.styleName,
        segments: splitFeatureControlSegments(text),
      });
      continue;
    }

    if (
      entity.type !== "TEXT" &&
      entity.type !== "MTEXT" &&
      entity.type !== "ATTDEF" &&
      entity.type !== "ATTRIB"
    ) {
      continue;
    }

    const text = getTextFromEntity(entity);
    const kind = classifyEngineeringAnnotation(text);
    if (!kind) {
      continue;
    }

    annotations.push({
      id: `annotation:${entity.handle}`,
      sourceHandle: entity.handle,
      sourceType: entity.type,
      layer: entity.layer,
      kind,
      text,
      segments: splitFeatureControlSegments(text),
    });
  }

  annotations.push(
    ...surfaceParameters.map<ExtractedAnnotation>((entry) => ({
      id: `annotation:surface:${entry.id}`,
      sourceHandle: entry.id,
      sourceType: "INSERT",
      layer: entry.layer,
      kind: "Surface parameter",
      text: entry.value,
      blockName: entry.blockName,
      segments: [entry.value],
    })),
  );

  return uniqueById(annotations);
}

function getTextFromEntity(entity: DwgEntity) {
  if (entity.type === "TEXT") {
    return cleanText((entity as DwgTextEntity).text);
  }

  if (entity.type === "MTEXT") {
    return cleanText((entity as DwgMTextEntity).text);
  }

  if (entity.type === "ATTDEF") {
    const attdef = entity as DwgAttdefEntity;
    return cleanText(attdef.text.text || attdef.prompt || attdef.tag || attdef.attrTag);
  }

  if (entity.type === "ATTRIB") {
    const attrib = entity as DwgAttribEntity;
    return cleanText(attrib.text.text || attrib.tag || attrib.attrTag);
  }

  return "";
}

function extractSurfaceParameters(db: DwgDatabase) {
  const blockEntries = new Map(db.tables.BLOCK_RECORD.entries.map((entry) => [entry.name, entry]));
  const features: ExtractedSurfaceParameter[] = [];

  for (const entity of db.entities) {
    if (entity.type !== "INSERT") {
      continue;
    }

    const insert = entity as DwgInsertEntity;
    const block = blockEntries.get(insert.name);
    const candidates = [
      insert.name,
      ...insert.attribs.map((attrib) => cleanText(attrib.text.text || attrib.attrTag || attrib.tag)),
      ...(block?.entities.map((blockEntity) => getTextFromEntity(blockEntity)) ?? []),
    ].filter(Boolean);

    const hit = candidates
      .map((candidate) => candidate.match(SURFACE_PATTERN))
      .find((match) => match != null);

    if (!hit) {
      continue;
    }

    features.push({
      id: insert.handle,
      blockName: insert.name,
      layer: insert.layer,
      label: hit[1],
      value: `${hit[1]} ${hit[2].replace(".", ",")}`,
    });
  }

  return uniqueById(features);
}

function extractTitleBlockFields(insert: DwgInsertEntity, db: DwgDatabase): ExtractedField[] {
  const blockEntries = new Map(db.tables.BLOCK_RECORD.entries.map((entry) => [entry.name, entry]));
  const block = blockEntries.get(insert.name);
  const attdefs = (block?.entities ?? []).filter(
    (entity): entity is DwgAttdefEntity => entity.type === "ATTDEF",
  );

  return insert.attribs
    .map((attrib, index) => {
      const attdef =
        attdefs.find((entry) =>
          [entry.attrTag, entry.tag].includes(attrib.attrTag || attrib.tag),
        ) ?? attdefs[index];
      const key = cleanText(attrib.attrTag || attrib.tag || attdef?.attrTag || attdef?.tag);
      const label = cleanText(attdef?.prompt || attdef?.tag || key);
      const value = cleanText(attrib.text.text || attrib.attrTag || attrib.tag);

      if (!key || !value) {
        return null;
      }

      return { key, label, value };
    })
    .filter((field): field is ExtractedField => field != null);
}

function extractTitleBlocks(db: DwgDatabase) {
  return db.entities
    .filter(
      (entity): entity is DwgInsertEntity =>
        entity.type === "INSERT" && TITLE_BLOCK_PATTERN.test((entity as DwgInsertEntity).name),
    )
    .map<ExtractedTitleBlock>((insert) => ({
      id: insert.handle,
      name: insert.name,
      layer: insert.layer,
      fields: extractTitleBlockFields(insert, db),
    }))
    .filter((entry) => entry.fields.length > 0);
}

function tableRowsFromEntity(entity: DwgTableEntity) {
  const rows = Array.from({ length: entity.rowCount }, () =>
    Array.from({ length: entity.columnCount }, () => ""),
  );

  entity.cells.forEach((cell, index) => {
    const rowIndex = Math.floor(index / entity.columnCount);
    const columnIndex = index % entity.columnCount;

    if (rowIndex >= rows.length || columnIndex >= rows[rowIndex].length) {
      return;
    }

    rows[rowIndex][columnIndex] = cleanText(cell.text || cell.attrText || "");
  });

  return rows.filter((row) => row.some((cell) => cell.length > 0));
}

function isBomTable(entity: DwgTableEntity, rows: string[][]) {
  if (BOM_PATTERN.test(entity.name)) {
    return true;
  }

  return rows.some((row) => row.some((cell) => BOM_PATTERN.test(cell)));
}

function extractTableEntities(db: DwgDatabase) {
  return db.entities.filter((entity): entity is DwgTableEntity => entity.type === "ACAD_TABLE");
}

function extractBomTables(db: DwgDatabase) {
  return extractTableEntities(db)
    .map<ExtractedFeatureTable | null>((entity) => {
      const rows = tableRowsFromEntity(entity);
      if (!rows.length || !isBomTable(entity, rows)) {
        return null;
      }

      const headers = rows[0] ?? [];
      const bodyRows = rows.slice(1);

      return {
        id: entity.handle,
        sourceHandle: entity.handle,
        title: entity.name || "BOM",
        kind: "bom",
        sourceType: entity.type,
        headers,
        rows: bodyRows,
      };
    })
    .filter((table): table is ExtractedFeatureTable => table != null);
}

function extractMaterialTables(titleBlocks: ExtractedTitleBlock[]) {
  return titleBlocks.map<ExtractedFeatureTable>((block) => ({
    id: `${block.id}:material`,
    sourceHandle: block.id,
    title: block.name,
    kind: "material",
    sourceType: "INSERT",
    headers: ["Field", "Value"],
    rows: block.fields.map((field) => [field.label, field.value]),
  }));
}

function extractSections(db: DwgDatabase) {
  const sections: ExtractedSection[] = [];

  for (const entity of db.entities) {
    if (entity.type === "SECTION") {
      const section = entity as DwgSectionEntity;
      sections.push({
        id: section.handle,
        name: section.name,
        layer: section.layer,
        sourceType: "SECTION",
        pointCount: section.vertices.length,
        topHeight: section.topHeight,
        bottomHeight: section.bottomHeight,
      });
      continue;
    }

    if (
      entity.type === "INSERT" &&
      SECTION_PATTERN.test((entity as DwgInsertEntity).name)
    ) {
      sections.push({
        id: entity.handle,
        name: (entity as DwgInsertEntity).name,
        layer: entity.layer,
        sourceType: "INSERT",
      });
    }
  }

  for (const layer of db.tables.LAYER.entries) {
    if (!SECTION_PATTERN.test(layer.name)) {
      continue;
    }

    sections.push({
      id: `layer:${layer.name}`,
      name: layer.name,
      layer: layer.name,
      sourceType: "LAYER",
    });
  }

  return uniqueById(sections);
}

export function extractFeatures(db: DwgDatabase, scene: Scene): DrawingFeatures {
  const titleBlocks = extractTitleBlocks(db);
  const surfaceParameters = extractSurfaceParameters(db);

  return {
    layers: scene.layers,
    bounds: scene.bounds,
    surfaceParameters,
    radii: extractRadii(db),
    diameters: extractDiameters(db),
    dimensions: extractDimensions(db),
    annotations: extractAnnotations(db, surfaceParameters),
    bomTables: extractBomTables(db),
    materialTables: extractMaterialTables(titleBlocks),
    titleBlocks,
    sections: extractSections(db),
  };
}
