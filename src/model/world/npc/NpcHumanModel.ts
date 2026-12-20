import type { HorseWasteSpot } from '../HorseWasteTracker.ts';
import type { TimeOfDay } from '../WorldConfig.ts';
import type { BroomPropSnapshot } from '../WorldTypes.ts';
import type { NpcHorseReactionTracker, PetAssignment } from './NpcHorseReaction.ts';
import { buildBroomSnapshot, stepNpcSweeper } from './NpcSweeperBehavior.ts';
import { stepRetreatingNpc, updateNpcShelterSchedule } from './NpcShelterScheduler.ts';
import { normAngle, sampleLoopLookAhead } from './NpcRoutes.ts';
import {
  applyStaticAndDynamicSeparation, isOnRoadway, pushOutFromHorses,
  steerAroundHorses, updateDodgeState, updateNpcTerrainY
} from './NpcSteering.ts';
import {
  createInitialWalkers, type HorseNpcTarget, type NpcActivity,
  type NpcPersonSnapshot, type NpcWalkerAgent
} from './NpcWalkerRoster.ts';
import type { TrafficCarAgent } from './TrafficCarModel.ts';

export { createInitialWalkers, type NpcActivity, type NpcPersonSnapshot, type NpcWalkerAgent };

const steerScratch = { x: 0, z: 0 };

function tryPairSocialChat(
  w: NpcWalkerAgent, selfIdx: number, allWalkers: readonly NpcWalkerAgent[],
  reaction: NpcHorseReactionTracker
): void {
  if (w.role === 'jogger' || w.role === 'sweeper' || w.partnerId !== null || w.socialCooldown > 0) return;
  for (let j = selfIdx + 1; j < allWalkers.length; j++) {
    const o = allWalkers[j];
    if (o.role === 'jogger' || o.role === 'sweeper' || o.partnerId !== null || o.socialCooldown > 0) continue;
    if (o.dodgeTimer > 0 || o.pauseTimer > 0 || reaction.getAssignment(o.id)) continue;
    const dx = o.x - w.x;
    const dz = o.z - w.z;
    if (dx * dx + dz * dz < 7.2) {
      const chatTime = 4.6 + ((selfIdx + j) % 3) * 0.9;
      w.partnerId = o.id;
      o.partnerId = w.id;
      w.stateTimer = chatTime;
      o.stateTimer = chatTime;
      return;
    }
  }
}

function findLookInterestYaw(
  w: NpcWalkerAgent, _player: { readonly x: number; readonly z: number },
  playerDistSq: number, playerYaw: number, horses: readonly HorseNpcTarget[]
): number {
  if (playerDistSq < 64) return playerYaw;
  for (const h of horses) {
    const dSq = (h.x - w.x) ** 2 + (h.z - w.z) ** 2;
    if (dSq < 36) return Math.atan2(-(h.x - w.x), -(h.z - w.z));
  }
  return w.yaw;
}

export function tickNpcWalkers(
  walkers: NpcWalkerAgent[],
  dt: number,
  player: { readonly x: number; readonly z: number; readonly speed?: number },
  cars: readonly TrafficCarAgent[],
  obstacles: readonly { readonly x: number; readonly z: number }[],
  horses: readonly HorseNpcTarget[],
  reaction: NpcHorseReactionTracker,
  timeOfDay: TimeOfDay = 'day',
  playerFeedingHorseId: string | null = null,
  wasteSpots: readonly HorseWasteSpot[] = [],
  ranchAnimals: readonly { readonly x: number; readonly z: number; readonly radius?: number }[] = [],
  crowdBudget = 1.0
): { feed: ReturnType<NpcHorseReactionTracker['buildFeedCarrot']>; broom: BroomPropSnapshot } {
  reaction.assign(walkers, horses, dt, playerFeedingHorseId);
  updateNpcShelterSchedule(walkers, player, reaction, wasteSpots, dt, crowdBudget);
  const paceScale = timeOfDay === 'night' ? 0.78 : timeOfDay === 'sunset' ? 0.9 : 1.0;

  for (let i = 0; i < walkers.length; i++) {
    const w = walkers[i];
    if (stepRetreatingNpc(w, dt)) continue;
    const petTarget = reaction.getAssignment(w.id);
    const pDistSq = (player.x - w.x) ** 2 + (player.z - w.z) ** 2;
    const forceFull = Boolean(petTarget) || pDistSq <= 3025;
    const minInterval = forceFull ? 0 : (w.role === 'sweeper' && wasteSpots.length > 0) ? 0.04 : pDistSq <= 16900 ? 0.05 : 0.16;

    if (minInterval > 0) {
      w.lodAccum += dt;
      w.phaseClock += dt;
      if (w.lodAccum < minInterval) continue;
      const stepDt = Math.min(0.25, w.lodAccum);
      w.lodAccum = 0;
      tickSingleWalker(w, i, walkers, stepDt, player, pDistSq, cars, obstacles, horses, reaction, petTarget, wasteSpots, ranchAnimals, paceScale, timeOfDay);
    } else {
      const stepDt = Math.min(0.25, dt + w.lodAccum);
      w.lodAccum = 0;
      tickSingleWalker(w, i, walkers, stepDt, player, pDistSq, cars, obstacles, horses, reaction, petTarget, wasteSpots, ranchAnimals, paceScale, timeOfDay);
    }
    pushOutFromHorses(w, horses);
  }

  const feed = reaction.buildFeedCarrot(horses, player);
  const broom = buildBroomSnapshot(walkers);
  return { feed, broom };
}

function tickSingleWalker(
  w: NpcWalkerAgent, selfIdx: number, allWalkers: readonly NpcWalkerAgent[], dt: number,
  player: { readonly x: number; readonly z: number; readonly speed?: number }, playerDistSq: number,
  cars: readonly TrafficCarAgent[], obstacles: readonly { readonly x: number; readonly z: number }[],
  horses: readonly HorseNpcTarget[], reaction: NpcHorseReactionTracker,
  petTarget: PetAssignment | undefined, wasteSpots: readonly HorseWasteSpot[],
  ranchAnimals: readonly { readonly x: number; readonly z: number; readonly radius?: number }[],
  paceScale: number, timeOfDay: TimeOfDay
): void {
  w.phaseClock += dt;
  w.waveCooldown = Math.max(0, w.waveCooldown - dt);
  w.waveTimer = Math.max(0, w.waveTimer - dt);
  w.socialCooldown = Math.max(0, w.socialCooldown - dt);

  if (updateDodgeState(w, dt, player, cars, horses)) {
    steerScratch.x = w.dodgeX;
    steerScratch.z = w.dodgeZ;
    applyStaticAndDynamicSeparation(w, selfIdx, allWalkers, obstacles, steerScratch, ranchAnimals);
    updateNpcTerrainY(w);
    return;
  }

  if (w.role === 'sweeper') {
    stepNpcSweeper(w, selfIdx, allWalkers, obstacles, ranchAnimals, wasteSpots, paceScale, dt);
    return;
  }
  if (petTarget) {
    w.partnerId = null;
    w.waveTimer = 0;
    reaction.stepPetHorse(w, selfIdx, allWalkers, obstacles, petTarget, dt);
    return;
  }

  const playerYaw = Math.atan2(-(player.x - w.x), -(player.z - w.z));
  if (w.partnerId !== null) {
    const partner = allWalkers.find((o) => o.id === w.partnerId);
    const pDistSq = partner ? (partner.x - w.x) ** 2 + (partner.z - w.z) ** 2 : 99;
    w.stateTimer -= dt;
    if (!partner || partner.dodgeTimer > 0 || reaction.getAssignment(partner.id) || pDistSq > 16 || w.stateTimer <= 0) {
      w.partnerId = null;
      w.socialCooldown = 26 + (selfIdx % 5) * 3;
    } else {
      const toPartner = Math.atan2(-(partner.x - w.x), -(partner.z - w.z));
      w.speed *= Math.max(0, 1 - dt * 10);
      w.yaw = normAngle(w.yaw + normAngle(toPartner - w.yaw) * Math.min(1, dt * 6));
      w.lookYaw = playerDistSq < 18 ? playerYaw : toPartner;
      w.activity = 'chat';
      return;
    }
  }

  if (playerDistSq < 25 && (player.speed ?? 0) < 3.6 && w.role !== 'jogger' && w.waveCooldown <= 0 && w.waveTimer <= 0) {
    w.waveTimer = 2.0;
    w.waveCooldown = 20.0;
  }
  if (w.waveTimer > 0) {
    w.speed *= Math.max(0, 1 - dt * 10);
    w.yaw = normAngle(w.yaw + normAngle(playerYaw - w.yaw) * Math.min(1, dt * 6));
    w.lookYaw = playerYaw;
    w.activity = 'wave';
    return;
  }

  if (w.pauseTimer > 0) {
    w.pauseTimer = Math.max(0, w.pauseTimer - dt);
    w.speed *= Math.max(0, 1 - dt * 10);
    if (w.lookAt && (w.baseActivity === 'watch' || w.baseActivity === 'tend')) {
      const ly = Math.atan2(-(w.lookAt[0] - w.x), -(w.lookAt[1] - w.z));
      w.yaw = normAngle(w.yaw + normAngle(ly - w.yaw) * Math.min(1, dt * 4));
    }
    w.lookYaw = playerDistSq < 64 ? playerYaw : normAngle(w.yaw + Math.sin(w.phaseClock * 1.1) * 0.48);
    w.activity = w.role === 'jogger' ? 'idle' : w.baseActivity === 'tend' ? 'tend' : w.baseActivity === 'watch' ? 'watch' : 'idle';
    return;
  }

  tryPairSocialChat(w, selfIdx, allWalkers, reaction);
  if (w.partnerId !== null) return;

  if (w.role === 'jogger') {
    w.stateTimer -= dt;
    if (w.stateTimer <= 0) {
      w.pauseTimer = 3.2;
      w.stateTimer = 28 + (selfIdx % 3) * 8;
      return;
    }
  }

  const tgt = w.path[w.wpIdx];
  const distToWp = Math.hypot(tgt[0] - w.x, tgt[1] - w.z);
  if (distToWp < 1.35) {
    w.wpIdx = (w.wpIdx + 1) % w.path.length;
    if (w.baseActivity === 'tend' || w.baseActivity === 'watch') w.pauseTimer = timeOfDay === 'night' ? 4.4 : 3.4;
    else if (w.role !== 'jogger' && Math.sin(w.phaseClock * 1.6 + selfIdx) > (timeOfDay === 'day' ? 0.72 : 0.52)) {
      w.pauseTimer = 2.4;
    }
    return;
  }

  const lookDist = w.role === 'jogger' ? 2.8 : 1.9;
  const la = sampleLoopLookAhead(w.path, w.wpIdx, w.x, w.z, lookDist);
  const lx = la.tx - w.x;
  const lz = la.tz - w.z;
  const lLen = Math.max(0.01, Math.hypot(lx, lz));
  let dirX = lx / lLen;
  let dirZ = lz / lLen;

  const sway = Math.sin(w.phaseClock * 0.45 + selfIdx * 1.7) * 0.14;
  dirX += -dirZ * sway;
  dirZ += dirX * sway;

  if (!isOnRoadway(w.x, w.z) && isOnRoadway(w.x + dirX * 2.2, w.z + dirZ * 2.2)) {
    const carNear = cars.find((c) => (c.x - w.x) ** 2 + (c.z - w.z) ** 2 < 484 && c.speed > 1.2);
    if (carNear) {
      w.speed *= Math.max(0, 1 - dt * 12);
      w.lookYaw = Math.atan2(-(carNear.x - w.x), -(carNear.z - w.z));
      w.activity = 'wait';
      return;
    }
  }

  steerScratch.x = dirX;
  steerScratch.z = dirZ;
  steerAroundHorses(w, horses, steerScratch);
  applyStaticAndDynamicSeparation(w, selfIdx, allWalkers, obstacles, steerScratch, ranchAnimals);
  const nLen = Math.max(0.01, Math.hypot(steerScratch.x, steerScratch.z));
  dirX = steerScratch.x / nLen;
  dirZ = steerScratch.z / nLen;

  w.yaw = normAngle(w.yaw + normAngle(Math.atan2(-dirX, -dirZ) - w.yaw) * Math.min(1, dt * 8));
  w.lookYaw = findLookInterestYaw(w, player, playerDistSq, playerYaw, horses);
  const wantSpeed = w.baseSpeed * paceScale * (w.role === 'jogger' && timeOfDay === 'night' ? 0.8 : 1.0);
  w.speed += (wantSpeed - w.speed) * Math.min(1, dt * 8);
  w.x += dirX * w.speed * dt;
  w.z += dirZ * w.speed * dt;
  updateNpcTerrainY(w);
  w.stridePhase += w.speed * 1.78 * dt;
  w.activity = w.role === 'jogger' && w.speed > 2.2 ? 'jog' : 'walk';
}
