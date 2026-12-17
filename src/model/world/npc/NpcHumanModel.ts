import { pushOutAabb } from '../../entities/ExplorerObstacles.ts';
import { ROAD_SEGMENTS } from '../data/SurfaceZones.ts';
import { WARDROBE_SITE, WARDROBE_WALLS } from '../data/WardrobeConfig.ts';
import { ZOO_BOUNDS, ZOO_COLLIDER_BOXES } from '../data/ZooLayout.ts';
import { distanceToSegment2D, sampleTerrainHeight } from '../TerrainSampler.ts';
import { normAngle } from './NpcRoutes.ts';
import {
  createInitialWalkers,
  type NpcActivity,
  type NpcPersonSnapshot,
  type NpcWalkerAgent
} from './NpcWalkerRoster.ts';
import type { TrafficCarAgent } from './TrafficCarModel.ts';

export { createInitialWalkers, type NpcActivity, type NpcPersonSnapshot, type NpcWalkerAgent };

function isOnRoadway(x: number, z: number): boolean {
  const r = Math.hypot(x, z);
  if (r > 25.0 && r < 37.6) return true;
  for (const seg of ROAD_SEGMENTS) {
    if (distanceToSegment2D(x, z, seg.x1, seg.z1, seg.x2, seg.z2) < seg.width * 0.5 + 0.4) return true;
  }
  return false;
}

export function tickNpcWalkers(
  walkers: NpcWalkerAgent[],
  dt: number,
  player: { readonly x: number; readonly z: number },
  cars: readonly TrafficCarAgent[],
  obstacles: readonly { readonly x: number; readonly z: number }[]
): void {
  for (let i = 0; i < walkers.length; i++) {
    tickSingleWalker(walkers[i], i, walkers, dt, player, cars, obstacles);
  }
}

function tickSingleWalker(
  w: NpcWalkerAgent, selfIdx: number, allWalkers: readonly NpcWalkerAgent[], dt: number,
  player: { readonly x: number; readonly z: number }, cars: readonly TrafficCarAgent[],
  obstacles: readonly { readonly x: number; readonly z: number }[]
): void {
  w.phaseClock += dt;
  w.waveCooldown = Math.max(0, w.waveCooldown - dt);
  w.waveTimer = Math.max(0, w.waveTimer - dt);

  const playerDist = Math.hypot(player.x - w.x, player.z - w.z);
  const playerYaw = Math.atan2(-(player.x - w.x), -(player.z - w.z));
  if (playerDist < 5.5 && w.baseActivity !== 'jog' && w.waveCooldown <= 0 && w.waveTimer <= 0) {
    w.waveTimer = 2.6;
    w.waveCooldown = 14.0;
  }

  let dodgeX = 0;
  let dodgeZ = 0;
  for (const c of cars) {
    if (c.speed < 2.2) continue;
    const dx = w.x - c.x;
    const dz = w.z - c.z;
    if (Math.hypot(dx, dz) > 9.5) continue;
    const cfx = Math.sin(c.yaw);
    const cfz = Math.cos(c.yaw);
    const ahead = dx * cfx + dz * cfz;
    const side = dx * cfz - dz * cfx;
    if (ahead > 0 && ahead < 9.5 && Math.abs(side) < 3.1) {
      const sign = side >= 0 ? 1 : -1;
      dodgeX += cfz * sign;
      dodgeZ -= cfx * sign;
    }
  }
  if (dodgeX !== 0 || dodgeZ !== 0) {
    const dLen = Math.hypot(dodgeX, dodgeZ);
    const ux = dodgeX / dLen;
    const uz = dodgeZ / dLen;
    w.yaw = normAngle(w.yaw + normAngle(Math.atan2(-ux, -uz) - w.yaw) * Math.min(1, dt * 12));
    w.lookYaw = w.yaw;
    w.speed = 3.9;
    w.x += ux * w.speed * dt;
    w.z += uz * w.speed * dt;
    w.y = sampleTerrainHeight(w.x, w.z);
    w.stridePhase += w.speed * 1.9 * dt;
    w.activity = 'dodge';
    return;
  }

  if (w.waveTimer > 0) {
    w.speed *= Math.max(0, 1 - dt * 10);
    w.yaw = normAngle(w.yaw + normAngle(playerYaw - w.yaw) * Math.min(1, dt * 6));
    w.lookYaw = playerYaw;
    if (w.speed > 0.02) w.y = sampleTerrainHeight(w.x, w.z);
    w.activity = 'wave';
    return;
  }

  if (w.path.length <= 1) {
    w.speed = 0;
    const baseYaw = w.lookAt ? Math.atan2(-(w.lookAt[0] - w.x), -(w.lookAt[1] - w.z)) : w.yaw;
    const targetYaw = playerDist < 8.5 ? playerYaw : baseYaw;
    w.yaw = normAngle(w.yaw + normAngle(targetYaw - w.yaw) * Math.min(1, dt * 4));
    w.lookYaw = playerDist < 10 ? playerYaw : normAngle(baseYaw + Math.sin(w.phaseClock * 0.7) * 0.28);
    w.activity = w.baseActivity;
    return;
  }

  if (w.pauseTimer > 0) {
    w.pauseTimer = Math.max(0, w.pauseTimer - dt);
    w.speed *= Math.max(0, 1 - dt * 10);
    if (w.lookAt && (w.baseActivity === 'watch' || w.baseActivity === 'tend')) {
      const ly = Math.atan2(-(w.lookAt[0] - w.x), -(w.lookAt[1] - w.z));
      w.yaw = normAngle(w.yaw + normAngle(ly - w.yaw) * Math.min(1, dt * 4));
    }
    w.lookYaw = playerDist < 8 ? playerYaw : normAngle(w.yaw + Math.sin(w.phaseClock * 1.1) * 0.45);
    if (w.speed > 0.02) w.y = sampleTerrainHeight(w.x, w.z);
    w.activity = w.baseActivity === 'tend' ? 'tend' : w.baseActivity === 'watch' ? 'watch' : 'idle';
    return;
  }

  const tgt = w.path[w.wpIdx];
  const dx = tgt[0] - w.x;
  const dz = tgt[1] - w.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1.15) {
    w.wpIdx = (w.wpIdx + 1) % w.path.length;
    if (w.baseActivity === 'tend' || w.baseActivity === 'watch') w.pauseTimer = 3.6;
    else if (w.baseActivity === 'walk' && Math.sin(w.phaseClock * 1.7 + selfIdx) > 0.72) w.pauseTimer = 2.6;
    return;
  }

  let dirX = dx / dist;
  let dirZ = dz / dist;
  if (!isOnRoadway(w.x, w.z) && isOnRoadway(w.x + dirX * 2.2, w.z + dirZ * 2.2)) {
    const carNear = cars.find((c) => Math.hypot(c.x - w.x, c.z - w.z) < 22 && c.speed > 1.2);
    if (carNear) {
      w.speed *= Math.max(0, 1 - dt * 12);
      w.lookYaw = Math.atan2(-(carNear.x - w.x), -(carNear.z - w.z));
      if (w.speed > 0.02) w.y = sampleTerrainHeight(w.x, w.z);
      w.activity = 'wait';
      return;
    }
  }

  for (let j = 0; j < allWalkers.length; j++) {
    if (j === selfIdx) continue;
    const o = allWalkers[j];
    const sd = Math.hypot(w.x - o.x, w.z - o.z);
    if (sd > 0.01 && sd < 1.45) {
      dirX += ((w.x - o.x) / sd) * (1.45 - sd) * 0.9;
      dirZ += ((w.z - o.z) / sd) * (1.45 - sd) * 0.9;
    }
  }
  for (const o of obstacles) {
    const sd = Math.hypot(w.x - o.x, w.z - o.z);
    if (sd > 0.01 && sd < 2.6) {
      dirX += ((w.x - o.x) / sd) * (2.6 - sd) * 1.1;
      dirZ += ((w.z - o.z) / sd) * (2.6 - sd) * 1.1;
    }
  }
  if (Math.abs(w.x - WARDROBE_SITE.x) < 8 && Math.abs(w.z - WARDROBE_SITE.z) < 8) {
    const wb = { x: w.x, y: w.y, z: w.z, vx: dirX, vz: dirZ };
    for (const wall of WARDROBE_WALLS) pushOutAabb(wb, wall.x, wall.z, wall.width * 0.5 + 0.7, wall.depth * 0.5 + 0.7);
    dirX = wb.vx;
    dirZ = wb.vz;
    w.x = wb.x;
    w.z = wb.z;
  }
  if (w.x >= ZOO_BOUNDS.minX - 2 && w.x <= ZOO_BOUNDS.maxX + 2 && w.z >= ZOO_BOUNDS.minZ - 2 && w.z <= ZOO_BOUNDS.maxZ + 2) {
    const zb = { x: w.x, y: w.y, z: w.z, vx: dirX, vz: dirZ };
    for (const wall of ZOO_COLLIDER_BOXES) pushOutAabb(zb, wall.x, wall.z, wall.w * 0.5 + 0.45, wall.d * 0.5 + 0.45);
    dirX = zb.vx;
    dirZ = zb.vz;
    w.x = zb.x;
    w.z = zb.z;
  }

  const nLen = Math.max(0.01, Math.hypot(dirX, dirZ));
  dirX /= nLen;
  dirZ /= nLen;
  w.yaw = normAngle(w.yaw + normAngle(Math.atan2(-dirX, -dirZ) - w.yaw) * Math.min(1, dt * 8));
  w.lookYaw = playerDist < 7 ? playerYaw : w.yaw;
  w.speed += (w.baseSpeed - w.speed) * Math.min(1, dt * 8);
  w.x += dirX * w.speed * dt;
  w.z += dirZ * w.speed * dt;
  w.y = sampleTerrainHeight(w.x, w.z);
  w.stridePhase += w.speed * 1.78 * dt;
  w.activity = w.baseActivity === 'jog' ? 'jog' : 'walk';
}
