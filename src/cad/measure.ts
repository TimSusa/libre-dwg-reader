import { convertUnitValue, formatUnitValue, getUnitDefinition } from "./units";
import type {
  MeasurePoint,
  MeasureResult,
  SceneObject,
  UnitInfo,
} from "./types";

function distance(x1: number, y1: number, x2: number, y2: number) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function polylineLength(points: Array<[number, number]>, closed = false) {
  let total = 0;
  for (let index = 1; index < points.length; index += 1) {
    total += distance(points[index - 1][0], points[index - 1][1], points[index][0], points[index][1]);
  }

  if (closed && points.length > 1) {
    total += distance(
      points[points.length - 1][0],
      points[points.length - 1][1],
      points[0][0],
      points[0][1],
    );
  }

  return total;
}

function polygonArea(points: Array<[number, number]>) {
  if (points.length < 3) {
    return 0;
  }

  let total = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    total += current[0] * next[1] - next[0] * current[1];
  }

  return Math.abs(total) / 2;
}

function toDisplayValue(value: number, units: UnitInfo, displayUnitCode: number, power = 1) {
  return convertUnitValue(value, units.native.code, displayUnitCode, power);
}

function linearUnitLabel(code: number) {
  return getUnitDefinition(code).label;
}

function areaUnitLabel(code: number) {
  return `${getUnitDefinition(code).label}²`;
}

export function measureSceneObject(
  object: SceneObject | null,
  units: UnitInfo,
  displayUnitCode: number,
): MeasureResult | null {
  if (!object) {
    return null;
  }

  if (object.kind === "line") {
    const length = distance(object.x1, object.y1, object.x2, object.y2);
    return {
      title: "Line",
      values: [
        {
          label: "Length",
          value: toDisplayValue(length, units, displayUnitCode),
          unitLabel: linearUnitLabel(displayUnitCode),
        },
      ],
    };
  }

  if (object.kind === "polyline") {
    const length = polylineLength(object.points, object.closed);
    const values = [
      {
        label: "Length",
        value: toDisplayValue(length, units, displayUnitCode),
        unitLabel: linearUnitLabel(displayUnitCode),
      },
    ];

    if (object.closed) {
      values.push({
        label: "Area",
        value: toDisplayValue(polygonArea(object.points), units, displayUnitCode, 2),
        unitLabel: areaUnitLabel(displayUnitCode),
      });
    }

    return {
      title: object.closed ? "Closed polyline" : "Polyline",
      values,
    };
  }

  if (object.kind === "circle") {
    return {
      title: "Circle",
      values: [
        {
          label: "Radius",
          value: toDisplayValue(object.r, units, displayUnitCode),
          unitLabel: linearUnitLabel(displayUnitCode),
        },
        {
          label: "Diameter",
          value: toDisplayValue(object.r * 2, units, displayUnitCode),
          unitLabel: linearUnitLabel(displayUnitCode),
        },
        {
          label: "Circumference",
          value: toDisplayValue(2 * Math.PI * object.r, units, displayUnitCode),
          unitLabel: linearUnitLabel(displayUnitCode),
        },
        {
          label: "Area",
          value: toDisplayValue(Math.PI * object.r * object.r, units, displayUnitCode, 2),
          unitLabel: areaUnitLabel(displayUnitCode),
        },
      ],
    };
  }

  if (object.kind === "arc") {
    let end = object.endAngle;
    while (end <= object.startAngle) {
      end += Math.PI * 2;
    }
    const delta = end - object.startAngle;

    return {
      title: "Arc",
      values: [
        {
          label: "Radius",
          value: toDisplayValue(object.r, units, displayUnitCode),
          unitLabel: linearUnitLabel(displayUnitCode),
        },
        {
          label: "Arc length",
          value: toDisplayValue(object.r * delta, units, displayUnitCode),
          unitLabel: linearUnitLabel(displayUnitCode),
        },
        {
          label: "Sweep",
          value: (delta * 180) / Math.PI,
          unitLabel: "deg",
        },
      ],
    };
  }

  if (object.kind === "point") {
    return {
      title: "Point",
      values: [
        {
          label: "X",
          value: toDisplayValue(object.x, units, displayUnitCode),
          unitLabel: linearUnitLabel(displayUnitCode),
        },
        {
          label: "Y",
          value: toDisplayValue(object.y, units, displayUnitCode),
          unitLabel: linearUnitLabel(displayUnitCode),
        },
      ],
    };
  }

  return {
    title: "Text",
    detail: object.text,
    values: [
      {
        label: "X",
        value: toDisplayValue(object.x, units, displayUnitCode),
        unitLabel: linearUnitLabel(displayUnitCode),
      },
      {
        label: "Y",
        value: toDisplayValue(object.y, units, displayUnitCode),
        unitLabel: linearUnitLabel(displayUnitCode),
      },
    ],
  };
}

export function measurePointDistance(
  first: MeasurePoint | null,
  second: MeasurePoint | null,
  units: UnitInfo,
  displayUnitCode: number,
): MeasureResult | null {
  if (!first || !second) {
    return null;
  }

  const dx = second.x - first.x;
  const dy = second.y - first.y;
  const length = Math.hypot(dx, dy);

  return {
    title: "Point-to-point",
    detail: `${formatUnitValue(first.x)}, ${formatUnitValue(first.y)} → ${formatUnitValue(second.x)}, ${formatUnitValue(second.y)}`,
    values: [
      {
        label: "Distance",
        value: toDisplayValue(length, units, displayUnitCode),
        unitLabel: linearUnitLabel(displayUnitCode),
      },
      {
        label: "dX",
        value: toDisplayValue(dx, units, displayUnitCode),
        unitLabel: linearUnitLabel(displayUnitCode),
      },
      {
        label: "dY",
        value: toDisplayValue(dy, units, displayUnitCode),
        unitLabel: linearUnitLabel(displayUnitCode),
      },
      {
        label: "Angle",
        value: (Math.atan2(dy, dx) * 180) / Math.PI,
        unitLabel: "deg",
      },
    ],
  };
}
