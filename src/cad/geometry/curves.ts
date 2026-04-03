import type { Matrix2D } from "./transform";
import { applyMatrix } from "./transform";

function round10(value: number, exp: number) {
  if (exp === 0) {
    return Math.round(value);
  }

  if (Number.isNaN(value) || !Number.isInteger(exp)) {
    return Number.NaN;
  }

  const [base, exponent = "0"] = value.toString().split("e");
  const shifted = Math.round(Number(`${base}e${Number(exponent) - exp}`));
  const [shiftedBase, shiftedExponent = "0"] = shifted.toString().split("e");
  return Number(`${shiftedBase}e${Number(shiftedExponent) + exp}`);
}

export function evaluateBSpline(
  t: number,
  degree: number,
  points: number[][],
  knots?: number[],
  weights?: number[],
) {
  const pointCount = points.length;
  if (pointCount === 0) {
    throw new Error("Spline control points must not be empty.");
  }

  if (degree < 1 || degree > pointCount - 1) {
    throw new Error("Spline degree is outside the supported bounds.");
  }

  const dimensions = points[0].length;
  const safeWeights = weights ?? new Array(pointCount).fill(1);
  const safeKnots =
    knots ??
    Array.from({ length: pointCount + degree + 1 }, (_, index) => index);

  const domainStart = degree;
  const domainEnd = safeKnots.length - 1 - degree;
  const low = safeKnots[domainStart];
  const high = safeKnots[domainEnd];
  const clampedT = Math.max(low, Math.min(high, t * (high - low) + low));

  let span = domainStart;
  for (; span < domainEnd; span += 1) {
    if (clampedT >= safeKnots[span] && clampedT <= safeKnots[span + 1]) {
      break;
    }
  }

  const working = new Array(pointCount);
  for (let pointIndex = 0; pointIndex < pointCount; pointIndex += 1) {
    working[pointIndex] = new Array(dimensions + 1);
    for (let dimension = 0; dimension < dimensions; dimension += 1) {
      working[pointIndex][dimension] = points[pointIndex][dimension] * safeWeights[pointIndex];
    }
    working[pointIndex][dimensions] = safeWeights[pointIndex];
  }

  for (let level = 1; level <= degree + 1; level += 1) {
    for (let pointIndex = span; pointIndex > span - degree - 1 + level; pointIndex -= 1) {
      const denominator = safeKnots[pointIndex + degree + 1 - level] - safeKnots[pointIndex];
      const alpha = denominator === 0 ? 0 : (clampedT - safeKnots[pointIndex]) / denominator;
      for (let dimension = 0; dimension < dimensions + 1; dimension += 1) {
        working[pointIndex][dimension] =
          (1 - alpha) * working[pointIndex - 1][dimension] +
          alpha * working[pointIndex][dimension];
      }
    }
  }

  return Array.from({ length: dimensions }, (_, dimension) =>
    round10(working[span][dimension] / working[span][dimensions], -9),
  );
}

export function interpolateBSpline(
  controlPoints: Array<{ x: number; y: number }>,
  degree: number,
  knots: number[],
  weights?: number[],
  interpolationsPerSegment = 25,
) {
  if (controlPoints.length === 0) {
    return [];
  }

  const polyline: Array<{ x: number; y: number }> = [];
  const safeDegree = Math.min(Math.max(1, degree), controlPoints.length - 1);
  const pointsForEval = controlPoints.map((point) => [point.x, point.y]);
  const segmentTs = [knots[safeDegree]];
  const domain = [knots[safeDegree], knots[knots.length - 1 - safeDegree]];

  for (let knotIndex = safeDegree + 1; knotIndex < knots.length - safeDegree; knotIndex += 1) {
    if (segmentTs[segmentTs.length - 1] !== knots[knotIndex]) {
      segmentTs.push(knots[knotIndex]);
    }
  }

  for (let segmentIndex = 1; segmentIndex < segmentTs.length; segmentIndex += 1) {
    const uMin = segmentTs[segmentIndex - 1];
    const uMax = segmentTs[segmentIndex];
    for (let step = 0; step <= interpolationsPerSegment; step += 1) {
      let t = (step / interpolationsPerSegment) * (uMax - uMin) + uMin;
      t = (t - domain[0]) / (domain[1] - domain[0]);
      t = Math.max(0, Math.min(1, t));
      const [x, y] = evaluateBSpline(t, safeDegree, pointsForEval, knots, weights);
      polyline.push({ x, y });
    }
  }

  return polyline;
}

function normalizeAngle(startAngle: number, endAngle: number) {
  let adjustedEnd = endAngle;
  while (adjustedEnd <= startAngle) {
    adjustedEnd += Math.PI * 2;
  }
  return adjustedEnd;
}

export function sampleEllipse(
  center: { x: number; y: number },
  majorAxisEndPoint: { x: number; y: number },
  axisRatio: number,
  startAngle: number,
  endAngle: number,
  segments = 64,
) {
  const rx = Math.hypot(majorAxisEndPoint.x, majorAxisEndPoint.y);
  const ry = rx * axisRatio;
  const rotation = Math.atan2(majorAxisEndPoint.y, majorAxisEndPoint.x);
  const adjustedEnd = normalizeAngle(startAngle, endAngle);
  const fullEllipse = Math.abs(adjustedEnd - startAngle - Math.PI * 2) < 1e-6;
  const steps = fullEllipse ? segments : Math.max(8, segments);
  const points: Array<{ x: number; y: number }> = [];

  for (let index = 0; index <= steps; index += 1) {
    if (fullEllipse && index === steps) {
      break;
    }
    const angle = startAngle + ((adjustedEnd - startAngle) * index) / steps;
    const localX = Math.cos(angle) * rx;
    const localY = Math.sin(angle) * ry;
    points.push({
      x: center.x + localX * Math.cos(rotation) - localY * Math.sin(rotation),
      y: center.y + localX * Math.sin(rotation) + localY * Math.cos(rotation),
    });
  }

  return {
    closed: fullEllipse,
    points,
  };
}

export function applyMatrixToPoints(
  points: Array<{ x: number; y: number }>,
  matrix: Matrix2D,
) {
  return points.map((point) => applyMatrix(point, matrix));
}
