import { worldToView } from "./bounds";
import type { Bounds } from "../types";

function normalizeArcDelta(startAngle: number, endAngle: number) {
  let adjustedEnd = endAngle;
  while (adjustedEnd <= startAngle) {
    adjustedEnd += Math.PI * 2;
  }
  return adjustedEnd - startAngle;
}

function formatNumber(value: number): string {
  return Number(value.toFixed(4)).toString();
}

export function arcToSvgPath(
  arc: {
    cx: number;
    cy: number;
    r: number;
    startAngle: number;
    endAngle: number;
  },
  bounds: Bounds,
  padding = 0,
  scale = 1,
) {
  const startPoint = worldToView(
    arc.cx + Math.cos(arc.startAngle) * arc.r,
    arc.cy + Math.sin(arc.startAngle) * arc.r,
    bounds,
    padding,
    scale,
  );
  const endPoint = worldToView(
    arc.cx + Math.cos(arc.endAngle) * arc.r,
    arc.cy + Math.sin(arc.endAngle) * arc.r,
    bounds,
    padding,
    scale,
  );

  const radius = arc.r * scale;
  const delta = normalizeArcDelta(arc.startAngle, arc.endAngle);
  const largeArcFlag = delta >= Math.PI ? 1 : 0;
  const sweepFlag = 1;

  return `M ${formatNumber(startPoint.x)} ${formatNumber(startPoint.y)} A ${formatNumber(
    radius,
  )} ${formatNumber(radius)} 0 ${largeArcFlag} ${sweepFlag} ${formatNumber(
    endPoint.x,
  )} ${formatNumber(endPoint.y)}`;
}
