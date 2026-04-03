import type { Scene, SceneObject } from "./types";

export function filterSceneObjects(
  scene: Scene,
  visibleLayerNames: string[],
  options?: {
    hiddenBlockNames?: string[];
    isolatedBlockNames?: string[] | null;
  },
): SceneObject[] {
  const allowed = new Set(visibleLayerNames);
  const hiddenBlocks = new Set(options?.hiddenBlockNames ?? []);
  const isolatedBlocks = options?.isolatedBlockNames
    ? new Set(options.isolatedBlockNames)
    : null;

  return scene.objects.filter((object) => {
    if (!object.layer) {
      return isolatedBlocks == null;
    }

    if (!allowed.has(object.layer)) {
      return false;
    }

    if (object.instanceBlockName && hiddenBlocks.has(object.instanceBlockName)) {
      return false;
    }

    if (isolatedBlocks) {
      return !!object.instanceBlockName && isolatedBlocks.has(object.instanceBlockName);
    }

    return true;
  });
}
