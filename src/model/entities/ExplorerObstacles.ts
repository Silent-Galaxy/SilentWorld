import { chunkKey, worldToChunk } from '../../core/SpatialGrid3D.ts';
import type { ChunkModelData } from '../world/ChunkDataBuilder.ts';
import { sampleTerrainHeight } from '../world/TerrainSampler.ts';
import { WORLD_CONFIG } from '../world/WorldConfig.ts';
import { MILITARY_BASE, MILITARY_COLLIDER_BOXES } from '../world/data/MilitaryBaseLayout.ts';
import { WARDROBE_SITE, WARDROBE_WALLS } from '../world/data/WardrobeConfig.ts';
import { pushOutZooObstacles } from '../world/data/ZooNavigation.ts';
import { pushOutStableObstacles } from '../world/data/StableLayout.ts';
import { pushOutAmusementObstacles } from '../world/data/AmusementParkLayout.ts';
import { pushOutWildObstacles } from '../world/data/WildRocksLayout.ts';

export interface VehicleObstacleSource {
  getSnapshot(): { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number };
}

export interface PointObstacleSource {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sheltered?: boolean;
}

export interface NpcCarObstacle {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

export interface ExplorerObstacleEnv {
  readonly chunks: ReadonlyMap<string, ChunkModelData>;
  readonly vehicles: readonly VehicleObstacleSource[];
  npcCars?: readonly NpcCarObstacle[];
  readonly horse: PointObstacleSource;
  readonly horses?: readonly PointObstacleSource[];
  readonly helicopter: PointObstacleSource;
  ranchAnimals?: readonly { readonly x: number; readonly z: number; readonly radius?: number; readonly sheltered?: boolean }[];
  zooAnimals?: readonly { readonly x: number; readonly y: number; readonly z: number; readonly radius?: number; readonly sheltered?: boolean }[];
}

export interface MutableWalkerBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
}

function pushOutCircle(body: MutableWalkerBody, ox: number, oz: number, minDist: number): void {
  const dx = body.x - ox;
  const dz = body.z - oz;
  const dSq = dx * dx + dz * dz;
  if (dSq >= minDist * minDist) return;
  const d = Math.sqrt(dSq);
  const nx = d > 0.0001 ? dx / d : 1;
  const nz = d > 0.0001 ? dz / d : 0;
  body.x = ox + nx * minDist;
  body.z = oz + nz * minDist;
  const vn = body.vx * nx + body.vz * nz;
  if (vn < 0) {
    body.vx -= nx * vn;
    body.vz -= nz * vn;
  }
}

function pushOutObb(
  body: MutableWalkerBody,
  bx: number,
  bz: number,
  yaw: number,
  halfW: number,
  halfD: number
): void {
  const cos = Math.cos(-yaw);
  const sin = Math.sin(-yaw);
  const dx = body.x - bx;
  const dz = body.z - bz;
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  if (Math.abs(lx) >= halfW || Math.abs(lz) >= halfD) return;

  const penX = halfW - Math.abs(lx);
  const penZ = halfD - Math.abs(lz);
  let pushLx = 0;
  let pushLz = 0;
  let lnx = 0;
  let lnz = 0;
  if (penX < penZ) {
    lnx = lx >= 0 ? 1 : -1;
    pushLx = lnx * penX;
  } else {
    lnz = lz >= 0 ? 1 : -1;
    pushLz = lnz * penZ;
  }

  const wCos = Math.cos(yaw);
  const wSin = Math.sin(yaw);
  body.x += pushLx * wCos - pushLz * wSin;
  body.z += pushLx * wSin + pushLz * wCos;
  const wnx = lnx * wCos - lnz * wSin;
  const wnz = lnx * wSin + lnz * wCos;
  const vn = body.vx * wnx + body.vz * wnz;
  if (vn < 0) {
    body.vx -= wnx * vn;
    body.vz -= wnz * vn;
  }
}

export function pushOutAabb(
  body: MutableWalkerBody,
  bx: number,
  bz: number,
  halfW: number,
  halfD: number
): void {
  const dx = body.x - bx;
  const dz = body.z - bz;
  if (Math.abs(dx) >= halfW || Math.abs(dz) >= halfD) return;
  const penX = halfW - Math.abs(dx);
  const penZ = halfD - Math.abs(dz);
  if (penX < penZ) {
    const nx = dx >= 0 ? 1 : -1;
    body.x += nx * penX;
    if (body.vx * nx < 0) body.vx = 0;
  } else {
    const nz = dz >= 0 ? 1 : -1;
    body.z += nz * penZ;
    if (body.vz * nz < 0) body.vz = 0;
  }
}

export function resolveExplorerObstacles(
  body: MutableWalkerBody,
  radius: number,
  env?: ExplorerObstacleEnv
): void {
  if (body.y < WARDROBE_SITE.y + 3.4) {
    for (const w of WARDROBE_WALLS) {
      pushOutAabb(body, w.x, w.z, w.width * 0.5 + radius, w.depth * 0.5 + radius);
    }
  }
  if (Math.abs(body.x - MILITARY_BASE.x) < 42 && Math.abs(body.z - MILITARY_BASE.z) < 34) {
    for (const b of MILITARY_COLLIDER_BOXES) {
      if (b.id === 'ramp' || b.id === 'hangar_roof') continue;
      if (body.y >= b.y + b.h * 0.5 - 0.55) continue;
      pushOutAabb(body, b.x, b.z, b.w * 0.5 + radius, b.d * 0.5 + radius);
    }
  }
  pushOutZooObstacles(body, radius);
  pushOutStableObstacles(body, radius);
  pushOutAmusementObstacles(body, radius);
  pushOutWildObstacles(body, radius);

  if (!env) return;

  const { cx, cz } = worldToChunk(body.x, body.z, WORLD_CONFIG.chunkSize);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const chunk = env.chunks.get(chunkKey(cx + dx, cz + dz));
      if (!chunk) continue;
      for (const t of chunk.trees) {
        if (body.y > t.y + 6.5 * t.scale) continue;
        pushOutCircle(body, t.x, t.z, 0.32 * t.scale + radius);
      }
      for (const l of chunk.lamps) {
        if (body.y > l.y + 5.6) continue;
        pushOutCircle(body, l.x, l.z, 0.24 + radius);
      }
    }
  }

  for (const v of env.vehicles) {
    const vs = v.getSnapshot();
    if (body.y > vs.y + 1.8) continue;
    pushOutObb(body, vs.x, vs.z, vs.yaw, 1.02 + radius, 2.32 + radius);
  }
  if (env.npcCars) {
    for (const nc of env.npcCars) {
      if (body.y <= nc.y + 1.6) pushOutObb(body, nc.x, nc.z, nc.yaw, 0.94 + radius, 2.05 + radius);
    }
  }
  const horses = env.horses ?? [env.horse];
  for (const h of horses) {
    if (h.sheltered) continue;
    if (body.y <= h.y + 1.85) pushOutCircle(body, h.x, h.z, 0.85 + radius);
  }
  const pushAnimalPool = (list?: readonly { readonly x: number; readonly y?: number; readonly z: number; readonly radius?: number; readonly sheltered?: boolean }[]): void => {
    if (!list) return;
    for (const an of list) {
      if (an.sheltered) continue;
      if (Math.abs(body.y - (an.y ?? 0)) <= 1.65) pushOutCircle(body, an.x, an.z, (an.radius ?? 0.65) + radius);
    }
  };
  if (body.y <= 2.6) pushAnimalPool(env.ranchAnimals);
  pushAnimalPool(env.zooAnimals);
  if (body.y <= env.helicopter.y + 2.7 && env.helicopter.y - sampleTerrainHeight(env.helicopter.x, env.helicopter.z) < 2.2) {
    pushOutCircle(body, env.helicopter.x, env.helicopter.z, 2.25 + radius);
  }
}