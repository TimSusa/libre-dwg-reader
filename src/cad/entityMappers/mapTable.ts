import type { DwgTableEntity } from "@mlightcad/libredwg-web";
import { applyMatrix, multiplyMatrices, type Matrix2D } from "../geometry/transform";
import type { SceneObject } from "../types";
import { createObjectId, getMatrix, resolveStyle } from "./common";
import type { MapperContext, MapperOptions } from "./context";
import { buildTextSceneObject } from "./mapText";

const ATTACHMENT_TOP_LEFT = 1;

function createTableMatrix(entity: DwgTableEntity, parentMatrix: Matrix2D): Matrix2D {
  const dx = entity.directionVector.x;
  const dy = entity.directionVector.y;
  const length = Math.hypot(dx, dy) || 1;
  const xAxis = { x: dx / length, y: dy / length };
  const yDown = { x: xAxis.y, y: -xAxis.x };

  return multiplyMatrices(parentMatrix, {
    a: xAxis.x,
    b: xAxis.y,
    c: yDown.x,
    d: yDown.y,
    e: entity.startPoint.x,
    f: entity.startPoint.y,
  });
}

function sumUntil(values: number[], index: number) {
  return values.slice(0, index).reduce((total, value) => total + value, 0);
}

export function mapTableEntity(
  entity: DwgTableEntity,
  context: MapperContext,
  options?: MapperOptions,
): SceneObject[] {
  const style = resolveStyle(entity, context, options);
  if (!style.visible || entity.rowCount <= 0 || entity.columnCount <= 0) {
    return [];
  }

  const matrix = createTableMatrix(entity, getMatrix(options));
  const objects: SceneObject[] = [];
  const totalWidth = entity.columnWidthArr.reduce((total, value) => total + value, 0);
  const totalHeight = entity.rowHeightArr.reduce((total, value) => total + value, 0);
  const objectId = createObjectId(entity, options);

  for (let column = 0; column <= entity.columnCount; column += 1) {
    const x = sumUntil(entity.columnWidthArr, column);
    const start = applyMatrix({ x, y: 0 }, matrix);
    const end = applyMatrix({ x, y: totalHeight }, matrix);
    objects.push({
      kind: "line",
      id: `${objectId}:v:${column}`,
      layer: style.layer,
      color: style.color,
      x1: start.x,
      y1: start.y,
      x2: end.x,
      y2: end.y,
    });
  }

  for (let row = 0; row <= entity.rowCount; row += 1) {
    const y = sumUntil(entity.rowHeightArr, row);
    const start = applyMatrix({ x: 0, y }, matrix);
    const end = applyMatrix({ x: totalWidth, y }, matrix);
    objects.push({
      kind: "line",
      id: `${objectId}:h:${row}`,
      layer: style.layer,
      color: style.color,
      x1: start.x,
      y1: start.y,
      x2: end.x,
      y2: end.y,
    });
  }

  entity.cells.forEach((cell, index) => {
    const text = (cell.text || cell.attrText || "").trim();
    if (!text) {
      return;
    }

    const rowIndex = Math.floor(index / entity.columnCount);
    const columnIndex = index % entity.columnCount;
    if (rowIndex >= entity.rowCount || columnIndex >= entity.columnCount) {
      return;
    }

    const left = sumUntil(entity.columnWidthArr, columnIndex);
    const top = sumUntil(entity.rowHeightArr, rowIndex);
    const paddingX = Math.min(1.5, entity.columnWidthArr[columnIndex] * 0.08);
    const paddingY = Math.min(0.8, entity.rowHeightArr[rowIndex] * 0.35);

    objects.push(
      buildTextSceneObject({
        id: `${objectId}:cell:${rowIndex}:${columnIndex}`,
        layer: style.layer,
        color: style.color,
        text,
        x: left + paddingX,
        y: top + paddingY,
        rotation: 0,
        height: cell.textHeight || Math.max(2, entity.rowHeightArr[rowIndex] * 0.4),
        alignCode: cell.attachmentPoint || ATTACHMENT_TOP_LEFT,
        matrix,
      }),
    );
  });

  return objects;
}
