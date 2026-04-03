import type { Bounds, SceneObject } from "../types";
import { DEFAULT_POINT_SIZE } from "../sceneConstants";

function createBounds(): Bounds {
  return {
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
  };
}

const TEXT_WIDTH_RATIO = 0.62;
const MAX_TEXT_WIDTH_MULTIPLIER = 20;

function includePoint(bounds: Bounds, x: number, y: number) {
  bounds.minX = Math.min(bounds.minX, x);
  bounds.minY = Math.min(bounds.minY, y);
  bounds.maxX = Math.max(bounds.maxX, x);
  bounds.maxY = Math.max(bounds.maxY, y);
}

function getTextBox(object: Extract<SceneObject, { kind: "text" }>) {
  const lines = object.text.split(/\n/g);
  const lineHeight = Math.max(object.height ?? 2.5, 3);
  let longestLine = 0;
  for (const line of lines) {
    if (line.length > longestLine) {
      longestLine = line.length;
    }
  }

  const estimatedWidth = Math.max(longestLine * lineHeight * TEXT_WIDTH_RATIO, 3);
  const width = Math.min(estimatedWidth, lineHeight * MAX_TEXT_WIDTH_MULTIPLIER);
  const height = Math.max(1, lines.length) * lineHeight * 1.2;
  const anchorOffset =
    object.align === "middle" ? width / 2 : object.align === "end" ? width : 0;

  return {
    width,
    height,
    anchorOffset,
  };
}

function angleInSweep(candidate: number, startAngle: number, endAngle: number) {
  let start = startAngle;
  let end = endAngle;
  let angle = candidate;

  while (end <= start) {
    end += Math.PI * 2;
  }

  while (angle < start) {
    angle += Math.PI * 2;
  }

  return angle >= start && angle <= end;
}

function includeArcBounds(
  bounds: Bounds,
  centerX: number,
  centerY: number,
  radius: number,
  startAngle: number,
  endAngle: number,
) {
  const candidates = [
    startAngle,
    endAngle,
    0,
    Math.PI / 2,
    Math.PI,
    (Math.PI * 3) / 2,
    Math.PI * 2,
  ];

  for (const angle of candidates) {
    if (!angleInSweep(angle, startAngle, endAngle)) {
      continue;
    }

    includePoint(
      bounds,
      centerX + Math.cos(angle) * radius,
      centerY + Math.sin(angle) * radius,
    );
  }
}

function includeTextBounds(bounds: Bounds, object: Extract<SceneObject, { kind: "text" }>) {
  const { width, height, anchorOffset } = getTextBox(object);
  const localCorners = [
    { x: -anchorOffset, y: 0 },
    { x: width - anchorOffset, y: 0 },
    { x: width - anchorOffset, y: -height },
    { x: -anchorOffset, y: -height },
  ];
  const rotation = object.rotation ?? 0;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);

  for (const corner of localCorners) {
    const x = object.x + corner.x * cos - corner.y * sin;
    const y = object.y + corner.x * sin + corner.y * cos;
    includePoint(bounds, x, y);
  }
}

function includeObjectBounds(bounds: Bounds, object: SceneObject) {
  if (object.kind === "line") {
    includePoint(bounds, object.x1, object.y1);
    includePoint(bounds, object.x2, object.y2);
    return;
  }

  if (object.kind === "polyline") {
    for (const [x, y] of object.points) {
      includePoint(bounds, x, y);
    }
    return;
  }

  if (object.kind === "circle") {
    includePoint(bounds, object.cx - object.r, object.cy - object.r);
    includePoint(bounds, object.cx + object.r, object.cy + object.r);
    return;
  }

  if (object.kind === "point") {
    const size = object.size ?? DEFAULT_POINT_SIZE;
    includePoint(bounds, object.x - size, object.y - size);
    includePoint(bounds, object.x + size, object.y + size);
    return;
  }

  if (object.kind === "arc") {
    includeArcBounds(
      bounds,
      object.cx,
      object.cy,
      object.r,
      object.startAngle,
      object.endAngle,
    );
    return;
  }

  includeTextBounds(bounds, object);
}

export function getObjectBounds(object: SceneObject): Bounds | undefined {
  const bounds = createBounds();
  includeObjectBounds(bounds, object);

  if (!Number.isFinite(bounds.minX) || !Number.isFinite(bounds.minY)) {
    return undefined;
  }

  return bounds;
}

export function mergeBounds(boundsList: Bounds[]): Bounds | undefined {
  if (boundsList.length === 0) {
    return undefined;
  }

  const merged = createBounds();
  for (const bounds of boundsList) {
    includePoint(merged, bounds.minX, bounds.minY);
    includePoint(merged, bounds.maxX, bounds.maxY);
  }

  if (!Number.isFinite(merged.minX) || !Number.isFinite(merged.minY)) {
    return undefined;
  }

  return merged;
}

export function computeBounds(objects: SceneObject[]): Bounds | undefined {
  if (objects.length === 0) {
    return undefined;
  }

  const bounds = createBounds();

  for (const object of objects) {
    includeObjectBounds(bounds, object);
  }

  if (!Number.isFinite(bounds.minX) || !Number.isFinite(bounds.minY)) {
    return undefined;
  }

  if (bounds.minX === bounds.maxX) {
    bounds.minX -= 1;
    bounds.maxX += 1;
  }

  if (bounds.minY === bounds.maxY) {
    bounds.minY -= 1;
    bounds.maxY += 1;
  }

  return bounds;
}

export function worldToView(
  x: number,
  y: number,
  bounds: Bounds,
  padding = 0,
  scale = 1,
) {
  return {
    x: (x - bounds.minX) * scale + padding,
    y: (bounds.maxY - y) * scale + padding,
  };
}

export function getPaddedSceneSize(bounds: Bounds, padding: number, scale = 1) {
  return {
    width: (bounds.maxX - bounds.minX) * scale + padding * 2,
    height: (bounds.maxY - bounds.minY) * scale + padding * 2,
  };
}
