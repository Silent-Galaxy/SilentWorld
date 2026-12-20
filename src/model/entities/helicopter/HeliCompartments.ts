import type { LocalBoxBounds } from '../vehicle/VehicleCompartments.ts';

export interface HeliCompartments {
  readonly physicsHullHalf: readonly [number, number, number];
  readonly physicsHullCenterY: number;
  readonly skids: LocalBoxBounds;
  readonly cabin: LocalBoxBounds;
  readonly turbineBay: LocalBoxBounds;
  readonly wingL: LocalBoxBounds;
  readonly wingR: LocalBoxBounds;
  readonly tailBoom: LocalBoxBounds;
  readonly tailTip: LocalBoxBounds;
  readonly mainRotorDisc: LocalBoxBounds;
  readonly tailRotorDisc: LocalBoxBounds;
  readonly mainRotorCenter: readonly [number, number, number];
  readonly mainRotorRadius: number;
  readonly tailRotorCenter: readonly [number, number, number];
  readonly tailRotorRadius: number;
  readonly pilotSeatLocal: readonly [number, number, number];
  readonly beaconLocal: readonly [number, number, number];
}

function boxesOverlap(a: LocalBoxBounds, b: LocalBoxBounds, eps = 0.001): boolean {
  return (
    a.minX < b.maxX - eps && a.maxX > b.minX + eps &&
    a.minY < b.maxY - eps && a.maxY > b.minY + eps &&
    a.minZ < b.maxZ - eps && a.maxZ > b.minZ + eps
  );
}

/**
 * Local helicopter-frame (-Z nose forward, +Z tail boom) non-overlapping compartments.
 */
export const HELI_COMPARTMENTS: HeliCompartments = {
  physicsHullHalf: [1.15, 0.95, 2.45],
  physicsHullCenterY: 0.95,
  skids: { minX: -0.95, maxX: 0.95, minY: 0.01, maxY: 0.86, minZ: -2.15, maxZ: 1.65 },
  cabin: { minX: -0.85, maxX: 0.85, minY: 0.88, maxY: 1.96, minZ: -2.25, maxZ: 1.25 },
  turbineBay: { minX: -0.7, maxX: 0.7, minY: 1.98, maxY: 2.39, minZ: -0.6, maxZ: 1.28 },
  wingL: { minX: -1.9, maxX: -0.96, minY: 0.88, maxY: 1.35, minZ: -0.85, maxZ: 0.5 },
  wingR: { minX: 0.96, maxX: 1.9, minY: 0.88, maxY: 1.35, minZ: -0.85, maxZ: 0.5 },
  tailBoom: { minX: -0.32, maxX: 0.32, minY: 1.24, maxY: 1.88, minZ: 1.3, maxZ: 5.1 },
  tailTip: { minX: -0.13, maxX: 0.13, minY: 1.43, maxY: 1.69, minZ: 5.12, maxZ: 5.98 },
  mainRotorDisc: { minX: -4.65, maxX: 4.65, minY: 2.41, maxY: 2.75, minZ: -4.8, maxZ: 4.5 },
  tailRotorDisc: { minX: 0.14, maxX: 0.24, minY: 1.4, maxY: 2.9, minZ: 5.2, maxZ: 6.7 },
  mainRotorCenter: [0, 2.58, -0.15],
  mainRotorRadius: 4.65,
  tailRotorCenter: [0.18, 2.15, 5.95],
  tailRotorRadius: 0.75,
  pilotSeatLocal: [0.24, 1.06, -0.72],
  beaconLocal: [0, 2.68, 5.85]
};

export function validateHeliCompartments(c: HeliCompartments): string[] {
  const named: readonly (readonly [string, LocalBoxBounds])[] = [
    ['skids', c.skids],
    ['cabin', c.cabin],
    ['turbineBay', c.turbineBay],
    ['wingL', c.wingL],
    ['wingR', c.wingR],
    ['tailBoom', c.tailBoom],
    ['tailTip', c.tailTip],
    ['mainRotorDisc', c.mainRotorDisc],
    ['tailRotorDisc', c.tailRotorDisc]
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