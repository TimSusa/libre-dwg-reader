import type { LayerStatePreset, SavedView } from "../cad/types";

interface ReaderPreferences {
  layerStates: LayerStatePreset[];
  savedViews: SavedView[];
}

function storageKey(documentId: string) {
  return `dwg-viewer:${documentId}:reader`;
}

export function loadReaderPreferences(documentId: string): ReaderPreferences {
  if (typeof window === "undefined") {
    return { layerStates: [], savedViews: [] };
  }

  try {
    const raw = window.localStorage.getItem(storageKey(documentId));
    if (!raw) {
      return { layerStates: [], savedViews: [] };
    }

    const parsed = JSON.parse(raw) as Partial<ReaderPreferences>;
    return {
      layerStates: parsed.layerStates ?? [],
      savedViews: parsed.savedViews ?? [],
    };
  } catch {
    return { layerStates: [], savedViews: [] };
  }
}

export function saveReaderPreferences(
  documentId: string,
  preferences: ReaderPreferences,
) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(storageKey(documentId), JSON.stringify(preferences));
  } catch {
    // Ignore local preference persistence failures, e.g. private browsing or storage quota.
  }
}
