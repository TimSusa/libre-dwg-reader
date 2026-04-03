import type { DocumentModel, SceneObject } from "../cad/types";

export function navigatorTargetNodeId(targetId: string) {
  return `target:${targetId}`;
}

export function navigatorCurrentSelectionNodeId(handle: string) {
  return `current-selection:${handle}`;
}

export function navigatorViewportNodeId(targetId: string, handle: string) {
  return `viewport:${targetId}:${handle}`;
}

export function navigatorBlockSectionNodeId(blockName: string) {
  return `block:${blockName}`;
}

export function navigatorBlockInstanceNodeId(
  blockName: string,
  targetId: string,
  handle: string,
) {
  return `block-instance:${blockName}:${targetId}:${handle}`;
}

export function navigatorExtractedNodeId(kind: string, handle: string) {
  return `extracted:${kind}:${handle}`;
}

export function resolveNavigatorNodeIdForHandle(
  document: DocumentModel | null,
  handle: string | null | undefined,
  preferredTargetId?: string | null,
) {
  if (!document || !handle) {
    return null;
  }

  for (const layout of document.layouts) {
    if (layout.viewports.some((viewport) => viewport.id === handle)) {
      return navigatorViewportNodeId(layout.targetId, handle);
    }
  }

  for (const block of document.blockCatalog) {
    const preferredInstance =
      block.instances.find(
        (instance) =>
          instance.id === handle &&
          (!preferredTargetId || instance.layoutId === preferredTargetId),
      ) ?? block.instances.find((instance) => instance.id === handle);

    if (preferredInstance) {
      return navigatorBlockInstanceNodeId(
        block.name,
        preferredInstance.layoutId,
        preferredInstance.id,
      );
    }
  }

  if (document.features.titleBlocks.some((entry) => entry.id === handle)) {
    return navigatorExtractedNodeId("title-block", handle);
  }

  if (
    [...document.features.bomTables, ...document.features.materialTables].some(
      (entry) => (entry.sourceHandle ?? entry.id) === handle,
    )
  ) {
    return navigatorExtractedNodeId("table", handle);
  }

  if (document.features.surfaceParameters.some((entry) => entry.id === handle)) {
    return navigatorExtractedNodeId("surface", handle);
  }

  if (document.features.annotations.some((entry) => entry.sourceHandle === handle)) {
    return navigatorExtractedNodeId("annotation", handle);
  }

  return navigatorCurrentSelectionNodeId(handle);
}

export function resolveNavigatorNodeIdForObject(
  document: DocumentModel | null,
  object: SceneObject | null,
  activeTargetId: string,
) {
  if (!object) {
    return null;
  }

  const handle = object.sourceHandle ?? object.id;
  if (!handle) {
    return null;
  }

  if (object.instanceBlockName) {
    const block = document?.blockCatalog.find(
      (entry) =>
        entry.name === object.instanceBlockName &&
        entry.instances.some(
          (instance) =>
            instance.id === handle &&
            (instance.layoutId === activeTargetId || instance.layoutId === "model"),
        ),
    );

    if (block) {
      const instance =
        block.instances.find(
          (entry) => entry.id === handle && entry.layoutId === activeTargetId,
        ) ?? block.instances.find((entry) => entry.id === handle);
      if (instance) {
        return navigatorBlockInstanceNodeId(block.name, instance.layoutId, instance.id);
      }
    }
  }

  return resolveNavigatorNodeIdForHandle(document, handle, activeTargetId);
}
