import { pushOutAabb, type MutableWalkerBody } from '../../entities/ExplorerObstacles.ts';

export interface StableColliderBox {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
  readonly d: number;
}

export const STABLE_PADDOCK_BOUNDS = {
  minX: 40.86,
  maxX: 82.0,
  minZ: 11.0,
  maxZ: 40.5,
  gateZMin: 22.85,
  gateZMax: 28.45,
  centerX: 52.36,
  centerZ: 25.65
} as const;

export const STABLE_GATE_POINT = { x: 40.86, z: 25.65 } as const;
export const BROOM_STAND_POS = { x: 40.1, z: 22.3 } as const;

export const STABLE_HAY_SPOTS: readonly { readonly x: number; readonly z: number; readonly w: number; readonly d: number }[] = [
  { x: 55.56, z: 19.85, w: 1.3, d: 0.85 },
  { x: 55.76, z: 31.65, w: 1.2, d: 0.85 },
  { x: 72.5, z: 16.5, w: 1.6, d: 0.9 }
];

export const STABLE_WATER_SPOTS: readonly { readonly x: number; readonly z: number; readonly w: number; readonly d: number }[] = [
  { x: 53.86, z: 21.05, w: 0.95, d: 2.3 },
  { x: 73.0, z: 34.5, w: 2.2, d: 0.95 }
];

export const STABLE_REST_SPOTS: readonly (readonly [number, number])[] = [
  [49.2, 26.0],
  [69.5, 25.5],
  [76.2, 21.2],
  [75.8, 31.5],
  [69.2, 34.0]
];

export const STABLE_BARN_STALLS: readonly {
  readonly inside: readonly [number, number];
  readonly door: readonly [number, number];
  readonly exit: readonly [number, number];
}[] = [
  { inside: [61.2, 20.6], door: [56.2, 20.6], exit: [52.5, 20.6] },
  { inside: [61.2, 25.6], door: [56.2, 25.6], exit: [52.5, 25.6] },
  { inside: [61.2, 30.6], door: [56.2, 30.6], exit: [52.5, 30.6] }
];

export const STABLE_COLLIDER_BOXES: readonly StableColliderBox[] = [
  { id: 'barn_east', x: 63.56, y: 1.7, z: 25.65, w: 0.4, h: 3.4, d: 15.4 },
  { id: 'barn_north', x: 60.21, y: 1.7, z: 18.15, w: 6.7, h: 3.4, d: 0.4 },
  { id: 'barn_south', x: 60.21, y: 1.7, z: 33.15, w: 6.7, h: 3.4, d: 0.4 },
  { id: 'stall_div_n', x: 60.96, y: 0.65, z: 23.15, w: 4.8, h: 1.3, d: 0.18 },
  { id: 'stall_div_s', x: 60.96, y: 0.65, z: 28.15, w: 4.8, h: 1.3, d: 0.18 },
  { id: 'fence_north', x: 61.43, y: 0.65, z: 11.0, w: 41.14, h: 1.3, d: 0.24 },
  { id: 'fence_south', x: 61.43, y: 0.65, z: 40.5, w: 41.14, h: 1.3, d: 0.24 },
  { id: 'fence_east', x: 82.0, y: 0.65, z: 25.75, w: 0.24, h: 1.3, d: 29.5 },
  { id: 'fence_west_n', x: 40.86, y: 0.65, z: 16.92, w: 0.24, h: 1.3, d: 11.85 },
  { id: 'fence_west_s', x: 40.86, y: 0.65, z: 34.48, w: 0.24, h: 1.3, d: 12.05 },
  { id: 'hay_n', x: 55.56, y: 0.55, z: 19.85, w: 1.3, h: 1.1, d: 0.85 },
  { id: 'hay_s', x: 55.76, y: 0.4, z: 31.65, w: 1.2, h: 0.8, d: 0.85 },
  { id: 'hay_e', x: 72.5, y: 0.45, z: 16.5, w: 1.6, h: 0.9, d: 0.9 },
  { id: 'trough_c', x: 53.86, y: 0.25, z: 21.05, w: 0.95, h: 0.5, d: 2.3 },
  { id: 'trough_e', x: 73.0, y: 0.25, z: 34.5, w: 2.2, h: 0.5, d: 0.95 }
];

export function pushOutStableObstacles(body: MutableWalkerBody, radius: number): void {
  const b = STABLE_PADDOCK_BOUNDS;
  if (body.x < b.minX - 1.5 || body.x > b.maxX + 1.6 || body.z < b.minZ - 1.5 || body.z > b.maxZ + 1.5) return;
  for (const b of STABLE_COLLIDER_BOXES) {
    if (body.y >= b.y + b.h * 0.5 + 0.1) continue;
    pushOutAabb(body, b.x, b.z, b.w * 0.5 + radius, b.d * 0.5 + radius);
  }
}

const hullScratch: MutableWalkerBody = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };

export function pushOutStableHorseHull(
  x: number, y: number, z: number, yaw: number,
  hullRadius = 0.62, frontOff = 0.78, backOff = 0.72, clampPaddock = true
): { readonly x: number; readonly z: number } {
  const b = STABLE_PADDOCK_BOUNDS;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  let cx = x;
  let cz = z;

  for (let pass = 0; pass < 3; pass++) {
    for (const off of [0, frontOff, -backOff]) {
      hullScratch.x = cx + fx * off;
      hullScratch.y = y;
      hullScratch.z = cz + fz * off;
      hullScratch.vx = 0;
      hullScratch.vz = 0;
      pushOutStableObstacles(hullScratch, hullRadius);
      if (clampPaddock) {
        if (hullScratch.x < b.minX + hullRadius + 0.18) hullScratch.x = b.minX + hullRadius + 0.18;
        if (hullScratch.x > b.maxX - hullRadius - 0.18) hullScratch.x = b.maxX - hullRadius - 0.18;
        if (hullScratch.z < b.minZ + hullRadius + 0.18) hullScratch.z = b.minZ + hullRadius + 0.18;
        if (hullScratch.z > b.maxZ - hullRadius - 0.18) hullScratch.z = b.maxZ - hullRadius - 0.18;
      }
      cx = hullScratch.x - fx * off;
      cz = hullScratch.z - fz * off;
    }
  }
  return { x: cx, z: cz };
}