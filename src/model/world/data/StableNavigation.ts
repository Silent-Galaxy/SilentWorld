import { hasWallLineOfSight2D } from './Collider2D.ts';
import { STABLE_COLLIDER_BOXES, STABLE_GATE_POINT, STABLE_PADDOCK_BOUNDS } from './StableLayout.ts';

export interface NavPoint2D {
  x: number;
  z: number;
}

const STALL_CENTER_Z: readonly [number, number, number] = [20.65, 25.65, 30.65];

function getStallBand(z: number): 0 | 1 | 2 {
  return z < 23.15 ? 0 : z <= 28.15 ? 1 : 2;
}

export function isInsideStablePaddock(x: number, z: number): boolean {
  const b = STABLE_PADDOCK_BOUNDS;
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

export function hasStableWallLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  pad = 0.08
): boolean {
  const b = STABLE_PADDOCK_BOUNDS;
  if ((x1 < b.minX - 1.5 && x2 < b.minX - 1.5) || (x1 > b.maxX + 1.6 && x2 > b.maxX + 1.6) || (z1 < b.minZ - 1.5 && z2 < b.minZ - 1.5) || (z1 > b.maxZ + 1.5 && z2 > b.maxZ + 1.5)) {
    return true;
  }
  return hasWallLineOfSight2D(x1, z1, x2, z2, STABLE_COLLIDER_BOXES, pad, 1.2);
}

function routeInsidePaddock(ax: number, az: number, tx: number, tz: number, out: NavPoint2D): void {
  if (hasStableWallLineOfSight(ax, az, tx, tz, 0.24)) {
    out.x = tx;
    out.z = tz;
    return;
  }
  const aInStall = ax >= 58.2 && ax <= 63.7 && az >= 18.0 && az <= 33.3;
  const aInBarn = ax >= 56.8 && ax <= 63.7 && az >= 18.0 && az <= 33.3;
  const tInBarn = tx >= 56.8 && tx <= 63.7 && tz >= 18.0 && tz <= 33.3;

  if (aInStall) {
    out.x = 57.4;
    out.z = STALL_CENTER_Z[getStallBand(az)];
    return;
  }
  if (aInBarn) {
    if (tInBarn) {
      out.x = 57.4;
      out.z = STALL_CENTER_Z[getStallBand(tz)];
      return;
    }
    out.x = 55.2;
    out.z = 25.65;
    return;
  }
  if (tInBarn) {
    const tCenterZ = STALL_CENTER_Z[getStallBand(tz)];
    if (ax <= 56.5) {
      if (Math.abs(az - tCenterZ) > 1.4 && ax > 55.0) {
        out.x = 55.0;
        out.z = tCenterZ;
        return;
      }
      out.x = 57.4;
      out.z = tCenterZ;
      return;
    }
    const sideZ = az < 25.65 ? 15.8 : 35.6;
    if (az > 17.2 && az < 34.1 && ax > 63.4) {
      out.x = 65.2;
      out.z = sideZ;
      return;
    }
    out.x = 55.2;
    out.z = sideZ;
    return;
  }

  const northCost = Math.abs(az - 15.8) + Math.abs(tz - 15.8);
  const southCost = Math.abs(az - 35.6) + Math.abs(tz - 35.6);
  const sideZ = northCost <= southCost ? 15.8 : 35.6;
  if (ax < 56.5) {
    if (az > 17.2 && az < 34.1) { out.x = 55.2; out.z = sideZ; return; }
    out.x = tx > 64.0 ? 65.2 : 60.2;
    out.z = sideZ;
    return;
  }
  if (ax > 63.4) {
    if (az > 17.2 && az < 34.1) { out.x = 65.2; out.z = sideZ; return; }
    out.x = tx < 56.5 ? 55.2 : 60.2;
    out.z = sideZ;
    return;
  }
  out.x = tx < 60.2 ? 55.2 : 65.2;
  out.z = az < 25.65 ? 15.8 : 35.6;
}

export function computeStablePortalWaypoint(
  ax: number,
  az: number,
  tx: number,
  tz: number,
  out: NavPoint2D
): void {
  const b = STABLE_PADDOCK_BOUNDS;
  const aIn = isInsideStablePaddock(ax, az);
  const tIn = isInsideStablePaddock(tx, tz);

  if (aIn && tIn) {
    routeInsidePaddock(ax, az, tx, tz, out);
    return;
  }

  if (aIn && !tIn) {
    const gateInX = STABLE_GATE_POINT.x + 1.45;
    const gateZ = STABLE_GATE_POINT.z;
    if (!hasStableWallLineOfSight(ax, az, gateInX, gateZ, 0.2)) {
      routeInsidePaddock(ax, az, gateInX, gateZ, out);
      return;
    }
    if (ax > gateInX + 0.2 || az < b.gateZMin + 0.7 || az > b.gateZMax - 0.7) {
      out.x = gateInX;
      out.z = gateZ;
      return;
    }
    out.x = STABLE_GATE_POINT.x - 1.75;
    out.z = gateZ;
    return;
  }

  if (!aIn && tIn) {
    const gateOutX = STABLE_GATE_POINT.x - 1.75;
    const gateInX = STABLE_GATE_POINT.x + 1.45;
    const gateZ = STABLE_GATE_POINT.z;
    if (ax > b.minX + 0.05) {
      const sideZ = az < gateZ ? b.minZ - 1.4 : b.maxZ + 1.4;
      if (az > b.minZ - 0.4 && az < b.maxZ + 0.4 && ax > b.maxX) {
        out.x = b.maxX + 1.6;
        out.z = sideZ;
        return;
      }
      out.x = gateOutX;
      out.z = sideZ;
      return;
    }
    if (ax < gateOutX - 0.2 || az < b.gateZMin + 0.7 || az > b.gateZMax - 0.7) {
      out.x = gateOutX;
      out.z = gateZ;
      return;
    }
    out.x = gateInX;
    out.z = gateZ;
    return;
  }

  if (hasStableWallLineOfSight(ax, az, tx, tz, 0.24)) {
    out.x = tx;
    out.z = tz;
    return;
  }
  const sideZ = az < STABLE_GATE_POINT.z ? b.minZ - 1.4 : b.maxZ + 1.4;
  out.x = ax < b.minX ? b.minX - 1.7 : ax > b.maxX ? b.maxX + 1.6 : tx;
  out.z = sideZ;
}