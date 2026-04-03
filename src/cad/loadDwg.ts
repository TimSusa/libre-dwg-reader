import type { DwgDatabase } from "@mlightcad/libredwg-web";
import { buildEntityInventory, createDiagnostics, incrementCount } from "./inventory";
import { getLibreDwg, readDwgData } from "./libredwg";
import type { Diagnostics, EntityInventory } from "./types";

export async function loadDwg(
  file: File,
): Promise<{ db: DwgDatabase; inventory: EntityInventory; diagnostics: Diagnostics }> {
  const libredwg = await getLibreDwg();
  const diagnostics = createDiagnostics();
  const buffer = await file.arrayBuffer();
  let dwgPointer: number | undefined;

  try {
    const readResult = readDwgData(libredwg, buffer);
    dwgPointer = readResult.data;
    if (dwgPointer == null) {
      throw new Error("libredwg did not return a DWG pointer for the selected file.");
    }

    const { database, stats } = libredwg.convertEx(dwgPointer);
    const inventory = buildEntityInventory(database.entities);

    diagnostics.entityCounts = Object.fromEntries(
      inventory.entityCounts.map((entry) => [entry.type, entry.count]),
    );

    for (const entity of database.entities) {
      incrementCount(diagnostics.layerCounts, entity.layer);
    }

    if (stats.unknownEntityCount > 0) {
      diagnostics.parseWarnings.push(
        `libredwg reported ${stats.unknownEntityCount} unknown entities during conversion.`,
      );
    }

    if (readResult.error !== 0) {
      diagnostics.parseWarnings.push(`Open dwg file with error code: ${readResult.error}`);
    }

    return { db: database, inventory, diagnostics };
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Failed to load DWG "${file.name}": ${error.message}`);
    }

    throw new Error(`Failed to load DWG "${file.name}".`);
  } finally {
    if (dwgPointer != null) {
      libredwg.dwg_free(dwgPointer);
    }
  }
}
