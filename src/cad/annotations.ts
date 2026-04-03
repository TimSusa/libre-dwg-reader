import { normalizeCadText } from "./entityMappers/mapText";

const SURFACE_PATTERN = /\b(Ra|Rz)\s*[:=]?\s*[0-9]+(?:[.,][0-9]+)?/i;
const THREAD_PATTERN = /\bM\d+(?:[.,]\d+)?(?:\s*[xX]\s*\d+(?:[.,]\d+)?)?/i;
const FIT_PATTERN =
  /\b\d+(?:[.,]\d+)?\s*(?:H|h|JS|js|F|f|G|g|K|k|M|m|N|n|P|p|R|r|S|s|U|u|X|x|Z|z){1,2}\d+\b/;
const DIAMETER_PATTERN = /[Ø⌀∅]/;
const RADIUS_PATTERN = /(?:^|\s)R\s*\d/i;
const ANGLE_PATTERN = /°|\b\d+\s*[xX]\s*\d+\s*°/i;
const MANUFACTURING_PATTERN =
  /\b(PCS|sharp edges|deburr|removed|remove burr|chamfer|thread)\b/i;
const DATUM_TOKEN_PATTERN = /^[A-Z]{1,3}$/;

export function normalizeFeatureText(input: string | undefined) {
  return normalizeCadText(input ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

export function splitFeatureControlSegments(input: string) {
  const normalized = normalizeFeatureText(input);
  if (!normalized) {
    return [];
  }

  const lines = normalized
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.some((line) => line.includes("|") || /\t/.test(line))) {
    const rowSegments = lines.map((line) =>
      line
        .split(/\s*\|\s*|\t+/)
        .map((segment) => segment.trim())
        .filter(Boolean),
    );
    let columnCount = 0;
    for (const segments of rowSegments) {
      if (segments.length > columnCount) {
        columnCount = segments.length;
      }
    }

    return Array.from({ length: columnCount }, (_, index) =>
      rowSegments
        .map((segments) => segments[index] ?? "")
        .filter(Boolean)
        .join("\n"),
    ).filter(Boolean);
  }

  if (lines.length === 1) {
    const parts = lines[0].split(/\s+/);
    const trailingDatumSegments: string[] = [];

    while (
      parts.length > 1 &&
      DATUM_TOKEN_PATTERN.test(parts[parts.length - 1]) &&
      trailingDatumSegments.length < 3
    ) {
      trailingDatumSegments.unshift(parts.pop()!);
    }

    if (trailingDatumSegments.length > 0) {
      return [parts.join(" "), ...trailingDatumSegments].filter(Boolean);
    }
  }

  return [lines.join("\n")];
}

export function classifyEngineeringAnnotation(input: string) {
  const text = normalizeFeatureText(input);
  if (!text) {
    return null;
  }

  if (SURFACE_PATTERN.test(text)) {
    return "Surface note";
  }

  if (THREAD_PATTERN.test(text)) {
    return "Thread note";
  }

  if (FIT_PATTERN.test(text)) {
    return "Fit / tolerance note";
  }

  if (DIAMETER_PATTERN.test(text)) {
    return "Diameter note";
  }

  if (RADIUS_PATTERN.test(text)) {
    return "Radius note";
  }

  if (ANGLE_PATTERN.test(text)) {
    return "Angle note";
  }

  if (text.includes("±") || splitFeatureControlSegments(text).length > 1) {
    return "GD&T note";
  }

  if (MANUFACTURING_PATTERN.test(text)) {
    return "Manufacturing note";
  }

  return null;
}
