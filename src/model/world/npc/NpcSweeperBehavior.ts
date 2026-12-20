import { BROOM_STAND_POS } from '../data/StableLayout.ts';
import {
  computeStablePortalWaypoint,
  hasStableWallLineOfSight,
  isInsideStablePaddock
} from '../data/StableNavigation.ts';
import type { HorseWasteSpot } from '../HorseWasteTracker.ts';
import type { BroomPropSnapshot } from '../WorldTypes.ts';
import { normAngle, sampleLoopLookAhead } from './NpcRoutes.ts';
import { applyStaticAndDynamicSeparation, updateNpcTerrainY } from './NpcSteering.ts';
import type { NpcWalkerAgent } from './NpcWalkerRoster.ts';

const SWEEP_DETECT_RADIUS_SQ = 115 * 115;
const steerBuf = { x: 0, z: 0 };
const navBuf = { x: 0, z: 0 };

function pickNearestWasteSpot(w: NpcWalkerAgent, spots: readonly HorseWasteSpot[]): HorseWasteSpot | null {
  let best: HorseWasteSpot | null = null;
  let bestScore = SWEEP_DETECT_RADIUS_SQ;
  for (const sp of spots) {
    if (sp.cleanProgress >= 1) continue;
    const dSq = (sp.x - w.x) ** 2 + (sp.z - w.z) ** 2;
    if (dSq >= SWEEP_DETECT_RADIUS_SQ) continue;
    const score = hasStableWallLineOfSight(w.x, w.z, sp.x, sp.z) ? dSq : dSq + 144;
    if (score < bestScore) { bestScore = score; best = sp; }
  }
  return best;
}

function walkTowardPortalTarget(
  w: NpcWalkerAgent, tx: number, tz: number, speedCap: number,
  selfIdx: number, allWalkers: readonly NpcWalkerAgent[],
  obstacles: readonly { readonly x: number; readonly z: number }[],
  ranchAnimals: readonly { readonly x: number; readonly z: number; readonly radius?: number }[],
  obstacleRange: number, dt: number
): number {
  const distDirect = Math.hypot(tx - w.x, tz - w.z);
  computeStablePortalWaypoint(w.x, w.z, tx, tz, navBuf);
  const dx = navBuf.x - w.x;
  const dz = navBuf.z - w.z;
  const navDist = Math.max(0.01, Math.hypot(dx, dz));

  steerBuf.x = dx / navDist;
  steerBuf.z = dz / navDist;
  applyStaticAndDynamicSeparation(w, selfIdx, allWalkers, obstacles, steerBuf, ranchAnimals, obstacleRange);
  const len = Math.max(0.01, Math.hypot(steerBuf.x, steerBuf.z));
  const ux = steerBuf.x / len;
  const uz = steerBuf.z / len;
  w.yaw = normAngle(w.yaw + normAngle(Math.atan2(-ux, -uz) - w.yaw) * Math.min(1, dt * 9));
  w.lookYaw = Math.atan2(-(navBuf.x - w.x), -(navBuf.z - w.z));
  const clearPath = navBuf.x === tx && navBuf.z === tz;
  const wantSpd = Math.min(speedCap, Math.max(1.1, (clearPath ? distDirect : navDist) * 2.4));
  w.speed += (wantSpd - w.speed) * Math.min(1, dt * 8);
  w.x += ux * w.speed * dt;
  w.z += uz * w.speed * dt;
  updateNpcTerrainY(w);
  w.stridePhase += w.speed * 1.78 * dt;
  w.activity = 'walk';
  return distDirect;
}

export function stepNpcSweeper(
  w: NpcWalkerAgent,
  selfIdx: number,
  allWalkers: readonly NpcWalkerAgent[],
  obstacles: readonly { readonly x: number; readonly z: number }[],
  ranchAnimals: readonly { readonly x: number; readonly z: number; readonly radius?: number }[],
  spots: readonly HorseWasteSpot[],
  paceScale: number,
  dt: number
): void {
  const wasteTarget = pickNearestWasteSpot(w, spots);

  if (wasteTarget && !w.hasBroom) w.sweepState = 'fetch_broom';
  else if (wasteTarget && w.hasBroom && w.sweepState !== 'sweeping') w.sweepState = 'to_waste';
  else if (!wasteTarget && w.hasBroom) w.sweepState = 'return_broom';
  else if (!wasteTarget && !w.hasBroom) w.sweepState = 'patrol';

  if (w.sweepState === 'fetch_broom') {
    const d = walkTowardPortalTarget(w, BROOM_STAND_POS.x, BROOM_STAND_POS.z, 2.35, selfIdx, allWalkers, obstacles, ranchAnimals, 1.5, dt);
    if (d <= 0.95) {
      w.hasBroom = true;
      w.sweepState = wasteTarget ? 'to_waste' : 'return_broom';
    }
    return;
  }

  if (w.sweepState === 'return_broom') {
    const d = walkTowardPortalTarget(w, BROOM_STAND_POS.x, BROOM_STAND_POS.z, 2.1, selfIdx, allWalkers, obstacles, ranchAnimals, 1.5, dt);
    if (d <= 0.95) {
      w.hasBroom = false;
      w.sweepState = 'patrol';
      w.speed = 0;
    }
    return;
  }

  if ((w.sweepState === 'to_waste' || w.sweepState === 'sweeping') && wasteTarget) {
    const dx = wasteTarget.x - w.x;
    const dz = wasteTarget.z - w.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 1.25 && hasStableWallLineOfSight(w.x, w.z, wasteTarget.x, wasteTarget.z)) {
      w.sweepState = 'sweeping';
      w.speed *= Math.max(0, 1 - dt * 12);
      const faceYaw = Math.atan2(-dx, -dz);
      w.yaw = normAngle(w.yaw + normAngle(faceYaw - w.yaw) * Math.min(1, dt * 10));
      w.lookYaw = w.yaw;
      w.activity = 'sweep';
      wasteTarget.cleanProgress = Math.min(1, wasteTarget.cleanProgress + dt / 1.7);
      if (wasteTarget.cleanProgress >= 1) w.sweepState = 'to_waste';
      return;
    }
    w.sweepState = 'to_waste';
    walkTowardPortalTarget(w, wasteTarget.x, wasteTarget.z, 2.35, selfIdx, allWalkers, obstacles, ranchAnimals, 0.85, dt);
    return;
  }

  if (w.pauseTimer > 0) {
    w.pauseTimer = Math.max(0, w.pauseTimer - dt);
    w.speed *= Math.max(0, 1 - dt * 10);
    w.lookYaw = normAngle(w.yaw + Math.sin(w.phaseClock * 1.1) * 0.35);
    w.activity = 'idle';
    return;
  }

  const tgt = w.path[w.wpIdx];
  if (isInsideStablePaddock(w.x, w.z)) {
    walkTowardPortalTarget(w, tgt[0], tgt[1], w.baseSpeed * paceScale, selfIdx, allWalkers, obstacles, ranchAnimals, 1.5, dt);
    return;
  }
  if (Math.hypot(tgt[0] - w.x, tgt[1] - w.z) < 1.35) {
    w.wpIdx = (w.wpIdx + 1) % w.path.length;
    if (Math.sin(w.phaseClock * 1.4 + selfIdx) > 0.65) w.pauseTimer = 2.2;
    return;
  }

  const la = sampleLoopLookAhead(w.path, w.wpIdx, w.x, w.z, 2.0);
  const lx = la.tx - w.x;
  const lz = la.tz - w.z;
  const lLen = Math.max(0.01, Math.hypot(lx, lz));
  steerBuf.x = lx / lLen;
  steerBuf.z = lz / lLen;
  applyStaticAndDynamicSeparation(w, selfIdx, allWalkers, obstacles, steerBuf, ranchAnimals);
  const nLen = Math.max(0.01, Math.hypot(steerBuf.x, steerBuf.z));
  const dirX = steerBuf.x / nLen;
  const dirZ = steerBuf.z / nLen;

  w.yaw = normAngle(w.yaw + normAngle(Math.atan2(-dirX, -dirZ) - w.yaw) * Math.min(1, dt * 8));
  w.lookYaw = w.yaw;
  w.speed += (w.baseSpeed * paceScale - w.speed) * Math.min(1, dt * 8);
  w.x += dirX * w.speed * dt;
  w.z += dirZ * w.speed * dt;
  updateNpcTerrainY(w);
  w.stridePhase += w.speed * 1.78 * dt;
  w.activity = 'walk';
}

export function buildBroomSnapshot(walkers: readonly NpcWalkerAgent[]): BroomPropSnapshot {
  const sw = walkers.find((w) => w.role === 'sweeper');
  if (sw && sw.hasBroom) {
    return { x: sw.x, z: sw.z, holderNpcId: sw.id, active: sw.activity === 'sweep' };
  }
  return { x: BROOM_STAND_POS.x, z: BROOM_STAND_POS.z, holderNpcId: null, active: false };
}