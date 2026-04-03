const DEFAULT_MIN_DISPLAY_TEXT_HEIGHT = 2.6;
const ANNOTATION_MIN_DISPLAY_TEXT_HEIGHT = 2.15;
export const TEXT_HALO_COLOR = "#fffdf8";
export const TEXT_HALO_WIDTH = 0.42;
export const SMALL_ANNOTATION_AREA = 8;
export const SMALL_ANNOTATION_SPAN = 3.4;

export function getRenderedTextHeight(
  height?: number,
  options?: {
    sourceEntityType?: string;
    layer?: string;
    text?: string;
  },
) {
  const sourceType = options?.sourceEntityType?.toUpperCase();
  const layerName = options?.layer?.toLowerCase() ?? "";
  const textLength = options?.text?.replace(/\s+/g, "").length ?? 0;
  const isAnnotation =
    sourceType === "DIMENSION" ||
    sourceType === "TOLERANCE" ||
    sourceType === "ATTRIB" ||
    sourceType === "ATTDEF" ||
    layerName.includes("dimension") ||
    layerName.includes("leader") ||
    layerName.includes("visible edges");
  const minimum = isAnnotation ? ANNOTATION_MIN_DISPLAY_TEXT_HEIGHT : DEFAULT_MIN_DISPLAY_TEXT_HEIGHT;
  const compressedHeight =
    textLength >= 18 ? Math.max((height ?? minimum) * 0.92, minimum) : height ?? minimum;

  return Math.max(compressedHeight, minimum);
}

export function shouldFillClosedPolyline(points: Array<[number, number]>) {
  if (points.length < 3) {
    return false;
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let signedArea = 0;

  for (let index = 0; index < points.length; index += 1) {
    const [x1, y1] = points[index];
    const [x2, y2] = points[(index + 1) % points.length];
    minX = Math.min(minX, x1);
    minY = Math.min(minY, y1);
    maxX = Math.max(maxX, x1);
    maxY = Math.max(maxY, y1);
    signedArea += x1 * y2 - x2 * y1;
  }

  const area = Math.abs(signedArea) / 2;
  const spanX = maxX - minX;
  const spanY = maxY - minY;

  return area <= SMALL_ANNOTATION_AREA && spanX <= SMALL_ANNOTATION_SPAN && spanY <= SMALL_ANNOTATION_SPAN;
}
