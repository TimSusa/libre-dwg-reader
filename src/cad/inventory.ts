import type { DwgEntity } from "@mlightcad/libredwg-web";
import type { Diagnostics, EntityInventory } from "./types";

function summarizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.slice(0, 4).map((entry) => summarizeValue(entry));
  }

  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).slice(0, 8);
    return Object.fromEntries(entries.map(([key, entry]) => [key, summarizeValue(entry)]));
  }

  return value;
}

export function sampleEntity(entity: unknown): Record<string, unknown> {
  if (entity == null || typeof entity !== "object") {
    return { value: entity };
  }

  return Object.fromEntries(
    Object.entries(entity as Record<string, unknown>)
      .slice(0, 12)
      .map(([key, value]) => [key, summarizeValue(value)]),
  );
}

export function incrementCount(record: Record<string, number>, key: string) {
  record[key] = (record[key] ?? 0) + 1;
}

export function pushSample(
  record: Record<string, unknown[]>,
  key: string,
  sample: unknown,
  limit = 3,
) {
  const next = record[key] ?? [];
  if (next.length >= limit) {
    return;
  }

  next.push(sampleEntity(sample));
  record[key] = next;
}

export function createDiagnostics(): Diagnostics {
  return {
    entityCounts: {},
    unsupportedCounts: {},
    unsupportedSamples: {},
    layerCounts: {},
    parseWarnings: [],
    renderWarnings: [],
  };
}

export function mergeDiagnostics(...diagnostics: Diagnostics[]): Diagnostics {
  const merged = createDiagnostics();

  for (const diagnostic of diagnostics) {
    for (const [key, count] of Object.entries(diagnostic.entityCounts)) {
      merged.entityCounts[key] = (merged.entityCounts[key] ?? 0) + count;
    }

    for (const [key, count] of Object.entries(diagnostic.unsupportedCounts)) {
      merged.unsupportedCounts[key] = (merged.unsupportedCounts[key] ?? 0) + count;
    }

    for (const [key, count] of Object.entries(diagnostic.layerCounts)) {
      merged.layerCounts[key] = (merged.layerCounts[key] ?? 0) + count;
    }

    for (const [key, samples] of Object.entries(diagnostic.unsupportedSamples)) {
      for (const sample of samples) {
        pushSample(merged.unsupportedSamples, key, sample);
      }
    }

    merged.parseWarnings.push(...diagnostic.parseWarnings);
    merged.renderWarnings.push(...diagnostic.renderWarnings);
  }

  return merged;
}

export function buildEntityInventory(entities: DwgEntity[]): EntityInventory {
  const entityCounts: Record<string, number> = {};
  const layerNames = new Set<string>();
  const samplesByType: Record<string, unknown[]> = {};

  for (const entity of entities) {
    incrementCount(entityCounts, entity.type);
    layerNames.add(entity.layer);
    pushSample(samplesByType, entity.type, entity, 5);
  }

  const sortedTypes = Object.entries(entityCounts)
    .sort((left, right) => right[1] - left[1])
    .map(([type, count]) => ({ type, count }));

  return {
    entitiesInspected: entities.length,
    entityCounts: sortedTypes,
    layerNames: Array.from(layerNames).sort((left, right) => left.localeCompare(right)),
    topEntityTypes: sortedTypes.slice(0, 5).map((entry) => entry.type),
    samplesByType,
  };
}
