import { normAngle } from '../../../core/MathUtils.ts';
import { pushOutAabb } from '../../entities/ExplorerObstacles.ts';
import { pushOutStableObstacles } from '../data/StableLayout.ts';
import { ROAD_SEGMENTS } from '../data/SurfaceZones.ts';
import { WARDROBE_SITE, WARDROBE_WALLS } from '../data/WardrobeConfig.ts';
import { pushOutZooObstacles } from '../data/ZooNavigation.ts';
import { distanceToSegment2D, sampleTerrainHeight } from '../TerrainSampler.ts';
import { sampleWaterwayBridgeDeck } from '../WaterwayLayout.ts';
import type { HorseNpcTarget, NpcWalkerAgent } from './NpcWalkerRoster.ts';
import type { TrafficCarAgent } from './TrafficCarModel.ts';

export function isOnRoadway(x: number, z: number): boolean {
  const rSq = x * x + z * z;
  if (rSq > 625.0 && rSq < 1413.76) return true;
  if (Math.abs(x) > 265 && Math.abs(z) > 16) return false;
  if (Math.abs(z) > 265 && Math.abs(x) > 16) return false;
  for (const seg of ROAD_SEGMENTS) {
    if (distanceToSegment2D(x, z, seg.x1, seg.z1, seg.x2, seg.z2) < seg.width * 0.5 + 0.4) return true;
  }
  return false;
}

export function updateNpcTerrainY(w: NpcWalkerAgent, force = false): void {
  if (!force && Math.abs(w.x - w.lastHeightX) + Math.abs(w.z - w.lastHeightZ) < 0.05) return;
  w.y = sampleWaterwayBridgeDeck(w.x, w.z, sampleTerrainHeight(w.x, w.z), w.y);
  w.lastHeightX = w.x;
  w.lastHeightZ = w.z;
}

export function pushOutFromHorses(w: NpcWalkerAgent, horses: readonly HorseNpcTarget[]): void {
  const minR = 0.72;
  const minRSq = minR * minR;
  for (const h of horses) {
    if (Math.abs(w.x - h.x) > 2.2 || Math.abs(w.z - h.z) > 2.2) continue;
    const fx = Math.sin(h.yaw);
    const fz = Math.cos(h.yaw);
    for (const off of [0.56, -0.56]) {
      const cx = h.x + fx * off;
      const cz = h.z + fz * off;
      const dx = w.x - cx;
      const dz = w.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < minRSq) {
        const d = Math.sqrt(dSq);
        const nx = d > 0.001 ? dx / d : fz;
        const nz = d > 0.001 ? dz / d : -fx;
        w.x = cx + nx * minR;
        w.z = cz + nz * minR;
        updateNpcTerrainY(w, true);
      }
    }
  }
}

export function steerAroundHorses(w: NpcWalkerAgent, horses: readonly HorseNpcTarget[], dir: { x: number; z: number }): void {
  for (const h of horses) {
    const dx = w.x - h.x;
    const dz = w.z - h.z;
    const dSq = dx * dx + dz * dz;
    if (dSq > 0.0001 && dSq < 9.0) {
      const d = Math.sqrt(dSq);
      const fx = Math.sin(h.yaw);
      const fz = Math.cos(h.yaw);
      const side = dx * fz - dz * fx >= 0 ? 1 : -1;
      const push = (3.0 - d) * 1.25;
      dir.x += ((dx / d) * 0.65 + fz * side * 1.1) * push;
      dir.z += ((dz / d) * 0.65 - fx * side * 1.1) * push;
    }
  }
}

export function updateDodgeState(
  w: NpcWalkerAgent,
  dt: number,
  player: { readonly x: number; readonly z: number; readonly speed?: number },
  cars: readonly TrafficCarAgent[],
  horses: readonly HorseNpcTarget[]
): boolean {
  let accX = 0;
  let accZ = 0;

  for (const c of cars) {
    if (c.speed < 2.2) continue;
    const dx = w.x - c.x;
    const dz = w.z - c.z;
    if (dx * dx + dz * dz > 90.25) continue;
    const cfx = Math.sin(c.yaw);
    const cfz = Math.cos(c.yaw);
    const ahead = dx * cfx + dz * cfz;
    const side = dx * cfz - dz * cfx;
    if (ahead > 0 && ahead < 9.5 && Math.abs(side) < 3.1) {
      const sign = side >= 0 ? 1 : -1;
      accX += cfz * sign;
      accZ -= cfx * sign;
    }
  }

  for (const h of horses) {
    if (Math.abs(h.speedMs) < 1.8) continue;
    const dx = w.x - h.x;
    const dz = w.z - h.z;
    if (dx * dx + dz * dz > 72.25) continue;
    const fx = Math.sin(h.yaw) * Math.sign(h.speedMs);
    const fz = Math.cos(h.yaw) * Math.sign(h.speedMs);
    const ahead = dx * fx + dz * fz;
    const side = dx * fz - dz * fx;
    if (ahead > -0.5 && ahead < 8.5 && Math.abs(side) < 2.8) {
      const sign = side >= 0 ? 1 : -1;
      accX += fz * sign * 1.2;
      accZ -= fx * sign * 1.2;
    }
  }

  if ((player.speed ?? 0) > 5.8) {
    const dx = w.x - player.x;
    const dz = w.z - player.z;
    const dSq = dx * dx + dz * dz;
    if (dSq > 0.01 && dSq < 11.5) {
      const d = Math.sqrt(dSq);
      accX += (dx / d) * 0.95;
      accZ += (dz / d) * 0.95;
    }
  }

  if (accX !== 0 || accZ !== 0) {
    const len = Math.hypot(accX, accZ);
    w.dodgeX = accX / len;
    w.dodgeZ = accZ / len;
    w.dodgeTimer = 0.65;
    w.partnerId = null;
  } else if (w.dodgeTimer > 0) {
    w.dodgeTimer = Math.max(0, w.dodgeTimer - dt);
  }

  if (w.dodgeTimer <= 0) return false;
  w.yaw = normAngle(w.yaw + normAngle(Math.atan2(-w.dodgeX, -w.dodgeZ) - w.yaw) * Math.min(1, dt * 12));
  w.lookYaw = w.yaw;
  w.speed = 3.6;
  w.x += w.dodgeX * w.speed * dt;
  w.z += w.dodgeZ * w.speed * dt;
  w.stridePhase += w.speed * 1.85 * dt;
  w.activity = 'dodge';
  return true;
}

export function applyStaticAndDynamicSeparation(
  w: NpcWalkerAgent,
  selfIdx: number,
  allWalkers: readonly NpcWalkerAgent[],
  obstacles: readonly { readonly x: number; readonly z: number }[],
  dir: { x: number; z: number },
  ranchAnimals: readonly { readonly x: number; readonly z: number; readonly radius?: number }[] = [],
  obstacleRange = 2.4
): void {
  for (let j = 0; j < allWalkers.length; j++) {
    if (j === selfIdx) continue;
    const o = allWalkers[j];
    const dx = w.x - o.x;
    const dz = w.z - o.z;
    const dSq = dx * dx + dz * dz;
    if (dSq > 0.0001 && dSq < 1.96) {
      const sd = Math.sqrt(dSq);
      const push = (1.4 - sd) * 0.95;
      dir.x += (dx / sd) * push;
      dir.z += (dz / sd) * push;
    }
  }
  const obsRangeSq = obstacleRange * obstacleRange;
  for (const o of obstacles) {
    const dx = w.x - o.x;
    const dz = w.z - o.z;
    const dSq = dx * dx + dz * dz;
    if (dSq > 0.0001 && dSq < obsRangeSq) {
      const sd = Math.sqrt(dSq);
      const push = (obstacleRange - sd) * 0.95;
      dir.x += (dx / sd) * push;
      dir.z += (dz / sd) * push;
    }
  }
  if (w.x >= 32 && w.x <= 78 && w.z >= 9 && w.z <= 43) {
    for (const ra of ranchAnimals) {
      const minD = (ra.radius ?? 0.65) + 0.55;
      const dx = w.x - ra.x;
      const dz = w.z - ra.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > 0.0001 && dSq < (minD + 0.8) * (minD + 0.8)) {
        const sd = Math.sqrt(dSq);
        const push = (minD + 0.8 - sd) * 1.15;
        dir.x += (dx / sd) * push;
        dir.z += (dz / sd) * push;
        if (sd < minD) {
          w.x = ra.x + (dx / sd) * minD;
          w.z = ra.z + (dz / sd) * minD;
        }
      }
    }
    const sb = { x: w.x, y: w.y, z: w.z, vx: dir.x, vz: dir.z };
    pushOutStableObstacles(sb, 0.36);
    dir.x = sb.vx; dir.z = sb.vz; w.x = sb.x; w.z = sb.z;
  }
  if (Math.abs(w.x - WARDROBE_SITE.x) < 8 && Math.abs(w.z - WARDROBE_SITE.z) < 8) {
    const wb = { x: w.x, y: w.y, z: w.z, vx: dir.x, vz: dir.z };
    for (const wall of WARDROBE_WALLS) pushOutAabb(wb, wall.x, wall.z, wall.width * 0.5 + 0.55, wall.depth * 0.5 + 0.55);
    dir.x = wb.vx; dir.z = wb.vz; w.x = wb.x; w.z = wb.z;
  }
  const zb = { x: w.x, y: w.y, z: w.z, vx: dir.x, vz: dir.z };
  pushOutZooObstacles(zb, 0.42);
  dir.x = zb.vx; dir.z = zb.vz; w.x = zb.x; w.z = zb.z;
}