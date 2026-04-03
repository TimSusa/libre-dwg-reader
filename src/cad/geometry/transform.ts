export interface Matrix2D {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export const IDENTITY_MATRIX: Matrix2D = {
  a: 1,
  b: 0,
  c: 0,
  d: 1,
  e: 0,
  f: 0,
};

export function multiplyMatrices(left: Matrix2D, right: Matrix2D): Matrix2D {
  return {
    a: left.a * right.a + left.c * right.b,
    b: left.b * right.a + left.d * right.b,
    c: left.a * right.c + left.c * right.d,
    d: left.b * right.c + left.d * right.d,
    e: left.a * right.e + left.c * right.f + left.e,
    f: left.b * right.e + left.d * right.f + left.f,
  };
}

export function translate(tx: number, ty: number): Matrix2D {
  return {
    a: 1,
    b: 0,
    c: 0,
    d: 1,
    e: tx,
    f: ty,
  };
}

export function rotate(angle: number): Matrix2D {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  return {
    a: cos,
    b: sin,
    c: -sin,
    d: cos,
    e: 0,
    f: 0,
  };
}

export function scale(sx: number, sy: number): Matrix2D {
  return {
    a: sx,
    b: 0,
    c: 0,
    d: sy,
    e: 0,
    f: 0,
  };
}

export function applyMatrix(point: Point2D, matrix: Matrix2D): Point2D {
  return {
    x: matrix.a * point.x + matrix.c * point.y + matrix.e,
    y: matrix.b * point.x + matrix.d * point.y + matrix.f,
  };
}

export function applyMatrixToVector(vector: Point2D, matrix: Matrix2D): Point2D {
  return {
    x: matrix.a * vector.x + matrix.c * vector.y,
    y: matrix.b * vector.x + matrix.d * vector.y,
  };
}

export function vectorLength(vector: Point2D): number {
  return Math.hypot(vector.x, vector.y);
}

export function averageScale(matrix: Matrix2D): number {
  const xAxis = applyMatrixToVector({ x: 1, y: 0 }, matrix);
  const yAxis = applyMatrixToVector({ x: 0, y: 1 }, matrix);
  return (vectorLength(xAxis) + vectorLength(yAxis)) / 2;
}

export function isSimilarityTransform(matrix: Matrix2D, tolerance = 1e-6): boolean {
  const xAxis = applyMatrixToVector({ x: 1, y: 0 }, matrix);
  const yAxis = applyMatrixToVector({ x: 0, y: 1 }, matrix);
  const xLength = vectorLength(xAxis);
  const yLength = vectorLength(yAxis);
  const dot = xAxis.x * yAxis.x + xAxis.y * yAxis.y;

  return Math.abs(xLength - yLength) < tolerance && Math.abs(dot) < tolerance;
}

export function composeInsertMatrix(options: {
  insertionX: number;
  insertionY: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  baseX?: number;
  baseY?: number;
  arrayOffsetX?: number;
  arrayOffsetY?: number;
}): Matrix2D {
  const translation = translate(options.insertionX, options.insertionY);
  const rotation = rotate(options.rotation);
  const scaling = scale(options.scaleX, options.scaleY);
  const localOffset = translate(
    (options.arrayOffsetX ?? 0) - (options.baseX ?? 0),
    (options.arrayOffsetY ?? 0) - (options.baseY ?? 0),
  );

  return multiplyMatrices(
    translation,
    multiplyMatrices(rotation, multiplyMatrices(scaling, localOffset)),
  );
}
