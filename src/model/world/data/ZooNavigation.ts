import { pushOutAabb, type MutableWalkerBody } from '../../entities/ExplorerObstacles.ts';
import { hasWallLineOfSight2D } from './Collider2D.ts';
import { ZOO_BOUNDS, ZOO_COLLIDER_BOXES, ZOO_ENCLOSURES } from './ZooLayout.ts';

export function hasZooWallLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  pad = 0.06
): boolean {
  if (
    (x1 < ZOO_BOUNDS.minX - 1 && x2 < ZOO_BOUNDS.minX - 1) ||
    (x1 > ZOO_BOUNDS.maxX + 1 && x2 > ZOO_BOUNDS.maxX + 1) ||
    (z1 < ZOO_BOUNDS.minZ - 1 && z2 < ZOO_BOUNDS.minZ - 1) ||
    (z1 > ZOO_BOUNDS.maxZ + 1 && z2 > ZOO_BOUNDS.maxZ + 1)
  ) {
    return true;
  }
  return hasWallLineOfSight2D(x1, z1, x2, z2, ZOO_COLLIDER_BOXES, pad, 1.0);
}

export function pushOutZooObstacles(body: MutableWalkerBody, radius: number): void {
  if (
    body.x < ZOO_BOUNDS.minX - 3 || body.x > ZOO_BOUNDS.maxX + 3 ||
    body.z < ZOO_BOUNDS.minZ - 3 || body.z > ZOO_BOUNDS.maxZ + 3
  ) {
    return;
  }

  for (const zb of ZOO_COLLIDER_BOXES) {
    if (body.y >= zb.y + zb.h * 0.5 - 0.15) continue;
    pushOutAabb(body, zb.x, zb.z, zb.w * 0.5 + radius, zb.d * 0.5 + radius);
  }

  if (body.y > 3.5) return;
  for (const enc of ZOO_ENCLOSURES) {
    if (body.x < enc.minX - 2 || body.x > enc.maxX + 2 || body.z < enc.minZ - 2 || body.z > enc.maxZ + 2) continue;
    for (const sp of enc.solidSpots) {
      const dx = body.x - sp.x;
      const dz = body.z - sp.z;
      const minD = sp.r + radius;
      const dSq = dx * dx + dz * dz;
      if (dSq >= minD * minD) continue;
      const d = Math.sqrt(dSq);
      const nx = d > 0.0001 ? dx / d : 1;
      const nz = d > 0.0001 ? dz / d : 0;
      body.x = sp.x + nx * minD;
      body.z = sp.z + nz * minD;
      const vn = body.vx * nx + body.vz * nz;
      if (vn < 0) {
        body.vx -= nx * vn;
        body.vz -= nz * vn;
      }
    }
    if (body.y < 1.8) {
      for (const bx of enc.solidBoxes) {
        const cx = (bx.minX + bx.maxX) * 0.5;
        const cz = (bx.minZ + bx.maxZ) * 0.5;
        pushOutAabb(body, cx, cz, (bx.maxX - bx.minX) * 0.5 + radius, (bx.maxZ - bx.minZ) * 0.5 + radius);
      }
    }
  }
}