import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { computeBounds, getObjectBounds } from "../cad/geometry/bounds";
import { buildDocumentModel } from "../cad/documentModel";
import { measurePointDistance, measureSceneObject } from "../cad/measure";
import { mergeDiagnostics } from "../cad/inventory";
import { loadDwg } from "../cad/loadDwg";
import type {
  BlockCatalogEntry,
  Bounds,
  Diagnostics,
  DocumentModel,
  EntityInventory,
  LayerStatePreset,
  MeasurePoint,
  SavedView,
  Scene,
  SceneLayer,
  SceneObject,
  ViewportSnapshot,
  ViewportState,
} from "../cad/types";
import { renderSceneSvg } from "../render/svg/renderSceneSvg";
import type { ViewerRequest } from "./Viewer";
import { BlockPanel } from "./BlockPanel";
import { DebugPanel } from "./DebugPanel";
import { FileLoader } from "./FileLoader";
import { LayerPanel } from "./LayerPanel";
import { MeasurePanel } from "./MeasurePanel";
import { NavigatorPanel } from "./NavigatorPanel";
import {
  resolveNavigatorNodeIdForHandle,
  resolveNavigatorNodeIdForObject,
} from "./navigatorNodeIds";
import { loadReaderPreferences, saveReaderPreferences } from "./persistence";
import { Viewer } from "./Viewer";
import { ViewerErrorBoundary } from "./ViewerErrorBoundary";
import { ViewPanel } from "./ViewPanel";

type SidebarTool = "navigator" | "layers" | "blocks" | "views" | "measure";
type NavigatorReferenceScope = "block-instance" | "viewport" | null;

interface FilterSnapshot {
  visibleLayerNames: string[];
  hiddenBlockNames: string[];
  isolatedBlockNames: string[] | null;
  targetId: string;
}

const DEFAULT_VIEWPORT: ViewportSnapshot = {
  zoom: 1,
  panX: 0,
  panY: 0,
  padding: 24,
};
const DEFAULT_SIDEBAR_WIDTH = 340;
const DEFAULT_DEBUG_WIDTH = 360;
const SIDEBAR_MIN_WIDTH = 280;
const DEBUG_MIN_WIDTH = 320;
const PANEL_RESIZER_WIDTH = 14;
const MIN_VIEWER_WIDTH = 420;
const DESKTOP_RESIZE_BREAKPOINT = 1220;

function downloadSvg(filename: string, content: string) {
  const blob = new Blob([content], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function createDocumentId(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function createClientId(prefix: string) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}:${crypto.randomUUID()}`;
  }

  return `${prefix}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`;
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

function estimateFocusSpan(bounds?: Bounds) {
  if (!bounds) {
    return 96;
  }

  return Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY, 24) * 1.25;
}

function snapshotsEqual(left?: ViewportSnapshot, right?: ViewportSnapshot) {
  if (!left || !right) {
    return false;
  }

  return (
    left.zoom === right.zoom &&
    left.panX === right.panX &&
    left.panY === right.panY &&
    left.padding === right.padding
  );
}

function haveSameMembers(left: string[], right: string[]) {
  if (left.length !== right.length) {
    return false;
  }

  const leftSet = new Set(left);
  if (leftSet.size !== right.length) {
    return false;
  }

  return right.every((value) => leftSet.has(value));
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function currentSceneForTarget(documentModel: DocumentModel | null, targetId: string) {
  if (!documentModel) {
    return null;
  }

  if (targetId === "model") {
    return documentModel.modelScene;
  }

  return documentModel.layouts.find((layout) => layout.targetId === targetId)?.scene ?? null;
}

function findBlockByName(blockCatalog: BlockCatalogEntry[], name: string) {
  return blockCatalog.find((block) => block.name === name) ?? null;
}

function getObjectCenter(object: SceneObject) {
  if (object.kind === "line") {
    return {
      x: (object.x1 + object.x2) / 2,
      y: (object.y1 + object.y2) / 2,
    };
  }

  if (object.kind === "polyline") {
    const bounds = object.points.reduce(
      (accumulator, [x, y]) => ({
        minX: Math.min(accumulator.minX, x),
        minY: Math.min(accumulator.minY, y),
        maxX: Math.max(accumulator.maxX, x),
        maxY: Math.max(accumulator.maxY, y),
      }),
      {
        minX: Number.POSITIVE_INFINITY,
        minY: Number.POSITIVE_INFINITY,
        maxX: Number.NEGATIVE_INFINITY,
        maxY: Number.NEGATIVE_INFINITY,
      },
    );

    return {
      x: (bounds.minX + bounds.maxX) / 2,
      y: (bounds.minY + bounds.maxY) / 2,
    };
  }

  if (object.kind === "circle" || object.kind === "arc") {
    return {
      x: object.cx,
      y: object.cy,
    };
  }

  if (object.kind === "point") {
    return {
      x: object.x,
      y: object.y,
    };
  }

  return {
    x: object.x,
    y: object.y,
  };
}

function getObjectSpan(object: SceneObject) {
  const bounds = getObjectBounds(object);
  if (!bounds) {
    return 12;
  }

  return Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY, 12);
}

function getObjectGroupBounds(objects: SceneObject[]) {
  return computeBounds(objects) ?? null;
}

export function App() {
  const [fileName, setFileName] = useState<string>("");
  const [inventory, setInventory] = useState<EntityInventory | null>(null);
  const [documentModel, setDocumentModel] = useState<DocumentModel | null>(null);
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTargetId, setActiveTargetId] = useState("model");
  const [activeTool, setActiveTool] = useState<SidebarTool>("navigator");
  const [debugTab, setDebugTab] = useState<"extracted" | "diagnostics">("extracted");
  const [visibleLayerNames, setVisibleLayerNames] = useState<string[]>([]);
  const [hiddenBlockNames, setHiddenBlockNames] = useState<string[]>([]);
  const [isolatedBlockNames, setIsolatedBlockNames] = useState<string[] | null>(null);
  const [layerSearch, setLayerSearch] = useState("");
  const [blockSearch, setBlockSearch] = useState("");
  const [viewNameDraft, setViewNameDraft] = useState("");
  const [layerStateName, setLayerStateName] = useState("");
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [layerStates, setLayerStates] = useState<LayerStatePreset[]>([]);
  const [displayUnitCode, setDisplayUnitCode] = useState(0);
  const [selectedObject, setSelectedObject] = useState<SceneObject | null>(null);
  const [activeReferenceHandle, setActiveReferenceHandle] = useState<string | null>(null);
  const [activeReferenceScope, setActiveReferenceScope] = useState<NavigatorReferenceScope>(null);
  const [activeNavigatorNodeId, setActiveNavigatorNodeId] = useState<string | null>(null);
  const [activeSelectionKey, setActiveSelectionKey] = useState<string | null>(null);
  const [navigatorRevealNonce, setNavigatorRevealNonce] = useState(0);
  const [measureMode, setMeasureMode] = useState<"inspect" | "pointDistance">("inspect");
  const [measurePoints, setMeasurePoints] = useState<MeasurePoint[]>([]);
  const [viewRequest, setViewRequest] = useState<ViewerRequest | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
  const [debugWidth, setDebugWidth] = useState(DEFAULT_DEBUG_WIDTH);
  const [activeResizer, setActiveResizer] = useState<"sidebar" | "debug" | null>(null);

  const shellRef = useRef<HTMLElement | null>(null);
  const layerInputRef = useRef<HTMLInputElement | null>(null);
  const blockInputRef = useRef<HTMLInputElement | null>(null);
  const viewInputRef = useRef<HTMLInputElement | null>(null);
  const measureInputRef = useRef<HTMLSelectElement | null>(null);
  const currentViewsRef = useRef<Record<string, ViewportSnapshot>>({});
  const lastCommittedViewRef = useRef<{ targetId: string; viewport: ViewportSnapshot } | null>(
    null,
  );
  const previousCommittedViewRef = useRef<{ targetId: string; viewport: ViewportSnapshot } | null>(
    null,
  );
  const pendingTargetRequestRef = useRef<Omit<ViewerRequest, "nonce"> | null>(null);
  const shortcutBufferRef = useRef("");
  const shortcutTimerRef = useRef<number | null>(null);
  const requestNonceRef = useRef(1);
  const layerSoloRestoreRef = useRef<FilterSnapshot | null>(null);
  const blockSoloRestoreRef = useRef<FilterSnapshot | null>(null);
  const resizeStateRef = useRef<{
    side: "sidebar" | "debug";
    startX: number;
    shellWidth: number;
    sidebarWidth: number;
    debugWidth: number;
  } | null>(null);

  const activeScene = useMemo(
    () => currentSceneForTarget(documentModel, activeTargetId),
    [documentModel, activeTargetId],
  );
  const activeLayout = useMemo(
    () => documentModel?.layouts.find((layout) => layout.targetId === activeTargetId) ?? null,
    [documentModel, activeTargetId],
  );
  const documentLayers = documentModel?.layers ?? [];
  const defaultVisibleLayerNames = useMemo(() => {
    if (documentLayers.length === 0) {
      return [];
    }

    const defaults = documentLayers.filter((layer) => layer.visible).map((layer) => layer.name);
    return defaults.length > 0 ? defaults : documentLayers.map((layer) => layer.name);
  }, [documentLayers]);
  const displayedMeasurePoints = useMemo(
    () => measurePoints.filter((point) => point.targetId === activeTargetId),
    [measurePoints, activeTargetId],
  );
  const selectedObjectIds = useMemo(() => {
    if (activeReferenceHandle && activeScene) {
      const matching = activeScene.objects
        .filter((object) => object.sourceHandle === activeReferenceHandle)
        .map((object) => object.id);
      if (matching.length > 0) {
        return matching;
      }
    }

    return selectedObject ? [selectedObject.id] : [];
  }, [activeReferenceHandle, activeScene, selectedObject]);
  const objectMeasure = useMemo(() => {
    if (!documentModel) {
      return null;
    }

    return measureSceneObject(selectedObject, documentModel.units, displayUnitCode);
  }, [documentModel, selectedObject, displayUnitCode]);
  const pointMeasure = useMemo(() => {
    if (!documentModel) {
      return null;
    }

    return measurePointDistance(
      displayedMeasurePoints[0] ?? null,
      displayedMeasurePoints[1] ?? null,
      documentModel.units,
      displayUnitCode,
    );
  }, [documentModel, displayUnitCode, displayedMeasurePoints]);
  const blockRenderStats = useMemo(() => {
    if (!documentModel) {
      return {} as Record<
        string,
        {
          objectCount: number;
          firstTargetId: string;
          firstSourceHandle?: string;
          layers: string[];
          targetIds: string[];
        }
      >;
    }

    const stats: Record<
      string,
      {
        objectCount: number;
        firstTargetId: string;
        firstSourceHandle?: string;
        layers: string[];
        targetIds: string[];
      }
    > = {};

    const visitScene = (targetId: string, scene: Scene) => {
      for (const object of scene.objects) {
        if (!object.instanceBlockName) {
          continue;
        }

        const current = stats[object.instanceBlockName];
        if (!current) {
          stats[object.instanceBlockName] = {
            objectCount: 1,
            firstTargetId: targetId,
            firstSourceHandle: object.sourceHandle,
            layers: object.layer ? [object.layer] : [],
            targetIds: [targetId],
          };
          continue;
        }

        current.objectCount += 1;
        current.firstSourceHandle ??= object.sourceHandle;
        if (object.layer && !current.layers.includes(object.layer)) {
          current.layers.push(object.layer);
        }
        if (!current.targetIds.includes(targetId)) {
          current.targetIds.push(targetId);
        }
      }
    };

    visitScene("model", documentModel.modelScene);
    for (const layout of documentModel.layouts) {
      visitScene(layout.targetId, layout.scene);
    }

    return stats;
  }, [documentModel]);
  const activeLayerSoloName =
    layerSoloRestoreRef.current && visibleLayerNames.length === 1 ? visibleLayerNames[0] : null;
  const activeBlockSoloName =
    blockSoloRestoreRef.current && isolatedBlockNames?.length === 1 ? isolatedBlockNames[0] : null;
  const hasLayerFilter =
    defaultVisibleLayerNames.length > 0 &&
    !haveSameMembers(visibleLayerNames, defaultVisibleLayerNames);
  const hasHiddenBlocks = hiddenBlockNames.length > 0;
  const hasBlockIsolation = (isolatedBlockNames?.length ?? 0) > 0;
  const hasActiveFilters = hasLayerFilter || hasHiddenBlocks || hasBlockIsolation;
  const visibleLayerFilterLabel =
    hasLayerFilter && !activeLayerSoloName
      ? `Visible layers: ${visibleLayerNames.length}/${documentLayers.length}`
      : null;
  const hiddenBlocksLabel = hasHiddenBlocks ? `Hidden blocks: ${hiddenBlockNames.length}` : null;
  const shellStyle = useMemo(
    () =>
      ({
        "--sidebar-width": `${sidebarWidth}px`,
        "--debug-width": `${debugWidth}px`,
        "--panel-resizer-width": `${PANEL_RESIZER_WIDTH}px`,
      }) as CSSProperties,
    [debugWidth, sidebarWidth],
  );
  const navigatorSelectionContext = useMemo(() => {
    if (!documentModel || !activeReferenceHandle) {
      return null;
    }

    const targets = [
      {
        targetId: "model",
        targetLabel: "Model space",
        scene: documentModel.modelScene,
      },
      ...documentModel.layouts.map((layout) => ({
        targetId: layout.targetId,
        targetLabel: layout.name,
        scene: layout.scene,
      })),
    ];
    const targetMatch = targets.find((target) =>
      target.scene.objects.some(
        (object) => object.sourceHandle === activeReferenceHandle || object.id === activeReferenceHandle,
      ),
    );
    const matchingObjects =
      targetMatch?.scene.objects.filter(
        (object) => object.sourceHandle === activeReferenceHandle || object.id === activeReferenceHandle,
      ) ?? [];
    const referenceObject =
      (selectedObject &&
        (selectedObject.sourceHandle === activeReferenceHandle || selectedObject.id === activeReferenceHandle)
        ? selectedObject
        : null) ?? matchingObjects[0] ??
      null;
    const targetId = targetMatch?.targetId ?? activeTargetId;
    const targetLabel =
      targetMatch?.targetLabel ??
      (targetId === "model"
        ? "Model space"
        : documentModel.layouts.find((layout) => layout.targetId === targetId)?.name ?? targetId);
    const blockEntry = documentModel.blockCatalog.find((block) =>
      block.instances.some((instance) => instance.id === activeReferenceHandle),
    );
    const blockInstance = blockEntry?.instances.find((instance) => instance.id === activeReferenceHandle) ?? null;
    const annotation =
      documentModel.features.annotations.find(
        (entry) => entry.sourceHandle === activeReferenceHandle || entry.id === activeReferenceHandle,
      ) ?? null;
    const dimension =
      documentModel.features.dimensions.find((entry) => entry.id === activeReferenceHandle) ?? null;
    const titleBlock =
      documentModel.features.titleBlocks.find((entry) => entry.id === activeReferenceHandle) ?? null;
    const table =
      [...documentModel.features.bomTables, ...documentModel.features.materialTables].find(
        (entry) => entry.sourceHandle === activeReferenceHandle || entry.id === activeReferenceHandle,
      ) ?? null;
    const section =
      documentModel.features.sections.find((entry) => entry.id === activeReferenceHandle) ?? null;
    const surfaceParameter =
      documentModel.features.surfaceParameters.find((entry) => entry.id === activeReferenceHandle) ?? null;
    const notes = [
      dimension?.text ? `Dimension · ${dimension.text}` : null,
      dimension?.measurement != null ? `Measurement · ${dimension.measurement.toFixed(3)}` : null,
      annotation?.text ? `Annotation · ${annotation.text}` : null,
      table?.title ? `Table · ${table.title}` : null,
      surfaceParameter?.value ? `Surface · ${surfaceParameter.value}` : null,
      section?.name ? `Section · ${section.name}` : null,
    ].filter((entry): entry is string => !!entry);

    return {
      handle: activeReferenceHandle,
      sourceType:
        dimension?.kind ||
        annotation?.sourceType ||
        referenceObject?.sourceEntityType ||
        section?.sourceType ||
        table?.sourceType ||
        "REFERENCE",
      objectKind: referenceObject?.kind,
      targetId,
      targetLabel,
      layer:
        referenceObject?.layer ??
        blockInstance?.layer ??
        dimension?.layer ??
        annotation?.layer ??
        titleBlock?.layer ??
        section?.layer,
      blockName:
        referenceObject?.instanceBlockName ??
        blockEntry?.name ??
        dimension?.blockName ??
        annotation?.blockName ??
        titleBlock?.name ??
        surfaceParameter?.blockName,
      notes,
    };
  }, [activeReferenceHandle, activeTargetId, documentModel, selectedObject]);

  function sceneHasLayerObjects(scene: Scene | null, name: string) {
    return !!scene?.objects.some((object) => object.layer === name);
  }

  function findFirstTargetForLayer(name: string) {
    if (sceneHasLayerObjects(documentModel?.modelScene ?? null, name)) {
      return "model";
    }

    return (
      documentModel?.layouts.find((layout) => sceneHasLayerObjects(layout.scene, name))?.targetId ??
      null
    );
  }

  function queueViewRequest(next: Omit<ViewerRequest, "nonce">) {
    setViewRequest({
      nonce: requestNonceRef.current,
      ...next,
    });
    requestNonceRef.current += 1;
  }

  function navigateToTarget(targetId: string, request?: Omit<ViewerRequest, "nonce">) {
    if (targetId === activeTargetId) {
      if (request) {
        queueViewRequest(request);
      }
      return;
    }

    pendingTargetRequestRef.current = request ?? null;
    setActiveTargetId(targetId);
  }

  function snapshotFilters(): FilterSnapshot {
    return {
      visibleLayerNames: [...visibleLayerNames],
      hiddenBlockNames: [...hiddenBlockNames],
      isolatedBlockNames: isolatedBlockNames ? [...isolatedBlockNames] : null,
      targetId: activeTargetId,
    };
  }

  function restoreFilters(snapshot: FilterSnapshot) {
    setVisibleLayerNames(snapshot.visibleLayerNames);
    setHiddenBlockNames(snapshot.hiddenBlockNames);
    setIsolatedBlockNames(snapshot.isolatedBlockNames);
    if (snapshot.targetId !== activeTargetId) {
      navigateToTarget(snapshot.targetId);
    }
  }

  function revealObjectsForFocus(objects: SceneObject[]) {
    const layers = Array.from(
      new Set(objects.map((object) => object.layer).filter((layer): layer is string => !!layer)),
    );
    const blockNames = Array.from(
      new Set(
        objects
          .map((object) => object.instanceBlockName)
          .filter((blockName): blockName is string => !!blockName),
      ),
    );

    if (layers.length > 0) {
      setVisibleLayerNames((current) =>
        Array.from(new Set([...current, ...layers])).sort((left, right) =>
          left.localeCompare(right),
        ),
      );
    }

    if (blockNames.length > 0) {
      setHiddenBlockNames((current) => current.filter((name) => !blockNames.includes(name)));
    }

    setIsolatedBlockNames((current) => {
      if (!current) {
        return current;
      }

      if (blockNames.length === 0) {
        return null;
      }

      return blockNames.some((name) => current.includes(name)) ? current : null;
    });
  }

  function focusSceneObject(targetId: string, object: SceneObject) {
    const center = getObjectCenter(object);
    const nodeId = resolveNavigatorNodeIdForObject(documentModel, object, targetId);
    setActiveReferenceHandle(object.sourceHandle ?? object.id);
    setActiveReferenceScope(null);
    setActiveNavigatorNodeId(nodeId);
    setActiveSelectionKey(nodeId ?? `preview:${object.sourceHandle ?? object.id}`);
    setNavigatorRevealNonce((current) => current + 1);
    revealObjectsForFocus([object]);
    navigateToTarget(targetId, {
      type: "focus",
      targetId,
      centerX: center.x,
      centerY: center.y,
      span: getObjectSpan(object),
    });
  }

  function focusSceneObjects(
    targetId: string,
    objects: SceneObject[],
    referenceHandle: string,
    options?: {
      nodeId?: string | null;
      selectionKey?: string | null;
    },
  ) {
    if (objects.length === 0) {
      return;
    }

    const bounds = getObjectGroupBounds(objects);
    if (!bounds) {
      focusSceneObject(targetId, objects[0]);
      return;
    }

    revealObjectsForFocus(objects);
    setActiveReferenceHandle(referenceHandle);
    setActiveReferenceScope(null);
    const nodeId =
      options?.nodeId ?? resolveNavigatorNodeIdForHandle(documentModel, referenceHandle, targetId);
    setActiveNavigatorNodeId(nodeId);
    setActiveSelectionKey(options?.selectionKey ?? nodeId ?? `handle:${referenceHandle}`);
    setNavigatorRevealNonce((current) => current + 1);
    navigateToTarget(targetId, {
      type: "focus",
      targetId,
      centerX: (bounds.minX + bounds.maxX) / 2,
      centerY: (bounds.minY + bounds.maxY) / 2,
      span: Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY, 16) * 1.2,
    });
  }

  function focusHandle(
    handle: string,
    preferredTargetId?: string,
    options?: {
      nodeId?: string | null;
      selectionKey?: string | null;
      scope?: NavigatorReferenceScope;
    },
  ) {
    if (!documentModel) {
      return;
    }

    const orderedTargets = [
      preferredTargetId,
      activeTargetId,
      "model",
      ...documentModel.layouts.map((layout) => layout.targetId),
    ].filter((value, index, array): value is string => !!value && array.indexOf(value) === index);

    for (const targetId of orderedTargets) {
      const scene = currentSceneForTarget(documentModel, targetId);
      const objects =
        scene?.objects.filter(
          (entry) => entry.sourceHandle === handle || entry.id === handle,
        ) ?? [];
      if (objects.length > 0) {
        focusSceneObjects(targetId, objects, handle, options);
        return;
      }

      const layout = documentModel.layouts.find((entry) => entry.targetId === targetId);
      const viewport = layout?.viewports.find((entry) => entry.id === handle);
      if (viewport) {
        setActiveReferenceHandle(handle);
        setActiveReferenceScope(options?.scope ?? "viewport");
        setActiveNavigatorNodeId(
          options?.nodeId ?? resolveNavigatorNodeIdForHandle(documentModel, handle, targetId),
        );
        setActiveSelectionKey(
          options?.selectionKey ??
          options?.nodeId ??
          resolveNavigatorNodeIdForHandle(documentModel, handle, targetId) ??
          `handle:${handle}`,
        );
        setNavigatorRevealNonce((current) => current + 1);
        navigateToTarget(targetId, {
          type: "focus",
          targetId,
          centerX: viewport.centerX,
          centerY: viewport.centerY,
          span: Math.max(viewport.width, viewport.height, 24) * 1.15,
        });
        return;
      }
    }

    for (const block of documentModel.blockCatalog) {
      const instance = block.instances.find((entry) => entry.id === handle);
      if (!instance) {
        continue;
      }

      setActiveReferenceHandle(handle);
      setActiveReferenceScope(options?.scope ?? "block-instance");
      setActiveNavigatorNodeId(
        options?.nodeId ??
        resolveNavigatorNodeIdForHandle(documentModel, handle, instance.layoutId),
      );
      setActiveSelectionKey(
        options?.selectionKey ??
        options?.nodeId ??
        resolveNavigatorNodeIdForHandle(documentModel, handle, instance.layoutId) ??
        `handle:${handle}`,
      );
      setNavigatorRevealNonce((current) => current + 1);
      navigateToTarget(instance.layoutId, {
        type: "focus",
        targetId: instance.layoutId,
        centerX: instance.x,
        centerY: instance.y,
        span: estimateFocusSpan(block.bounds),
      });
      return;
    }
  }

  async function handleFile(file: File) {
    setLoading(true);
    setError(null);

    try {
      const loaded = await loadDwg(file);
      const built = buildDocumentModel(loaded.db, {
        id: createDocumentId(file),
        name: file.name,
      });
      const merged = mergeDiagnostics(loaded.diagnostics, built.diagnostics);
      const preferences = loadReaderPreferences(built.document.id);

      currentViewsRef.current = {};
      previousCommittedViewRef.current = null;
      lastCommittedViewRef.current = null;
      layerSoloRestoreRef.current = null;
      blockSoloRestoreRef.current = null;

      setFileName(file.name);
      setInventory(loaded.inventory);
      setDocumentModel(built.document);
      setDiagnostics(merged);
      setVisibleLayerNames(
        built.document.layers.filter((layer) => layer.visible).map((layer) => layer.name),
      );
      setHiddenBlockNames([]);
      setIsolatedBlockNames(null);
      setActiveTargetId("model");
      setActiveTool("navigator");
      setDebugTab("extracted");
      setLayerSearch("");
      setBlockSearch("");
      setViewNameDraft("");
      setLayerStateName("");
      setSavedViews(preferences.savedViews);
      setLayerStates(preferences.layerStates);
      setDisplayUnitCode(built.document.units.native.code);
      setSelectedObject(null);
      setActiveReferenceHandle(null);
      setActiveReferenceScope(null);
      setActiveNavigatorNodeId(null);
      setActiveSelectionKey(null);
      setNavigatorRevealNonce(0);
      setMeasureMode("inspect");
      setMeasurePoints([]);
      setViewRequest(null);
    } catch (nextError) {
      if (nextError instanceof Error) {
        setError(nextError.message);
      } else {
        setError("Failed to load the selected DWG.");
      }
    } finally {
      setLoading(false);
    }
  }

  function handleToggleLayer(name: string) {
    layerSoloRestoreRef.current = null;
    setVisibleLayerNames((current) =>
      current.includes(name)
        ? current.filter((layerName) => layerName !== name)
        : [...current, name],
    );
  }

  function handleShowOnlyLayer(name: string) {
    const isSameSolo =
      layerSoloRestoreRef.current != null &&
      visibleLayerNames.length === 1 &&
      visibleLayerNames[0] === name;

    if (isSameSolo && layerSoloRestoreRef.current) {
      const snapshot = layerSoloRestoreRef.current;
      layerSoloRestoreRef.current = null;
      restoreFilters(snapshot);
      return;
    }

    if (!layerSoloRestoreRef.current) {
      layerSoloRestoreRef.current = snapshotFilters();
    }

    blockSoloRestoreRef.current = null;
    setIsolatedBlockNames(null);
    if (!sceneHasLayerObjects(activeScene, name)) {
      const targetId = findFirstTargetForLayer(name);
      if (targetId && targetId !== activeTargetId) {
        navigateToTarget(targetId);
      }
    }
    setVisibleLayerNames([name]);
  }

  function handleShowAllLayers() {
    if (layerSoloRestoreRef.current) {
      const snapshot = layerSoloRestoreRef.current;
      layerSoloRestoreRef.current = null;
      restoreFilters(snapshot);
      return;
    }
    setVisibleLayerNames(documentLayers.map((layer) => layer.name));
  }

  function handleClearFilters() {
    layerSoloRestoreRef.current = null;
    blockSoloRestoreRef.current = null;
    setVisibleLayerNames(defaultVisibleLayerNames);
    setHiddenBlockNames([]);
    setIsolatedBlockNames(null);
  }

  function handleToggleHiddenBlock(name: string) {
    const isHidingSoloBlock =
      blockSoloRestoreRef.current != null &&
      isolatedBlockNames?.length === 1 &&
      isolatedBlockNames[0] === name &&
      !hiddenBlockNames.includes(name);

    if (isHidingSoloBlock && blockSoloRestoreRef.current) {
      const snapshot = blockSoloRestoreRef.current;
      blockSoloRestoreRef.current = null;
      restoreFilters(snapshot);
      setHiddenBlockNames((current) =>
        current.includes(name) ? current : [...current, name],
      );
      return;
    }

    setHiddenBlockNames((current) =>
      current.includes(name)
        ? current.filter((entry) => entry !== name)
        : [...current, name],
    );
    setIsolatedBlockNames((current) => {
      if (!current?.includes(name)) {
        return current;
      }

      const next = current.filter((entry) => entry !== name);
      return next.length > 0 ? next : null;
    });
  }

  function handleIsolateBlock(name: string) {
    const renderStat = blockRenderStats[name];
    if (!blockSoloRestoreRef.current) {
      blockSoloRestoreRef.current = snapshotFilters();
    }
    layerSoloRestoreRef.current = null;
    setHiddenBlockNames((current) => current.filter((entry) => entry !== name));
    setIsolatedBlockNames([name]);
    if (renderStat?.layers.length) {
      setVisibleLayerNames(renderStat.layers.slice().sort((left, right) => left.localeCompare(right)));
    }
    if (renderStat?.firstTargetId && renderStat.firstTargetId !== activeTargetId) {
      navigateToTarget(renderStat.firstTargetId);
    }
  }

  function handleClearBlockIsolation() {
    if (blockSoloRestoreRef.current) {
      const snapshot = blockSoloRestoreRef.current;
      blockSoloRestoreRef.current = null;
      restoreFilters(snapshot);
      return;
    }

    setIsolatedBlockNames(null);
  }

  function handleJumpToBlock(name: string) {
    const renderStat = blockRenderStats[name];
    if (renderStat?.firstSourceHandle) {
      setActiveTool("blocks");
      focusHandle(renderStat.firstSourceHandle, renderStat.firstTargetId);
      return;
    }

    const block = findBlockByName(documentModel?.blockCatalog ?? [], name);
    const instance = block?.instances[0];
    if (!instance) {
      return;
    }

    setActiveTool("blocks");
    focusHandle(instance.id, instance.layoutId);
  }

  function handleSaveLayerState() {
    const name = layerStateName.trim();
    if (!name) {
      return;
    }

    setLayerStates((current) => [
      ...current.filter((preset) => preset.name !== name),
      {
        id: createClientId("layer-state"),
        name,
        visibleLayerNames,
      },
    ]);
    setLayerStateName("");
  }

  function handleApplyLayerState(id: string) {
    const preset = layerStates.find((entry) => entry.id === id);
    if (!preset) {
      return;
    }

    setActiveTool("layers");
    setVisibleLayerNames(preset.visibleLayerNames);
  }

  function handleDeleteLayerState(id: string) {
    setLayerStates((current) => current.filter((preset) => preset.id !== id));
  }

  function currentViewportSnapshot(targetId: string) {
    return currentViewsRef.current[targetId] ?? DEFAULT_VIEWPORT;
  }

  function handleSaveCurrentView() {
    const name = viewNameDraft.trim();
    if (!name) {
      return;
    }

    setSavedViews((current) => [
      ...current,
      {
        id: createClientId("saved-view"),
        name,
        targetId: activeTargetId,
        viewport: currentViewportSnapshot(activeTargetId),
      },
    ]);
    setViewNameDraft("");
  }

  function handleApplySavedView(id: string) {
    const savedView = savedViews.find((entry) => entry.id === id);
    if (!savedView) {
      return;
    }

    setActiveTool("views");
    navigateToTarget(savedView.targetId, {
      type: "apply",
      targetId: savedView.targetId,
      snapshot: savedView.viewport,
    });
  }

  function handleUpdateSavedView(id: string) {
    setSavedViews((current) =>
      current.map((entry) =>
        entry.id === id
          ? {
            ...entry,
            targetId: activeTargetId,
            viewport: currentViewportSnapshot(activeTargetId),
          }
          : entry,
      ),
    );
  }

  function handleDeleteSavedView(id: string) {
    setSavedViews((current) => current.filter((entry) => entry.id !== id));
  }

  function handleBackToLastView() {
    const previous = previousCommittedViewRef.current;
    if (!previous) {
      return;
    }

    setActiveTool("views");
    navigateToTarget(previous.targetId, {
      type: "apply",
      targetId: previous.targetId,
      snapshot: previous.viewport,
    });
  }

  function handleExportSvg() {
    if (!activeScene) {
      return;
    }

    const viewport: ViewportState = {
      ...DEFAULT_VIEWPORT,
      visibleLayerNames,
    };

    const suffix = activeTargetId === "model" ? "model" : activeTargetId.replace(/^layout:/, "layout-");
    downloadSvg(
      `${fileName.replace(/\.[^.]+$/, "") || "dwg-scene"}-${suffix}.svg`,
      renderSceneSvg(activeScene, viewport, {
        hiddenBlockNames,
        isolatedBlockNames,
      }),
    );
  }

  function handleViewportChange(snapshot: ViewportSnapshot, targetId: string) {
    currentViewsRef.current[targetId] = snapshot;
  }

  function handleViewportCommit(snapshot: ViewportSnapshot, targetId: string) {
    currentViewsRef.current[targetId] = snapshot;

    if (
      lastCommittedViewRef.current &&
      lastCommittedViewRef.current.targetId === targetId &&
      snapshotsEqual(lastCommittedViewRef.current.viewport, snapshot)
    ) {
      return;
    }

    previousCommittedViewRef.current = lastCommittedViewRef.current;
    lastCommittedViewRef.current = {
      targetId,
      viewport: snapshot,
    };
  }

  function handleObjectSelect(object: SceneObject | null) {
    const nodeId = object ? resolveNavigatorNodeIdForObject(documentModel, object, activeTargetId) : null;
    setSelectedObject(object);
    setActiveReferenceHandle(object?.sourceHandle ?? object?.id ?? null);
    setActiveReferenceScope(object?.instanceBlockName ? "block-instance" : null);
    setActiveNavigatorNodeId(nodeId);
    setActiveSelectionKey(nodeId ?? (object ? `preview:${object.sourceHandle ?? object.id}` : null));
    setNavigatorRevealNonce((current) => current + 1);
    if (object) {
      setActiveTool("navigator");
      setMeasureMode("inspect");
      setMeasurePoints([]);
    }
  }

  function handleCanvasPoint(point: MeasurePoint) {
    if (measureMode !== "pointDistance") {
      return;
    }

    setMeasurePoints((current) => {
      const scoped = current.filter((entry) => entry.targetId === point.targetId);
      if (scoped.length >= 2) {
        return [point];
      }

      if (scoped.length === 1) {
        return [scoped[0], point];
      }

      return [point];
    });
  }

  function handleMeasureModeChange(mode: "inspect" | "pointDistance") {
    setMeasureMode(mode);
    if (mode === "inspect") {
      setMeasurePoints([]);
      return;
    }

    setSelectedObject(null);
    setActiveReferenceHandle(null);
    setActiveReferenceScope(null);
    setActiveNavigatorNodeId(null);
    setActiveSelectionKey(null);
    setNavigatorRevealNonce((current) => current + 1);
  }

  function handleSelectTarget(targetId: string) {
    setActiveReferenceHandle(null);
    setActiveReferenceScope(null);
    setActiveNavigatorNodeId(null);
    setActiveSelectionKey(navigatorTargetNodeId(targetId));
    setNavigatorRevealNonce((current) => current + 1);
    navigateToTarget(targetId);
  }

  function handlePanelResizeStart(
    side: "sidebar" | "debug",
    event: React.PointerEvent<HTMLDivElement>,
  ) {
    if (window.innerWidth <= DESKTOP_RESIZE_BREAKPOINT || !shellRef.current) {
      return;
    }

    resizeStateRef.current = {
      side,
      startX: event.clientX,
      shellWidth: shellRef.current.getBoundingClientRect().width,
      sidebarWidth,
      debugWidth,
    };
    setActiveResizer(side);
    event.preventDefault();
  }

  useEffect(() => {
    if (!documentModel) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      saveReaderPreferences(documentModel.id, {
        savedViews,
        layerStates,
      });
    }, 150);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [documentModel, layerStates, savedViews]);

  useEffect(() => {
    if (!activeResizer) {
      return;
    }

    function stopResize() {
      resizeStateRef.current = null;
      setActiveResizer(null);
    }

    function handlePointerMove(event: PointerEvent) {
      const state = resizeStateRef.current;
      if (!state) {
        return;
      }

      const deltaX = event.clientX - state.startX;
      const availableSidebar =
        state.shellWidth - state.debugWidth - MIN_VIEWER_WIDTH - PANEL_RESIZER_WIDTH * 2;
      const availableDebug =
        state.shellWidth - state.sidebarWidth - MIN_VIEWER_WIDTH - PANEL_RESIZER_WIDTH * 2;

      if (state.side === "sidebar") {
        const maxSidebar = Math.max(SIDEBAR_MIN_WIDTH, availableSidebar);
        setSidebarWidth(clamp(state.sidebarWidth + deltaX, SIDEBAR_MIN_WIDTH, maxSidebar));
        return;
      }

      const maxDebug = Math.max(DEBUG_MIN_WIDTH, availableDebug);
      setDebugWidth(clamp(state.debugWidth - deltaX, DEBUG_MIN_WIDTH, maxDebug));
    }

    document.body.classList.add("app-resizing");
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResize);
    window.addEventListener("pointercancel", stopResize);

    return () => {
      document.body.classList.remove("app-resizing");
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResize);
      window.removeEventListener("pointercancel", stopResize);
    };
  }, [activeResizer]);

  useEffect(() => {
    if (!documentModel) {
      return;
    }

    const targetIds = new Set(["model", ...documentModel.layouts.map((layout) => layout.targetId)]);
    if (!targetIds.has(activeTargetId)) {
      setActiveTargetId("model");
    }
  }, [documentModel, activeTargetId]);

  useEffect(() => {
    if (!documentModel) {
      return;
    }

    const pendingRequest = pendingTargetRequestRef.current;
    pendingTargetRequestRef.current = null;

    if (pendingRequest && pendingRequest.targetId === activeTargetId) {
      queueViewRequest(pendingRequest);
    } else {
      const nextSnapshot = currentViewsRef.current[activeTargetId];
      queueViewRequest(
        nextSnapshot
          ? {
            type: "apply",
            targetId: activeTargetId,
            snapshot: nextSnapshot,
          }
          : {
            type: "reset",
            targetId: activeTargetId,
          },
      );
    }

    setSelectedObject(null);
    setMeasurePoints([]);
  }, [activeTargetId, documentModel?.id]);

  useEffect(() => {
    function focusActiveToolInput() {
      if (activeTool === "layers") {
        layerInputRef.current?.focus();
        return;
      }

      if (activeTool === "navigator") {
        return;
      }

      if (activeTool === "blocks") {
        blockInputRef.current?.focus();
        return;
      }

      if (activeTool === "views") {
        viewInputRef.current?.focus();
        return;
      }

      measureInputRef.current?.focus();
    }

    function clearShortcutBuffer() {
      shortcutBufferRef.current = "";
      if (shortcutTimerRef.current != null) {
        window.clearTimeout(shortcutTimerRef.current);
        shortcutTimerRef.current = null;
      }
    }

    function armShortcutTimeout() {
      if (shortcutTimerRef.current != null) {
        window.clearTimeout(shortcutTimerRef.current);
      }

      shortcutTimerRef.current = window.setTimeout(() => {
        shortcutBufferRef.current = "";
        shortcutTimerRef.current = null;
      }, 800);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Tab" && !event.shiftKey && !isEditableTarget(event.target)) {
        event.preventDefault();
        focusActiveToolInput();
        return;
      }

      if (isEditableTarget(event.target) || event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }

      if (!/^[a-z]$/i.test(event.key)) {
        clearShortcutBuffer();
        return;
      }

      shortcutBufferRef.current = `${shortcutBufferRef.current}${event.key.toLowerCase()}`.slice(-2);
      armShortcutTimeout();

      if (shortcutBufferRef.current === "ly") {
        event.preventDefault();
        setActiveTool("layers");
        clearShortcutBuffer();
        return;
      }

      if (shortcutBufferRef.current === "nv") {
        event.preventDefault();
        setActiveTool("navigator");
        clearShortcutBuffer();
        return;
      }

      if (shortcutBufferRef.current === "bl") {
        event.preventDefault();
        setActiveTool("blocks");
        clearShortcutBuffer();
        return;
      }

      if (shortcutBufferRef.current === "vw") {
        event.preventDefault();
        setActiveTool("views");
        clearShortcutBuffer();
        return;
      }

      if (shortcutBufferRef.current === "ms") {
        event.preventDefault();
        setActiveTool("measure");
        clearShortcutBuffer();
        return;
      }

      if (shortcutBufferRef.current === "di") {
        event.preventDefault();
        setDebugTab("diagnostics");
        clearShortcutBuffer();
        return;
      }

      if (shortcutBufferRef.current === "ft") {
        event.preventDefault();
        queueViewRequest({
          type: "reset",
          targetId: activeTargetId,
        });
        clearShortcutBuffer();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (shortcutTimerRef.current != null) {
        window.clearTimeout(shortcutTimerRef.current);
        shortcutTimerRef.current = null;
      }
    };
  }, [activeTool, activeTargetId]);

  const sidebarTools: Array<{ id: SidebarTool; label: string }> = [
    { id: "navigator", label: "Navigator" },
    { id: "layers", label: "Layers" },
    { id: "blocks", label: "Blocks" },
    { id: "views", label: "Views" },
    { id: "measure", label: "Measure" },
  ];

  const topNavItems = [

  ];

  const heroMetrics = [
    documentModel ? `${documentModel.modelScene.objects.length} scene objects` : "Browser-only",
    documentModel ? `${documentModel.layouts.length + 1} drawing targets` : "No upload",
    documentModel ? `${documentModel.blockCatalog.length} detected blocks` : "SVG preview",
  ];

  return (
    <div className="app-page">
      <header className="app-topbar">
        <div className="app-brand">
          <strong className="app-brand__title">Libre DWG Reader</strong>
        </div>

        <nav className="app-nav" aria-label="Primary navigation">
          {topNavItems.map((item) => (
            <button
              key={item.id}
              className={`app-nav__link ${item.active ? "app-nav__link--active" : ""}`}
              type="button"
              onClick={item.onClick}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="app-topbar__actions">
          {documentModel?.units ? (
            <span className="app-user-chip">{documentModel.units.native.label}</span>
          ) : null}
          {fileName ? <span className="app-user-chip app-user-chip--accent">{fileName}</span> : null}
        </div>
      </header>



      <main ref={shellRef} className="app-shell" style={shellStyle}>
        <section className="app-panel app-panel--sidebar">
          <header className="app-header panel-header">
            <p className="eyebrow">Workspace</p>
            <h2>Reader Controls</h2>
            <p className="lede">
              Navigate model and layouts, inspect extracted data, and keep references anchored to
              the visible geometry.
            </p>
          </header>

          <FileLoader
            loading={loading}
            error={error}
            fileName={fileName}
            onSelectFile={handleFile}
            onExportSvg={activeScene ? handleExportSvg : undefined}
          />

          <div className="tab-row tab-row--sidebar" role="tablist" aria-label="Reader panels">
            {sidebarTools.map((tool) => (
              <button
                key={tool.id}
                className={`tab-button ${activeTool === tool.id ? "tab-button--active" : ""}`}
                type="button"
                onClick={() => setActiveTool(tool.id)}
              >
                {tool.label}
              </button>
            ))}
          </div>

          <section className="filter-summary" aria-label="Active filters">
            <div className="filter-summary__header">
              <span className="file-drop__hint">Active filters</span>
              <button
                className="text-button"
                type="button"
                onClick={handleClearFilters}
                disabled={!hasActiveFilters}
              >
                Clear filters
              </button>
            </div>
            <div className="chip-list">
              {activeLayerSoloName ? <span className="chip">Layer solo: {activeLayerSoloName}</span> : null}
              {activeBlockSoloName ? <span className="chip">Block solo: {activeBlockSoloName}</span> : null}
              {visibleLayerFilterLabel ? <span className="chip">{visibleLayerFilterLabel}</span> : null}
              {hiddenBlocksLabel ? <span className="chip">{hiddenBlocksLabel}</span> : null}
              {!hasActiveFilters ? (
                <span className="filter-summary__empty">No active filters.</span>
              ) : null}
            </div>
          </section>

          {activeTool === "navigator" ? (
            <NavigatorPanel
              document={documentModel}
              activeTargetId={activeTargetId}
              activeReferenceHandle={activeReferenceHandle}
              activeReferenceScope={activeReferenceScope}
              activeNodeId={activeNavigatorNodeId}
              revealNonce={navigatorRevealNonce}
              selectionContext={navigatorSelectionContext}
              onSelectTarget={handleSelectTarget}
              onFocusHandle={focusHandle}
              onJumpToBlock={handleJumpToBlock}
            />
          ) : null}

          {activeTool === "layers" ? (
            <LayerPanel
              layers={documentLayers}
              visibleLayerNames={visibleLayerNames}
              search={layerSearch}
              layerStateName={layerStateName}
              presets={layerStates}
              searchInputRef={layerInputRef}
              onToggleLayer={handleToggleLayer}
              onShowOnlyLayer={handleShowOnlyLayer}
              onShowAllLayers={handleShowAllLayers}
              onSearchChange={setLayerSearch}
              onLayerStateNameChange={setLayerStateName}
              onSavePreset={handleSaveLayerState}
              onApplyPreset={handleApplyLayerState}
              onDeletePreset={handleDeleteLayerState}
            />
          ) : null}

          {activeTool === "blocks" ? (
            <BlockPanel
              blocks={documentModel?.blockCatalog ?? []}
              renderableObjectCounts={Object.fromEntries(
                Object.entries(blockRenderStats).map(([name, stat]) => [name, stat.objectCount]),
              )}
              search={blockSearch}
              hiddenBlockNames={hiddenBlockNames}
              isolatedBlockNames={isolatedBlockNames}
              searchInputRef={blockInputRef}
              onSearchChange={setBlockSearch}
              onToggleHidden={handleToggleHiddenBlock}
              onIsolate={handleIsolateBlock}
              onClearIsolation={handleClearBlockIsolation}
              onJumpToInstance={handleJumpToBlock}
            />
          ) : null}

          {activeTool === "views" ? (
            <ViewPanel
              activeTargetId={activeTargetId}
              layouts={documentModel?.layouts ?? []}
              modelScene={documentModel?.modelScene ?? null}
              savedViews={savedViews}
              nameDraft={viewNameDraft}
              inputRef={viewInputRef}
              onNameDraftChange={setViewNameDraft}
              onSelectTarget={handleSelectTarget}
              onSaveCurrentView={handleSaveCurrentView}
              onApplySavedView={handleApplySavedView}
              onUpdateSavedView={handleUpdateSavedView}
              onDeleteSavedView={handleDeleteSavedView}
              onBackToLastView={handleBackToLastView}
            />
          ) : null}

          {activeTool === "measure" ? (
            <MeasurePanel
              units={documentModel?.units ?? null}
              displayUnitCode={displayUnitCode}
              selectedObject={selectedObject}
              measureMode={measureMode}
              objectMeasure={objectMeasure}
              pointMeasure={pointMeasure}
              measurePoints={displayedMeasurePoints}
              firstInputRef={measureInputRef}
              onDisplayUnitChange={setDisplayUnitCode}
              onMeasureModeChange={handleMeasureModeChange}
              onClearSelection={() => setSelectedObject(null)}
              onClearPoints={() => setMeasurePoints([])}
            />
          ) : null}
        </section>

        <div
          className={`panel-resizer panel-resizer--sidebar ${activeResizer === "sidebar" ? "panel-resizer--active" : ""
            }`}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize left panel"
          onPointerDown={(event) => handlePanelResizeStart("sidebar", event)}
        />

        <section className="app-panel app-panel--viewer">
          <ViewerErrorBoundary resetKey={`${documentModel?.id ?? "empty"}:${activeTargetId}`}>
            <Viewer
              scene={activeScene}
              modelScene={documentModel?.modelScene ?? null}
              viewports={activeLayout?.viewports}
              plotInfo={activeLayout?.plot}
              activeTargetId={activeTargetId}
              activeTargetLabel={activeLayout?.name ?? "Model space"}
              visibleLayerNames={visibleLayerNames}
              hiddenBlockNames={hiddenBlockNames}
              isolatedBlockNames={isolatedBlockNames}
              loading={loading}
              selectedObjectIds={selectedObjectIds}
              measurePoints={displayedMeasurePoints}
              viewRequest={viewRequest}
              onObjectSelect={handleObjectSelect}
              onCanvasPoint={handleCanvasPoint}
              onViewportChange={handleViewportChange}
              onViewportCommit={handleViewportCommit}
            />
          </ViewerErrorBoundary>
        </section>

        <div
          className={`panel-resizer panel-resizer--debug ${activeResizer === "debug" ? "panel-resizer--active" : ""
            }`}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize right panel"
          onPointerDown={(event) => handlePanelResizeStart("debug", event)}
        />

        <section className="app-panel app-panel--debug">
          <DebugPanel
            inventory={inventory}
            diagnostics={diagnostics}
            features={documentModel?.features ?? null}
            scene={activeScene}
            document={documentModel}
            activeTab={debugTab}
            onTabChange={setDebugTab}
            activeReferenceHandle={activeReferenceHandle}
            activeSelectionKey={activeSelectionKey}
            onFocusHandle={focusHandle}
            onJumpToBlock={handleJumpToBlock}
          />
        </section>
      </main>
    </div>
  );
}
