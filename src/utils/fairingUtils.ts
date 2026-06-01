import { FairingPoint, SceneShape, BoxDimensions, CylinderDimensions, FrustumDimensions } from '../types';

export function getRadiusAtHeight(points: FairingPoint[], y: number): number {
  if (!points.length) return 0;
  if (y < points[0].height) return 0;
  if (y > points[points.length - 1].height) return 0;

  for (let i = 0; i < points.length - 1; i++) {
    const lo = points[i];
    const hi = points[i + 1];
    if (y >= lo.height && y <= hi.height) {
      const t = (y - lo.height) / (hi.height - lo.height);
      return lo.radius + t * (hi.radius - lo.radius);
    }
  }
  return points[points.length - 1].radius;
}

export function isShapeInsideFairing(shape: SceneShape, points: FairingPoint[]): boolean {
  const [px, py, pz] = shape.position;
  const STEPS = 12;

  if (shape.type === 'box') {
    const { width, height, depth } = shape.dimensions as BoxDimensions;
    const corners: [number, number][] = [
      [px - width / 2, pz - depth / 2],
      [px + width / 2, pz - depth / 2],
      [px - width / 2, pz + depth / 2],
      [px + width / 2, pz + depth / 2],
    ];
    const yMin = py - height / 2;
    const yMax = py + height / 2;

    for (let i = 0; i <= STEPS; i++) {
      const yCheck = yMin + (i / STEPS) * (yMax - yMin);
      const r = getRadiusAtHeight(points, yCheck);
      if (r === 0) return false;
      for (const [cx, cz] of corners) {
        if (Math.sqrt(cx * cx + cz * cz) > r) return false;
      }
    }
  } else if (shape.type === 'frustum') {
    const { radiusBottom, radiusTop, height } = shape.dimensions as FrustumDimensions;
    const centerDist = Math.sqrt(px * px + pz * pz);
    const yMin = py - height / 2;
    const yMax = py + height / 2;

    for (let i = 0; i <= STEPS; i++) {
      const yCheck = yMin + (i / STEPS) * (yMax - yMin);
      const t = height > 0 ? (yCheck - yMin) / height : 0;
      const frustumR = radiusBottom + t * (radiusTop - radiusBottom);
      const r = getRadiusAtHeight(points, yCheck);
      if (r === 0) return false;
      if (centerDist + frustumR > r) return false;
    }
  } else {
    const { radius, height } = shape.dimensions as CylinderDimensions;
    const centerDist = Math.sqrt(px * px + pz * pz);
    const yMin = py - height / 2;
    const yMax = py + height / 2;

    for (let i = 0; i <= STEPS; i++) {
      const yCheck = yMin + (i / STEPS) * (yMax - yMin);
      const r = getRadiusAtHeight(points, yCheck);
      if (r === 0) return false;
      if (centerDist + radius > r) return false;
    }
  }

  return true;
}

export function getShapeHalfHeight(shape: SceneShape): number {
  return shape.dimensions.height / 2;
}

export function getShapeTop(shape: SceneShape): number {
  return shape.position[1] + getShapeHalfHeight(shape);
}
