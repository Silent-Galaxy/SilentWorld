import { pushOutAabb, type MutableWalkerBody } from '../../entities/ExplorerObstacles.ts';

export interface ParkColliderBox {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
  readonly d: number;
}

export interface ParkStallSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly accentHex: number;
}

const CX = 686;
const CZ = -583;
const GY = 34.5;

export const AMUSEMENT_PARK = {
  x: CX,
  z: CZ,
  groundY: GY,
  minX: CX - 50,
  maxX: CX + 50,
  minZ: CZ - 46,
  maxZ: CZ + 46,
  ferrisPos: { x: CX, z: CZ + 24 },
  carouselPos: { x: CX - 24, z: CZ + 10 },
  piratePos: { x: CX + 24, z: CZ + 10 },
  swingPos: { x: CX + 24, z: CZ - 22 },
  dropPos: { x: CX - 24, z: CZ - 22 },
  westGateZ: { min: CZ - 6, max: CZ + 6 },
  southGateX: { min: CX - 6, max: CX + 6 }
} as const;

export const AMUSEMENT_STALLS: readonly ParkStallSpec[] = [
  { id: 'stall_candy', x: CX - 12, z: CZ - 37, accentHex: 0xd94f8f },
  { id: 'stall_popcorn', x: CX, z: CZ - 37, accentHex: 0xcf3644 },
  { id: 'stall_games', x: CX + 12, z: CZ - 37, accentHex: 0x2663c7 }
];

const wall = (id: string, x: number, z: number, w: number, h: number, d: number): ParkColliderBox => ({
  id, x, y: GY + h * 0.5, z, w, h, d
});

export const AMUSEMENT_COLLIDER_BOXES: readonly ParkColliderBox[] = [
  // Perimeter curb walls (12m open West Gate toward city & 12m South Gate)
  wall('park_wall_n', CX, CZ - 46, 100, 1.05, 0.6),
  wall('park_wall_e', CX + 50, CZ, 0.6, 1.05, 92),
  wall('park_wall_w_n', CX - 50, CZ - 26, 0.6, 1.05, 40),
  wall('park_wall_w_s', CX - 50, CZ + 26, 0.6, 1.05, 40),
  wall('park_wall_s_w', CX - 28, CZ + 46, 44, 1.05, 0.6),
  wall('park_wall_s_e', CX + 28, CZ + 46, 44, 1.05, 0.6),

  // Entrance arch towers & ticket booth
  wall('park_gate_w_n', CX - 50, CZ - 6.5, 1.6, 9.0, 1.6),
  wall('park_gate_w_s', CX - 50, CZ + 6.5, 1.6, 9.0, 1.6),
  wall('park_ticket_booth', CX - 43, CZ + 11, 3.4, 3.0, 2.8),

  // Ride base pedestals (walkways kept wide open around central spawn plaza)
  wall('park_ferris_base', CX, CZ + 24, 13.0, 1.4, 6.2),
  wall('park_carousel_base', CX - 24, CZ + 10, 10.6, 1.2, 10.6),
  wall('park_pirate_base', CX + 24, CZ + 10, 13.0, 1.4, 6.4),
  wall('park_swing_base', CX + 24, CZ - 22, 5.2, 2.2, 5.2),
  wall('park_drop_base', CX - 24, CZ - 22, 5.4, 2.2, 5.4),

  // North carnival food & game stalls
  wall('stall_candy', CX - 12, CZ - 37, 6.0, 3.4, 4.2),
  wall('stall_popcorn', CX, CZ - 37, 6.0, 3.4, 4.2),
  wall('stall_games', CX + 12, CZ - 37, 6.0, 3.4, 4.2)
];

export function pushOutAmusementObstacles(body: MutableWalkerBody, radius: number): void {
  const p = AMUSEMENT_PARK;
  if (body.x < p.minX - 2 || body.x > p.maxX + 2 || body.z < p.minZ - 2 || body.z > p.maxZ + 2) return;
  for (const b of AMUSEMENT_COLLIDER_BOXES) {
    if (body.y >= b.y + b.h * 0.5 + 0.15) continue;
    pushOutAabb(body, b.x, b.z, b.w * 0.5 + radius, b.d * 0.5 + radius);
  }
}