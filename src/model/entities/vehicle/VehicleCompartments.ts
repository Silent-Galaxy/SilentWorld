import type { CarSpec } from './VehicleTypes.ts';

export interface LocalBoxBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface LocalPartAnchor {
  readonly center: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  readonly bounds: LocalBoxBounds;
}

export interface VehicleCompartments {
  readonly chassis: LocalBoxBounds;
  readonly engineBay: LocalBoxBounds;
  readonly cabin: LocalBoxBounds;
  readonly rearBay: LocalBoxBounds;
  readonly headlightL: LocalPartAnchor;
  readonly headlightR: LocalPartAnchor;
  readonly taillightL: LocalPartAnchor;
  readonly taillightR: LocalPartAnchor;
  readonly driverSeatLocal: readonly [number, number, number];
  readonly steerLocal: readonly [number, number, number];
  readonly steerRotX: number;
  readonly doorLocal: readonly [number, number, number];
}

function makeAnchor(cx: number, cy: number, cz: number, w: number, h: number, d: number): LocalPartAnchor {
  return {
    center: [cx, cy, cz],
    size: [w, h, d],
    bounds: {
      minX: cx - w * 0.5, maxX: cx + w * 0.5,
      minY: cy - h * 0.5, maxY: cy + h * 0.5,
      minZ: cz - d * 0.5, maxZ: cz + d * 0.5
    }
  };
}

function boxesOverlap(a: LocalBoxBounds, b: LocalBoxBounds, eps = 0.001): boolean {
  return (
    a.minX < b.maxX - eps && a.maxX > b.minX + eps &&
    a.minY < b.maxY - eps && a.maxY > b.minY + eps &&
    a.minZ < b.maxZ - eps && a.maxZ > b.minZ + eps
  );
}

/**
 * Local car-frame (-Z front) non-overlapping compartments & sockets.
 * Keeps engine, cabin, headlights, and taillights decoupled across files.
 */
export function getVehicleCompartments(spec: CarSpec): VehicleCompartments {
  const isPickup = spec.style === 'pickup';
  const roofH = isPickup ? 1.56 : 1.42;
  const aBottomZ = isPickup ? -spec.length * 0.22 : -spec.length * 0.24;
  const cBottomZ = isPickup ? spec.length * 0.06 : spec.length * 0.36;
  const seatZ = isPickup ? -0.04 : 0.06;
  const lowerW = spec.width * 0.78;
  const bayHalfW = spec.width * 0.28;
  const cabHalfW = spec.width * 0.37;
  const lightX = spec.width * 0.32;
  const frontZ = -spec.length * 0.51;
  const rearZ = spec.length * 0.51;

  return {
    chassis: {
      minX: -spec.width * 0.5, maxX: spec.width * 0.5,
      minY: 0.24, maxY: roofH,
      minZ: -spec.length * 0.52, maxZ: spec.length * 0.52
    },
    engineBay: {
      minX: -bayHalfW, maxX: bayHalfW,
      minY: 0.3, maxY: 0.7,
      minZ: -spec.length * 0.45, maxZ: aBottomZ - 0.04
    },
    cabin: {
      minX: -cabHalfW, maxX: cabHalfW,
      minY: 0.3, maxY: roofH - 0.04,
      minZ: aBottomZ, maxZ: cBottomZ
    },
    rearBay: {
      minX: -spec.width * 0.38, maxX: spec.width * 0.38,
      minY: 0.3, maxY: isPickup ? 0.86 : 0.72,
      minZ: cBottomZ + 0.04, maxZ: spec.length * 0.46
    },
    headlightL: makeAnchor(-lightX, 0.54, frontZ, 0.32, 0.12, 0.08),
    headlightR: makeAnchor(lightX, 0.54, frontZ, 0.32, 0.12, 0.08),
    taillightL: makeAnchor(-lightX, 0.54, rearZ, 0.32, 0.12, 0.08),
    taillightR: makeAnchor(lightX, 0.54, rearZ, 0.32, 0.12, 0.08),
    driverSeatLocal: [-spec.width * 0.19, 0.53, seatZ],
    steerLocal: [-spec.width * 0.19, 0.86, aBottomZ + 0.34],
    steerRotX: 0.42,
    doorLocal: [-lowerW * 0.51, 0.52, aBottomZ]
  };
}

export function validateVehicleCompartments(c: VehicleCompartments): string[] {
  const named: readonly (readonly [string, LocalBoxBounds])[] = [
    ['engineBay', c.engineBay],
    ['cabin', c.cabin],
    ['rearBay', c.rearBay],
    ['headlightL', c.headlightL.bounds],
    ['headlightR', c.headlightR.bounds],
    ['taillightL', c.taillightL.bounds],
    ['taillightR', c.taillightR.bounds]
  ];
  const issues: string[] = [];
  for (let i = 0; i < named.length; i++) {
    for (let j = i + 1; j < named.length; j++) {
      if (boxesOverlap(named[i][1], named[j][1])) {
        issues.push(`${named[i][0]} overlaps ${named[j][0]}`);
      }
    }
  }
  return issues;
}