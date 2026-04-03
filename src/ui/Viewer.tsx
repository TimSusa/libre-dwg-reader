import { useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import {
  getObjectBounds,
  getPaddedSceneSize,
  mergeBounds,
  worldToView,
} from "../cad/geometry/bounds";
import { filterSceneObjects } from "../cad/filterScene";
import type {
  DocumentViewport,
  MeasurePoint,
  PlotInfo,
  Scene,
  SceneObject,
  ViewportSnapshot,
  ViewportState,
} from "../cad/types";
import { SceneSvg } from "../render/svg/SceneSvg";

interface ViewerProps {
  scene: Scene | null;
  modelScene: Scene | null;
  viewports?: DocumentViewport[];
  plotInfo?: PlotInfo;
  activeTargetId: string;
  activeTargetLabel: string;
  visibleLayerNames: string[];
  hiddenBlockNames: string[];
  isolatedBlockNames: string[] | null;
  loading: boolean;
  selectedObjectIds: string[];
  measurePoints: MeasurePoint[];
  viewRequest?: ViewerRequest | null;
  onObjectSelect: (object: SceneObject | null) => void;
  onCanvasPoint: (point: MeasurePoint) => void;
  onViewportChange?: (snapshot: ViewportSnapshot, targetId: string) => void;
  onViewportCommit?: (snapshot: ViewportSnapshot, targetId: string) => void;
}

const DEFAULT_PADDING = 24;

interface HoveredSceneObject {
  object: SceneObject;
  x: number;
  y: number;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(Math.max(value, minimum), maximum);
}

function getViewportBox(bounds: Scene["bounds"], viewport: ViewportState) {
  if (!bounds) {
    return null;
  }

  const size = getPaddedSceneSize(bounds, viewport.padding);
  const width = size.width / viewport.zoom;
  const height = size.height / viewport.zoom;
  const defaultX = (size.width - width) / 2;
  const defaultY = (size.height - height) / 2;

  return {
    x: defaultX + viewport.panX,
    y: defaultY + viewport.panY,
    width,
    height,
  };
}

function createFocusSnapshot(
  scene: Scene,
  centerX: number,
  centerY: number,
  span = 64,
): ViewportSnapshot {
  if (!scene.bounds) {
    return {
      zoom: 1,
      panX: 0,
      panY: 0,
      padding: DEFAULT_PADDING,
    };
  }

  const size = getPaddedSceneSize(scene.bounds, DEFAULT_PADDING);
  const clampedCenterX = clamp(centerX, scene.bounds.minX, scene.bounds.maxX);
  const clampedCenterY = clamp(centerY, scene.bounds.minY, scene.bounds.maxY);
  const desiredHeight = Math.max(span, size.height / 12);
  const zoom = clamp(size.height / desiredHeight, 1, 40);
  const nextWidth = size.width / zoom;
  const nextHeight = size.height / zoom;
  const defaultX = (size.width - nextWidth) / 2;
  const defaultY = (size.height - nextHeight) / 2;
  const screenCenter = worldToView(clampedCenterX, clampedCenterY, scene.bounds, DEFAULT_PADDING);

  return {
    zoom,
    panX: screenCenter.x - nextWidth / 2 - defaultX,
    panY: screenCenter.y - nextHeight / 2 - defaultY,
    padding: DEFAULT_PADDING,
  };
}

function createResetSnapshot(
  scene: Scene,
  contentBounds?: NonNullable<Scene["bounds"]> | null,
): ViewportSnapshot {
  if (!scene.bounds || !contentBounds) {
    return {
      zoom: 1,
      panX: 0,
      panY: 0,
      padding: DEFAULT_PADDING,
    };
  }

  const size = getPaddedSceneSize(scene.bounds, DEFAULT_PADDING);
  const topLeft = worldToView(contentBounds.minX, contentBounds.maxY, scene.bounds, DEFAULT_PADDING);
  const bottomRight = worldToView(
    contentBounds.maxX,
    contentBounds.minY,
    scene.bounds,
    DEFAULT_PADDING,
  );
  const width = Math.max(bottomRight.x - topLeft.x, 1);
  const height = Math.max(bottomRight.y - topLeft.y, 1);
  const margin = Math.max(Math.max(width, height) * 0.08, 12);
  const targetWidth = width + margin * 2;
  const targetHeight = height + margin * 2;
  const zoom = clamp(Math.min(size.width / targetWidth, size.height / targetHeight), 1, 40);
  const nextWidth = size.width / zoom;
  const nextHeight = size.height / zoom;
  const defaultX = (size.width - nextWidth) / 2;
  const defaultY = (size.height - nextHeight) / 2;
  const centerX = topLeft.x + width / 2;
  const centerY = topLeft.y + height / 2;

  return {
    zoom,
    panX: centerX - nextWidth / 2 - defaultX,
    panY: centerY - nextHeight / 2 - defaultY,
    padding: DEFAULT_PADDING,
  };
}

function screenToWorld(
  scene: Scene,
  localX: number,
  localY: number,
  padding: number,
) {
  if (!scene.bounds) {
    return null;
  }

  return {
    x: scene.bounds.minX + localX - padding,
    y: scene.bounds.maxY - (localY - padding),
  };
}

function viewportFrame(viewport: DocumentViewport, scene: Scene, padding: number) {
  if (!scene.bounds) {
    return null;
  }

  const center = worldToView(viewport.centerX, viewport.centerY, scene.bounds, padding);
  return {
    x: center.x - viewport.width / 2,
    y: center.y - viewport.height / 2,
    width: viewport.width,
    height: viewport.height,
    center,
  };
}

function worldBoundsToViewRect(sceneBounds: NonNullable<Scene["bounds"]>, padding: number, bounds: NonNullable<Scene["bounds"]>) {
  const topLeft = worldToView(bounds.minX, bounds.maxY, sceneBounds, padding);
  const bottomRight = worldToView(bounds.maxX, bounds.minY, sceneBounds, padding);

  return {
    x: topLeft.x,
    y: topLeft.y,
    width: Math.max(bottomRight.x - topLeft.x, 1),
    height: Math.max(bottomRight.y - topLeft.y, 1),
  };
}

function formatNumber(value?: number) {
  if (value == null || !Number.isFinite(value)) {
    return "—";
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function describeObject(object: SceneObject) {
  const title = object.sourceEntityType || object.kind.toUpperCase();
  const secondary = [object.layer, object.instanceBlockName].filter(Boolean).join(" · ");
  const detail =
    object.kind === "text"
      ? object.text
      : object.kind === "circle"
        ? `r ${formatNumber(object.r)}`
        : object.kind === "arc"
          ? `r ${formatNumber(object.r)}`
          : object.kind === "point"
            ? `(${formatNumber(object.x)}, ${formatNumber(object.y)})`
            : undefined;

  return {
    title,
    secondary,
    detail,
  };
}

function summarizePlotInfo(plotInfo?: PlotInfo) {
  if (!plotInfo) {
    return [];
  }

  const rows: string[] = [];

  if (plotInfo.paperWidth != null && plotInfo.paperHeight != null) {
    rows.push(`Paper ${formatNumber(plotInfo.paperWidth)} × ${formatNumber(plotInfo.paperHeight)}`);
  } else if (plotInfo.paperSize) {
    rows.push(plotInfo.paperSize);
  }

  if (plotInfo.printScaleNumerator != null && plotInfo.printScaleDenominator != null) {
    rows.push(`Scale ${formatNumber(plotInfo.printScaleNumerator)}:${formatNumber(plotInfo.printScaleDenominator)}`);
  }

  if (plotInfo.pageSetupName || plotInfo.configName) {
    rows.push([plotInfo.pageSetupName, plotInfo.configName].filter(Boolean).join(" · "));
  }

  return rows;
}

export interface ViewerRequest {
  nonce: number;
  type: "reset" | "apply" | "focus";
  targetId: string;
  snapshot?: ViewportSnapshot;
  centerX?: number;
  centerY?: number;
  span?: number;
}

export function Viewer({
  scene,
  modelScene,
  viewports,
  plotInfo,
  activeTargetId,
  activeTargetLabel,
  visibleLayerNames,
  hiddenBlockNames,
  isolatedBlockNames,
  loading,
  selectedObjectIds,
  measurePoints,
  viewRequest,
  onObjectSelect,
  onCanvasPoint,
  onViewportChange,
  onViewportCommit,
}: ViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const viewportRef = useRef<ViewportState>({
    zoom: 1,
    panX: 0,
    panY: 0,
    padding: DEFAULT_PADDING,
    visibleLayerNames: [],
  });
  const interactionRef = useRef({
    isPanning: false,
    lastX: 0,
    lastY: 0,
  });
  const activeTargetIdRef = useRef(activeTargetId);
  const onViewportChangeRef = useRef(onViewportChange);
  const onViewportCommitRef = useRef(onViewportCommit);
  const requestRef = useRef<number | null>(null);
  const [hoveredObject, setHoveredObject] = useState<HoveredSceneObject | null>(null);
  const sceneBounds = scene?.bounds;
  const modelSceneBounds = modelScene?.bounds;
  activeTargetIdRef.current = activeTargetId;
  onViewportChangeRef.current = onViewportChange;
  onViewportCommitRef.current = onViewportCommit;

  const filteredSceneObjects = useMemo(() => {
    if (!scene) {
      return [];
    }

    return filterSceneObjects(scene, visibleLayerNames, {
      hiddenBlockNames,
      isolatedBlockNames,
    });
  }, [scene, visibleLayerNames, hiddenBlockNames, isolatedBlockNames]);
  const sceneObjectById = useMemo(
    () => new Map(filteredSceneObjects.map((object) => [object.id, object])),
    [filteredSceneObjects],
  );

  function logPreviewClick(
    message: "svg-click" | "object-click" | "canvas-click",
    detail: Record<string, unknown>,
  ) {
    console.info(`[dwg-viewer] ${message}`, {
      targetId: activeTargetId,
      targetLabel: activeTargetLabel,
      ...detail,
    });
  }

  function handleSvgClickCapture(event: ReactMouseEvent<SVGSVGElement>) {
    const rawTarget = event.target;
    if (!(rawTarget instanceof Element)) {
      return;
    }

    const objectElement = rawTarget.closest("[data-hitbox-for], [data-object-id]");
    const objectId =
      objectElement?.getAttribute("data-hitbox-for") ??
      objectElement?.getAttribute("data-object-id") ??
      null;
    const object = objectId ? sceneObjectById.get(objectId) ?? null : null;

    logPreviewClick("svg-click", {
      clickedTag: rawTarget.tagName,
      clickedClass: rawTarget.getAttribute("class"),
      objectId,
      sourceHandle: object?.sourceHandle ?? null,
      kind: object?.kind ?? null,
      sourceEntityType: object?.sourceEntityType ?? null,
      layer: object?.layer ?? null,
      blockName: object?.instanceBlockName ?? null,
      canvasClick: rawTarget === svgRef.current,
    });
  }

  function handleSelectObject(object: SceneObject) {
    logPreviewClick("object-click", {
      objectId: object.id,
      kind: object.kind,
      sourceHandle: object.sourceHandle ?? null,
      sourceEntityType: object.sourceEntityType ?? null,
      layer: object.layer ?? null,
      blockName: object.instanceBlockName ?? null,
    });
    onObjectSelect(object);
  }

  const resetContentBounds = useMemo(() => {
    if (!scene?.bounds) {
      return null;
    }

    const mergedObjectBounds = mergeBounds(
      filteredSceneObjects
        .map(getObjectBounds)
        .filter((bounds): bounds is NonNullable<Scene["bounds"]> => bounds != null),
    );

    return mergedObjectBounds ?? scene.bounds;
  }, [scene, filteredSceneObjects]);

  const initialViewBox = useMemo(() => {
    if (!scene?.bounds) {
      return "0 0 100 100";
    }

    const size = getPaddedSceneSize(scene.bounds, DEFAULT_PADDING);
    return `0 0 ${size.width} ${size.height}`;
  }, [scene]);

  function applyViewport(targetScene: Scene | null) {
    const box = getViewportBox(targetScene?.bounds, viewportRef.current);
    if (!box || !svgRef.current) {
      return;
    }

    svgRef.current.setAttribute(
      "viewBox",
      `${box.x} ${box.y} ${box.width} ${box.height}`,
    );
    onViewportChangeRef.current?.(getViewportSnapshot(), activeTargetIdRef.current);
  }

  function getViewportSnapshot(): ViewportSnapshot {
    return {
      zoom: viewportRef.current.zoom,
      panX: viewportRef.current.panX,
      panY: viewportRef.current.panY,
      padding: viewportRef.current.padding,
    };
  }

  function scheduleViewportApply(targetScene: Scene | null) {
    if (frameRef.current != null) {
      return;
    }

    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      applyViewport(targetScene);
    });
  }

  useEffect(() => {
    if (!scene) {
      svgRef.current = null;
      setHoveredObject(null);
      return;
    }

    viewportRef.current = {
      ...createResetSnapshot(scene, resetContentBounds),
      visibleLayerNames,
    };
    setHoveredObject(null);
  }, [scene, resetContentBounds, visibleLayerNames]);

  useEffect(() => {
    if (!scene?.bounds || !containerRef.current) {
      return;
    }

    if (!(svgRef.current instanceof SVGSVGElement)) {
      return;
    }

    applyViewport(scene);
  }, [scene, initialViewBox, activeTargetId]);

  useEffect(() => {
    if (!scene || !viewRequest || viewRequest.targetId !== activeTargetId) {
      return;
    }

    if (requestRef.current === viewRequest.nonce) {
      return;
    }

    requestRef.current = viewRequest.nonce;

    if (viewRequest.type === "apply" && viewRequest.snapshot) {
      viewportRef.current = {
        ...viewportRef.current,
        ...viewRequest.snapshot,
      };
      applyViewport(scene);
      onViewportCommitRef.current?.(getViewportSnapshot(), activeTargetIdRef.current);
      return;
    }

    if (viewRequest.type === "focus" && viewRequest.centerX != null && viewRequest.centerY != null) {
      viewportRef.current = {
        ...viewportRef.current,
        ...createFocusSnapshot(scene, viewRequest.centerX, viewRequest.centerY, viewRequest.span),
      };
      applyViewport(scene);
      onViewportCommitRef.current?.(getViewportSnapshot(), activeTargetIdRef.current);
      return;
    }

    viewportRef.current = {
      ...viewportRef.current,
      ...createResetSnapshot(scene, resetContentBounds),
    };
    applyViewport(scene);
    onViewportCommitRef.current?.(getViewportSnapshot(), activeTargetIdRef.current);
  }, [scene, viewRequest, activeTargetId, resetContentBounds]);

  useEffect(() => {
    if (!scene?.bounds || !containerRef.current) {
      return;
    }

    const container = containerRef.current;
    const currentScene = scene;
    const currentBounds = scene.bounds;

    function handlePointerDown(event: PointerEvent) {
      interactionRef.current.isPanning = true;
      interactionRef.current.lastX = event.clientX;
      interactionRef.current.lastY = event.clientY;
      container.setPointerCapture?.(event.pointerId);
    }

    function handlePointerMove(event: PointerEvent) {
      if (!interactionRef.current.isPanning || !svgRef.current) {
        return;
      }

      const rect = svgRef.current.getBoundingClientRect();
      const viewport = viewportRef.current;
      const size = getPaddedSceneSize(currentBounds, viewport.padding);
      const visibleWidth = size.width / viewport.zoom;
      const visibleHeight = size.height / viewport.zoom;
      const dx =
        (event.clientX - interactionRef.current.lastX) * (visibleWidth / rect.width);
      const dy =
        (event.clientY - interactionRef.current.lastY) * (visibleHeight / rect.height);

      interactionRef.current.lastX = event.clientX;
      interactionRef.current.lastY = event.clientY;

      viewportRef.current = {
        ...viewport,
        panX: viewport.panX - dx,
        panY: viewport.panY - dy,
      };
      scheduleViewportApply(currentScene);
    }

    function stopPanning(event?: PointerEvent) {
      if (event) {
        container.releasePointerCapture?.(event.pointerId);
      }
      interactionRef.current.isPanning = false;
      onViewportCommitRef.current?.(getViewportSnapshot(), activeTargetIdRef.current);
    }

    function handleWheel(event: WheelEvent) {
      if (!svgRef.current) {
        return;
      }

      event.preventDefault();
      const rect = svgRef.current.getBoundingClientRect();
      const viewport = viewportRef.current;
      const size = getPaddedSceneSize(currentBounds, viewport.padding);
      const currentWidth = size.width / viewport.zoom;
      const currentHeight = size.height / viewport.zoom;
      const defaultX = (size.width - currentWidth) / 2;
      const defaultY = (size.height - currentHeight) / 2;
      const currentX = defaultX + viewport.panX;
      const currentY = defaultY + viewport.panY;
      const fx = (event.clientX - rect.left) / rect.width;
      const fy = (event.clientY - rect.top) / rect.height;
      const worldX = currentX + fx * currentWidth;
      const worldY = currentY + fy * currentHeight;
      const nextZoom = clamp(
        viewport.zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1),
        1,
        40,
      );
      const nextWidth = size.width / nextZoom;
      const nextHeight = size.height / nextZoom;
      const nextDefaultX = (size.width - nextWidth) / 2;
      const nextDefaultY = (size.height - nextHeight) / 2;

      viewportRef.current = {
        ...viewport,
        zoom: nextZoom,
        panX: worldX - fx * nextWidth - nextDefaultX,
        panY: worldY - fy * nextHeight - nextDefaultY,
      };
      scheduleViewportApply(currentScene);
      onViewportCommitRef.current?.(getViewportSnapshot(), activeTargetIdRef.current);
    }

    function handlePointerLeave(event: PointerEvent) {
      setHoveredObject(null);
      stopPanning(event);
    }

    container.addEventListener("pointerdown", handlePointerDown);
    container.addEventListener("pointermove", handlePointerMove);
    container.addEventListener("pointerup", stopPanning);
    container.addEventListener("pointerleave", handlePointerLeave);
    container.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      if (frameRef.current != null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      container.removeEventListener("pointerdown", handlePointerDown);
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerup", stopPanning);
      container.removeEventListener("pointerleave", handlePointerLeave);
      container.removeEventListener("wheel", handleWheel);
    };
  }, [scene]);

  const viewportOverlays = useMemo(() => {
    if (!sceneBounds || !modelSceneBounds || !viewports?.length) {
      return [];
    }

    return viewports
      .map((viewport) => {
        const frame = viewportFrame(viewport, scene, DEFAULT_PADDING);
        if (!frame || viewport.viewHeight <= 0) {
          return null;
        }

        const modelCenter = worldToView(
          viewport.displayCenterX,
          viewport.displayCenterY,
          modelSceneBounds,
          DEFAULT_PADDING,
        );
        const scale = viewport.height / viewport.viewHeight;
        const rotation = (-viewport.viewTwistAngle * 180) / Math.PI;

        return {
          viewport,
          frame,
          modelCenter,
          scale,
          rotation,
          visibleLayers: visibleLayerNames.filter(
            (name) => !viewport.frozenLayerNames.includes(name),
          ),
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry != null);
  }, [scene, sceneBounds, modelSceneBounds, viewports, visibleLayerNames]);

  const visibleSceneObjectCount = filteredSceneObjects.length;

  const hasRenderableContent = visibleSceneObjectCount > 0 || viewportOverlays.length > 0;
  const hasSceneMetadata = !!scene?.bounds || !!plotInfo || (viewports?.length ?? 0) > 0;
  const plotSummary = useMemo(() => summarizePlotInfo(plotInfo), [plotInfo]);
  const hoveredDescription = useMemo(
    () => (hoveredObject ? describeObject(hoveredObject.object) : null),
    [hoveredObject],
  );
  const layoutFrame = useMemo(() => {
    if (!scene?.bounds || activeTargetId === "model") {
      return null;
    }

    return worldBoundsToViewRect(scene.bounds, DEFAULT_PADDING, scene.bounds);
  }, [scene, activeTargetId]);
  const plotWindowFrame = useMemo(() => {
    if (!sceneBounds || !plotInfo?.window) {
      return null;
    }

    return worldBoundsToViewRect(sceneBounds, DEFAULT_PADDING, plotInfo.window);
  }, [sceneBounds, plotInfo]);
  const measurementLine =
    measurePoints.length >= 2 &&
    measurePoints[0].targetId === activeTargetId &&
    measurePoints[1].targetId === activeTargetId &&
    sceneBounds
      ? {
          start: worldToView(
            measurePoints[0].x,
            measurePoints[0].y,
            sceneBounds,
            DEFAULT_PADDING,
          ),
          end: worldToView(
            measurePoints[1].x,
            measurePoints[1].y,
            sceneBounds,
            DEFAULT_PADDING,
          ),
        }
      : null;

  function handleHoverObject(
    object: SceneObject | null,
    clientX?: number,
    clientY?: number,
  ) {
    if (!object || clientX == null || clientY == null || !containerRef.current) {
      setHoveredObject(null);
      return;
    }

    const rect = containerRef.current.getBoundingClientRect();
    setHoveredObject({
      object,
      x: clamp(clientX - rect.left + 14, 12, rect.width - 12),
      y: clamp(clientY - rect.top + 14, 12, rect.height - 12),
    });
  }

  function handleCanvasClick(event: ReactMouseEvent<SVGSVGElement>) {
    if (!scene?.bounds || !svgRef.current) {
      onObjectSelect(null);
      return;
    }

    if (event.target !== svgRef.current) {
      return;
    }

    logPreviewClick("canvas-click", {
      clickedTag: "svg",
    });
    onObjectSelect(null);
    const rect = svgRef.current.getBoundingClientRect();
    const viewBox = svgRef.current.viewBox.baseVal;
    const localX = viewBox.x + ((event.clientX - rect.left) / rect.width) * viewBox.width;
    const localY = viewBox.y + ((event.clientY - rect.top) / rect.height) * viewBox.height;
    const point = screenToWorld(scene, localX, localY, viewportRef.current.padding);
    if (!point) {
      return;
    }

    onCanvasPoint({
      ...point,
      targetId: activeTargetId,
    });
  }

  return (
    <section className="viewer-shell">
      <div className="viewer-toolbar">
        <div className="meta-row">
          <span className="meta-pill">
            {scene ? `${visibleSceneObjectCount} scene objects` : "No scene"}
          </span>
          <span className="meta-pill">
            {scene ? `${visibleLayerNames.length} visible layers` : "SVG renderer"}
          </span>
        </div>
        {scene ? (
          <button
            className="secondary-button"
            type="button"
            onClick={() => {
              viewportRef.current = {
                ...viewportRef.current,
                ...createResetSnapshot(scene, resetContentBounds),
              };
              setHoveredObject(null);
              applyViewport(scene);
              onViewportCommitRef.current?.(getViewportSnapshot(), activeTargetIdRef.current);
            }}
          >
            Reset view
          </button>
        ) : null}
      </div>

      <div className="viewer-canvas">
        {loading ? (
          <div className="viewer-placeholder">
            <strong>Converting DWG...</strong>
            <span>Entity inventory and scene preview will appear here.</span>
          </div>
        ) : sceneBounds ? (
          <div ref={containerRef} className="viewer-svg-frame">
            <svg
              ref={svgRef}
              width="100%"
              height="100%"
              viewBox={initialViewBox}
              preserveAspectRatio="xMidYMid meet"
              onClickCapture={handleSvgClickCapture}
              onClick={handleCanvasClick}
            >
              {sceneBounds ? (
                <rect
                  width={getPaddedSceneSize(sceneBounds, DEFAULT_PADDING).width}
                  height={getPaddedSceneSize(sceneBounds, DEFAULT_PADDING).height}
                  fill="#fffdf8"
                  pointerEvents="none"
                />
              ) : null}
              {layoutFrame ? (
                <rect
                  className="viewer-layout-frame"
                  x={layoutFrame.x}
                  y={layoutFrame.y}
                  width={layoutFrame.width}
                  height={layoutFrame.height}
                  fill="none"
                  stroke="#94a3b8"
                  strokeDasharray="10 6"
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
              ) : null}
              {plotWindowFrame ? (
                <rect
                  className="viewer-plot-window"
                  x={plotWindowFrame.x}
                  y={plotWindowFrame.y}
                  width={plotWindowFrame.width}
                  height={plotWindowFrame.height}
                  fill="none"
                  stroke="#2563eb"
                  strokeDasharray="6 4"
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
              ) : null}
              <SceneSvg
                scene={scene}
                visibleLayerNames={visibleLayerNames}
                padding={DEFAULT_PADDING}
                hiddenBlockNames={hiddenBlockNames}
                isolatedBlockNames={isolatedBlockNames}
                selectedObjectIds={selectedObjectIds}
                hoveredObjectId={hoveredObject?.object.id ?? null}
                onSelectObject={handleSelectObject}
                onHoverObject={handleHoverObject}
              />
              {viewportOverlays.map((entry) => (
                <g key={entry.viewport.id}>
                  <defs>
                    <clipPath id={`clip-${activeTargetId}-${entry.viewport.id}`}>
                      <rect
                        x={entry.frame.x}
                        y={entry.frame.y}
                        width={entry.frame.width}
                        height={entry.frame.height}
                      />
                    </clipPath>
                  </defs>
                  <g clipPath={`url(#clip-${activeTargetId}-${entry.viewport.id})`}>
                    <g
                      transform={`translate(${entry.frame.center.x} ${entry.frame.center.y}) rotate(${entry.rotation}) scale(${entry.scale}) translate(${-entry.modelCenter.x} ${-entry.modelCenter.y})`}
                    >
                      {modelScene ? (
                        <SceneSvg
                          scene={modelScene}
                          visibleLayerNames={entry.visibleLayers}
                          padding={DEFAULT_PADDING}
                          hiddenBlockNames={hiddenBlockNames}
                          isolatedBlockNames={isolatedBlockNames}
                          selectedObjectIds={selectedObjectIds}
                          hoveredObjectId={hoveredObject?.object.id ?? null}
                          onSelectObject={handleSelectObject}
                          onHoverObject={handleHoverObject}
                        />
                      ) : null}
                    </g>
                  </g>
                  <rect
                    className="viewer-viewport-frame"
                    x={entry.frame.x}
                    y={entry.frame.y}
                    width={entry.frame.width}
                    height={entry.frame.height}
                    fill="none"
                    stroke="#7f8a98"
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                  >
                    <title>{entry.viewport.name}</title>
                  </rect>
                </g>
              ))}
              {measurePoints
                .filter((point) => point.targetId === activeTargetId && sceneBounds)
                .map((point, index) => {
                  const screen = worldToView(point.x, point.y, sceneBounds, DEFAULT_PADDING);
                  return (
                    <circle
                      key={`measure:${index}`}
                      cx={screen.x}
                      cy={screen.y}
                      r={3.5}
                      fill="#c85b2f"
                      stroke="#fffdf8"
                      strokeWidth={1.4}
                    />
                  );
                })}
              {measurementLine ? (
                <line
                  x1={measurementLine.start.x}
                  y1={measurementLine.start.y}
                  x2={measurementLine.end.x}
                  y2={measurementLine.end.y}
                  stroke="#c85b2f"
                  strokeDasharray="6 4"
                  vectorEffect="non-scaling-stroke"
                />
              ) : null}
            </svg>
            {activeTargetId !== "model" ? (
              <div className="viewer-overlay-note">
                <strong>{activeTargetLabel}</strong>
                <span>
                  {hasRenderableContent
                    ? `${visibleSceneObjectCount} paper-space objects · ${viewportOverlays.length} viewport overlays`
                    : hasSceneMetadata
                      ? "Metadata-only layout view"
                      : "No renderable content"}
                </span>
                {plotSummary.map((entry, index) => (
                  <span key={`${index}:${entry}`}>{entry}</span>
                ))}
              </div>
            ) : null}
            {!hasRenderableContent ? (
              <div className="viewer-overlay-note viewer-overlay-note--empty">
                <strong>{activeTargetLabel}</strong>
                <span>
                  {scene.objects.length === 0 && viewportOverlays.length === 0
                    ? "No renderable paper-space geometry was found. Plot metadata and extents are still shown."
                    : "No visible scene objects remain with the current layer or block filters."}
                </span>
              </div>
            ) : null}
            {hoveredObject && hoveredDescription ? (
              <div
                className="viewer-tooltip"
                style={{
                  left: `${hoveredObject.x}px`,
                  top: `${hoveredObject.y}px`,
                }}
              >
                <strong>{hoveredDescription.title}</strong>
                {hoveredDescription.secondary ? (
                  <span>{hoveredDescription.secondary}</span>
                ) : null}
                {hoveredDescription.detail ? (
                  <span>{hoveredDescription.detail}</span>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : scene ? (
          <div className="viewer-placeholder">
            <strong>{activeTargetLabel} has no drawable bounds</strong>
            <span>
              The target contains metadata, but no scene extents could be derived for SVG output.
            </span>
          </div>
        ) : (
          <div className="viewer-placeholder">
            <strong>Select a DWG file</strong>
            <span>
              The viewer normalizes supported entities into a separate scene model
              and shows unsupported ones in the debug panel.
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
