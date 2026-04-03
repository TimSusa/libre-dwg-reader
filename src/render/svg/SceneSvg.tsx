import { useMemo } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { arcToSvgPath } from "../../cad/geometry/arcToPath";
import { getObjectBounds, worldToView } from "../../cad/geometry/bounds";
import { DEFAULT_POINT_SIZE } from "../../cad/sceneConstants";
import { filterSceneObjects } from "../../cad/filterScene";
import type { Bounds, Scene, SceneObject } from "../../cad/types";
import {
  getRenderedTextHeight,
  shouldFillClosedPolyline,
  TEXT_HALO_COLOR,
  TEXT_HALO_WIDTH,
} from "./textPresentation";

interface SceneSvgProps {
  scene: Scene;
  visibleLayerNames: string[];
  padding: number;
  hiddenBlockNames?: string[];
  isolatedBlockNames?: string[] | null;
  selectedObjectIds?: string[];
  hoveredObjectId?: string | null;
  onSelectObject?: (object: SceneObject) => void;
  onHoverObject?: (object: SceneObject | null, clientX?: number, clientY?: number) => void;
}

function toPath(
  points: Array<[number, number]>,
  bounds: Bounds,
  padding: number,
  closed: boolean,
) {
  return points
    .map(([x, y], index) => {
      const point = worldToView(x, y, bounds, padding);
      return `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`;
    })
    .join(" ")
    .concat(closed ? " Z" : "");
}

function boundsToViewRect(bounds: Bounds, sceneBounds: Bounds, padding: number) {
  const topLeft = worldToView(bounds.minX, bounds.maxY, sceneBounds, padding);
  const bottomRight = worldToView(bounds.maxX, bounds.minY, sceneBounds, padding);
  return {
    x: topLeft.x,
    y: topLeft.y,
    width: Math.max(bottomRight.x - topLeft.x, 1.5),
    height: Math.max(bottomRight.y - topLeft.y, 1.5),
  };
}

function expandBounds(bounds: Bounds) {
  const spanX = bounds.maxX - bounds.minX;
  const spanY = bounds.maxY - bounds.minY;
  const padding = Math.min(Math.max(Math.max(spanX, spanY) * 0.08, 1.25), 6);

  return {
    minX: bounds.minX - padding,
    minY: bounds.minY - padding,
    maxX: bounds.maxX + padding,
    maxY: bounds.maxY + padding,
  };
}

function describeObject(object: SceneObject) {
  if (object.kind === "text") {
    return object.text;
  }

  return [object.sourceEntityType, object.layer, object.instanceBlockName]
    .filter(Boolean)
    .join(" · ");
}

function renderObject(
  object: SceneObject,
  renderKey: string,
  bounds: Bounds,
  padding: number,
  isSelected: boolean,
) {
  const stroke = isSelected ? "#c85b2f" : object.color ?? "#1f2933";
  const strokeWidth = isSelected ? 2.1 : 1;
  const title = describeObject(object);

  if (object.kind === "line") {
    const start = worldToView(object.x1, object.y1, bounds, padding);
    const end = worldToView(object.x2, object.y2, bounds, padding);
    return (
      <line
        key={renderKey}
        data-object-id={object.id}
        x1={start.x}
        y1={start.y}
        x2={end.x}
        y2={end.y}
        stroke={stroke}
        strokeWidth={strokeWidth}
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      >
        <title>{title}</title>
      </line>
    );
  }

  if (object.kind === "polyline") {
    const fill =
      object.closed && shouldFillClosedPolyline(object.points) ? stroke : "none";

    return (
      <path
        key={renderKey}
        data-object-id={object.id}
        d={toPath(object.points, bounds, padding, object.closed ?? false)}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      >
        <title>{title}</title>
      </path>
    );
  }

  if (object.kind === "circle") {
    const center = worldToView(object.cx, object.cy, bounds, padding);
    return (
      <circle
        key={renderKey}
        data-object-id={object.id}
        cx={center.x}
        cy={center.y}
        r={object.r}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      >
        <title>{title}</title>
      </circle>
    );
  }

  if (object.kind === "point") {
    const point = worldToView(object.x, object.y, bounds, padding);
    const radius = object.size ?? DEFAULT_POINT_SIZE;
    return (
      <circle
        key={renderKey}
        data-object-id={object.id}
        cx={point.x}
        cy={point.y}
        r={radius}
        fill={stroke}
        stroke={stroke}
        strokeWidth={strokeWidth}
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      >
        <title>{title}</title>
      </circle>
    );
  }

  if (object.kind === "arc") {
    return (
      <path
        key={renderKey}
        data-object-id={object.id}
        d={arcToSvgPath(object, bounds, padding)}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      >
        <title>{title}</title>
      </path>
    );
  }

  const origin = worldToView(object.x, object.y, bounds, padding);
  const rotation = object.rotation != null ? (-object.rotation * 180) / Math.PI : 0;
  const lines = object.text.split(/\n/g);
  const fontSize = getRenderedTextHeight(object.height, {
    sourceEntityType: object.sourceEntityType,
    layer: object.layer,
    text: object.text,
  });

  return (
    <text
      key={renderKey}
      data-object-id={object.id}
      x={origin.x}
      y={origin.y}
      fill={isSelected ? "#c85b2f" : object.color ?? "#1f2933"}
      fontSize={fontSize}
      fontWeight={fontSize <= 2.6 ? 500 : 400}
      paintOrder="stroke"
      stroke={TEXT_HALO_COLOR}
      strokeWidth={TEXT_HALO_WIDTH}
      textAnchor={object.align ?? "start"}
      transform={`rotate(${rotation} ${origin.x} ${origin.y})`}
      pointerEvents="none"
    >
      <title>{title}</title>
      {lines.map((line, index) => (
        <tspan key={`${object.id}:${index}`} x={origin.x} dy={index === 0 ? 0 : fontSize * 1.2}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

export function SceneSvg({
  scene,
  visibleLayerNames,
  padding,
  hiddenBlockNames,
  isolatedBlockNames,
  selectedObjectIds,
  hoveredObjectId,
  onSelectObject,
  onHoverObject,
}: SceneSvgProps) {
  const sceneBounds = scene.bounds;
  if (!sceneBounds) {
    return null;
  }

  const selected = new Set(selectedObjectIds ?? []);
  const objects = useMemo(
    () =>
      filterSceneObjects(scene, visibleLayerNames, {
        hiddenBlockNames,
        isolatedBlockNames,
      }),
    [scene, visibleLayerNames, hiddenBlockNames, isolatedBlockNames],
  );
  const objectById = useMemo(
    () => new Map(objects.map((object) => [object.id, object])),
    [objects],
  );
  const objectBoundsById = useMemo(
    () => new Map(objects.map((object) => [object.id, getObjectBounds(object)])),
    [objects],
  );
  const hoveredObject = hoveredObjectId ? objectById.get(hoveredObjectId) ?? null : null;

  const getHitboxObject = (eventTarget: EventTarget | null) => {
    if (!(eventTarget instanceof Element)) {
      return null;
    }

    const hitbox = eventTarget.closest<SVGRectElement>("[data-hitbox-for]");
    if (!hitbox) {
      return null;
    }

    const objectId = hitbox.getAttribute("data-hitbox-for");
    return objectId ? objectById.get(objectId) ?? null : null;
  };

  const handleHoverMove = (event: ReactMouseEvent<SVGGElement>) => {
    const object = getHitboxObject(event.target);
    if (!object) {
      onHoverObject?.(null);
      return;
    }

    onHoverObject?.(object, event.clientX, event.clientY);
  };

  const handleHoverEnd = () => {
    onHoverObject?.(null);
  };
  const handleSelect = (event: ReactMouseEvent<SVGGElement>) => {
    const object = getHitboxObject(event.target);
    if (!object) {
      return;
    }

    event.stopPropagation();
    onSelectObject?.(object);
  };

  return (
    <g
      strokeLinecap="round"
      strokeLinejoin="round"
      onClick={handleSelect}
      onMouseMove={handleHoverMove}
      onMouseLeave={handleHoverEnd}
    >
      {objects.map((object, index) =>
        renderObject(
          object,
          `${object.id}:${index}`,
          sceneBounds,
          padding,
          selected.has(object.id),
        ),
      )}
      {objects.map((object, index) => {
        const objectBounds = objectBoundsById.get(object.id);
        if (!objectBounds) {
          return null;
        }

        const rect = boundsToViewRect(expandBounds(objectBounds), sceneBounds, padding);
        const isSelected = selected.has(object.id);
        const isHovered = hoveredObject?.id === object.id;
        return (
          <rect
            key={`hitbox:${object.id}:${index}`}
            data-hitbox-for={object.id}
            className={`scene-hitbox ${isSelected ? "scene-hitbox--selected" : ""} ${
              isHovered ? "scene-hitbox--hover" : ""
            }`}
            x={rect.x}
            y={rect.y}
            width={rect.width}
            height={rect.height}
            rx={4}
            ry={4}
            fill="rgba(37, 99, 235, 0.001)"
            stroke="transparent"
            strokeWidth={isSelected ? 1.4 : 1.2}
            strokeDasharray={isSelected ? "8 4" : "4 3"}
            vectorEffect="non-scaling-stroke"
          >
            <title>{describeObject(object)}</title>
          </rect>
        );
      })}
    </g>
  );
}
