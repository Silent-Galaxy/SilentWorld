export interface BoxCollider2D {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
  readonly d: number;
}

export function segmentHitsAabb2D(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  cx: number,
  cz: number,
  halfW: number,
  halfD: number
): boolean {
  const minX = cx - halfW;
  const maxX = cx + halfW;
  const minZ = cz - halfD;
  const maxZ = cz + halfD;
  const dx = x2 - x1;
  const dz = z2 - z1;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (x1 < minX || x1 > maxX) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - x1) * inv;
    let t2 = (maxX - x1) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (z1 < minZ || z1 > maxZ) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - z1) * inv;
    let t2 = (maxZ - z1) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }

  return true;
}

export function hasWallLineOfSight2D(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  boxes: readonly BoxCollider2D[],
  pad = 0.06,
  minHeight = 1.2
): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.h < minHeight) continue;
    if (segmentHitsAabb2D(x1, z1, x2, z2, b.x, b.z, b.w * 0.5 + pad, b.d * 0.5 + pad)) {
      return false;
    }
  }
  return true;
}