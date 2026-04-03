import type {
  DwgArcEdge,
  DwgHatchEntity,
  DwgBoundaryPath,
  DwgBoundaryPathEdge,
  DwgEllipseEdge,
  DwgLineEdge,
  DwgSplineEdge,
} from "@mlightcad/libredwg-web";
import { applyMatrix } from "../geometry/transform";
import { applyMatrixToPoints, interpolateBSpline, sampleEllipse } from "../geometry/curves";
import { interpolatePolyline, sampleArc } from "../geometry/polyline";
import { getMatrix, resolveStyle, createObjectId } from "./common";
import type { MapperContext, MapperOptions } from "./context";
import type { SceneObject } from "../types";

const EDGE_TYPE_LINE = 1;
const EDGE_TYPE_CIRCULAR = 2;
const EDGE_TYPE_ELLIPTIC = 3;
const EDGE_TYPE_SPLINE = 4;

function isLineEdge(edge: DwgBoundaryPathEdge | undefined): edge is DwgLineEdge {
  return !!edge && edge.type === EDGE_TYPE_LINE;
}

function isArcEdge(edge: DwgBoundaryPathEdge | undefined): edge is DwgArcEdge {
  return !!edge && edge.type === EDGE_TYPE_CIRCULAR;
}

function isEllipseEdge(edge: DwgBoundaryPathEdge | undefined): edge is DwgEllipseEdge {
  return !!edge && edge.type === EDGE_TYPE_ELLIPTIC;
}

function isSplineEdge(edge: DwgBoundaryPathEdge | undefined): edge is DwgSplineEdge {
  return !!edge && edge.type === EDGE_TYPE_SPLINE;
}

function mapHatchEdge(
  edge: DwgBoundaryPathEdge,
  entityId: string,
  layer: string,
  color: string | undefined,
  matrix: ReturnType<typeof getMatrix>,
  index: number,
): SceneObject[] {
  if (!edge || typeof edge !== "object") {
    return [];
  }

  if (isLineEdge(edge)) {
    const start = applyMatrix(edge.start, matrix);
    const end = applyMatrix(edge.end, matrix);
    return [
      {
        kind: "line",
        id: `${entityId}:edge:${index}`,
        layer,
        color,
        x1: start.x,
        y1: start.y,
        x2: end.x,
        y2: end.y,
      },
    ];
  }

  if (isArcEdge(edge)) {
    const points = sampleArc(
      edge.center,
      edge.radius,
      edge.isCCW === false ? edge.endAngle : edge.startAngle,
      edge.isCCW === false ? edge.startAngle : edge.endAngle,
    );
    return [
      {
        kind: "polyline",
        id: `${entityId}:edge:${index}`,
        layer,
        color,
        points: applyMatrixToPoints(points, matrix).map((point) => [point.x, point.y] as [number, number]),
      },
    ];
  }

  if (isEllipseEdge(edge)) {
    const ellipse = sampleEllipse(
      edge.center,
      edge.end,
      edge.lengthOfMinorAxis,
      edge.isCCW === false ? edge.endAngle : edge.startAngle,
      edge.isCCW === false ? edge.startAngle : edge.endAngle,
      48,
    );
    return [
      {
        kind: "polyline",
        id: `${entityId}:edge:${index}`,
        layer,
        color,
        closed: ellipse.closed,
        points: applyMatrixToPoints(ellipse.points, matrix).map((point) => [point.x, point.y] as [number, number]),
      },
    ];
  }

  if (!isSplineEdge(edge)) {
    return [];
  }

  const splinePoints =
    edge.controlPoints.length >= 2 && edge.knots.length > 0
      ? interpolateBSpline(
          edge.controlPoints.map((point) => ({ x: point.x, y: point.y })),
          edge.degree,
          edge.knots,
          edge.controlPoints.some((point) => point.weight != null)
            ? edge.controlPoints.map((point) => point.weight ?? 1)
            : undefined,
        )
      : edge.fitDatum.map((point) => ({ x: point.x, y: point.y }));

  if (splinePoints.length < 2) {
    return [];
  }

  return [
    {
      kind: "polyline",
      id: `${entityId}:edge:${index}`,
      layer,
      color,
      points: applyMatrixToPoints(splinePoints, matrix).map((point) => [point.x, point.y] as [number, number]),
    },
  ];
}

function mapBoundaryPath(
  boundaryPath: DwgBoundaryPath,
  entityId: string,
  layer: string,
  color: string | undefined,
  matrix: ReturnType<typeof getMatrix>,
  pathIndex: number,
): SceneObject[] {
  if ("vertices" in boundaryPath) {
    if (!boundaryPath.vertices || boundaryPath.vertices.length === 0) {
      return [];
    }
    const points = interpolatePolyline(boundaryPath.vertices, boundaryPath.isClosed);
    return [
      {
        kind: "polyline",
        id: `${entityId}:path:${pathIndex}`,
        layer,
        color,
        closed: boundaryPath.isClosed,
        points: points.map((point) => applyMatrix(point, matrix)).map((point) => [point.x, point.y] as [number, number]),
      },
    ];
  }

  const edges = boundaryPath.edges ?? [];
  return edges.flatMap((edge, edgeIndex) =>
    mapHatchEdge(edge, `${entityId}:path:${pathIndex}`, layer, color, matrix, edgeIndex),
  );
}

export function mapHatchEntity(
  entity: DwgHatchEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible) {
    return [];
  }

  const matrix = getMatrix(options);
  const entityId = createObjectId(entity, options);
  return entity.boundaryPaths.flatMap((path, pathIndex) =>
    mapBoundaryPath(path, entityId, style.layer, style.color, matrix, pathIndex),
  );
}
