export interface PolylineVertex {
  x: number;
  y: number;
  bulge?: number;
}

export function createPolylineArcPoints(
  from: PolylineVertex,
  to: PolylineVertex,
  bulge: number,
  resolution = 5,
): Array<{ x: number; y: number }> {
  let theta: number;
  let a = from;
  let b = to;

  if (bulge < 0) {
    theta = Math.atan(-bulge) * 4;
  } else {
    theta = Math.atan(bulge) * 4;
    a = to;
    b = from;
  }

  const ab = { x: b.x - a.x, y: b.y - a.y };
  const lengthAB = Math.hypot(ab.x, ab.y);
  const midpoint = { x: a.x + ab.x * 0.5, y: a.y + ab.y * 0.5 };
  const lengthCD = Math.abs(lengthAB / 2 / Math.tan(theta / 2));
  const normAB = { x: ab.x / lengthAB, y: ab.y / lengthAB };
  const rotated = { x: -normAB.y, y: normAB.x };

  const center =
    theta < Math.PI
      ? {
          x: midpoint.x - rotated.x * lengthCD,
          y: midpoint.y - rotated.y * lengthCD,
        }
      : {
          x: midpoint.x + rotated.x * lengthCD,
          y: midpoint.y + rotated.y * lengthCD,
        };

  const startAngle = (Math.atan2(b.y - center.y, b.x - center.x) / Math.PI) * 180;
  let endAngle = (Math.atan2(a.y - center.y, a.x - center.x) / Math.PI) * 180;
  if (endAngle < startAngle) {
    endAngle += 360;
  }

  const radius = Math.hypot(b.x - center.x, b.y - center.y);
  const startIntermediate = Math.floor(startAngle / resolution) * resolution + resolution;
  const endIntermediate = Math.ceil(endAngle / resolution) * resolution - resolution;
  const points: Array<{ x: number; y: number }> = [];

  for (let angle = startIntermediate; angle <= endIntermediate; angle += resolution) {
    const radians = (angle / 180) * Math.PI;
    points.push({
      x: center.x + Math.cos(radians) * radius,
      y: center.y + Math.sin(radians) * radius,
    });
  }

  if (bulge < 0) {
    points.reverse();
  }

  return points;
}

export function interpolatePolyline(
  vertices: PolylineVertex[],
  closed = false,
): Array<{ x: number; y: number }> {
  if (vertices.length === 0) {
    return [];
  }

  const working = closed ? [...vertices, vertices[0]] : [...vertices];
  const points: Array<{ x: number; y: number }> = [];

  for (let index = 0; index < working.length - 1; index += 1) {
    const from = working[index];
    const to = working[index + 1];
    points.push({ x: from.x, y: from.y });

    if (from.bulge) {
      points.push(...createPolylineArcPoints(from, to, from.bulge));
    }

    if (index === working.length - 2) {
      points.push({ x: to.x, y: to.y });
    }
  }

  return points;
}

export function sampleCircle(
  center: { x: number; y: number },
  radius: number,
  segments = 64,
): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  for (let index = 0; index < segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2;
    points.push({
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
    });
  }
  return points;
}

export function sampleArc(
  center: { x: number; y: number },
  radius: number,
  startAngle: number,
  endAngle: number,
  segments = 32,
): Array<{ x: number; y: number }> {
  let adjustedEnd = endAngle;
  while (adjustedEnd <= startAngle) {
    adjustedEnd += Math.PI * 2;
  }

  const delta = adjustedEnd - startAngle;
  const points: Array<{ x: number; y: number }> = [];
  for (let index = 0; index <= segments; index += 1) {
    const angle = startAngle + delta * (index / segments);
    points.push({
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
    });
  }
  return points;
}
