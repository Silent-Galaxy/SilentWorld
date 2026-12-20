import { computeStablePortalWaypoint } from '../data/StableNavigation.ts';
import type { HorseWasteSpot } from '../HorseWasteTracker.ts';
import type { NpcHorseReactionTracker } from './NpcHorseReaction.ts';
import { normAngle } from './NpcRoutes.ts';
import { updateNpcTerrainY } from './NpcSteering.ts';
import type { NpcWalkerAgent } from './NpcWalkerRoster.ts';

function getNpcShelterDoor(w: NpcWalkerAgent): readonly [number, number] {
  if (w.id.includes('zoo')) return [-41.0, 38.2];
  if (w.id.includes('stable') || w.id.includes('ranch')) return [58.2, 25.6];
  if (w.id.includes('lake')) return [-286.0, -124.0];
  if (w.x < 0) return [-40.2, 22.0];
  return [22.0, -22.0];
}

const emergeCooldownByRoster = new WeakMap<NpcWalkerAgent[], number>();
const npcNavScratch = { x: 0, z: 0 };

export function updateNpcShelterSchedule(
  walkers: NpcWalkerAgent[],
  player: { readonly x: number; readonly z: number },
  reaction: NpcHorseReactionTracker,
  wasteSpots: readonly HorseWasteSpot[],
  dt: number,
  crowdBudget: number
): void {
  const norm = Math.max(0, Math.min(1, (crowdBudget - 0.3) / 0.65));
  const lowCap = crowdBudget < 0.72 ? 4 : 6;
  const maxOut = Math.max(lowCap, Math.min(walkers.length, Math.round(lowCap + (walkers.length - lowCap) * norm * (crowdBudget < 0.72 ? 0.65 : 1))));

  let outCount = 0;
  let retreatingCount = 0;
  let hasSheltered = false;
  for (let i = 0; i < walkers.length; i++) {
    const s = walkers[i].shelterState;
    if (s === 'out') outCount++;
    else if (s === 'retreating') retreatingCount++;
    else hasSheltered = true;
  }

  let emergeCooldown = Math.max(0, (emergeCooldownByRoster.get(walkers) ?? 0) - dt);
  if (outCount + retreatingCount < maxOut && hasSheltered && emergeCooldown <= 0) {
    let bestIdx = -1;
    let bestDistSq = Infinity;
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      if (w.shelterState !== 'sheltered') continue;
      const dSq = (w.x - player.x) ** 2 + (w.z - player.z) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      const w = walkers[bestIdx];
      w.shelterState = 'out';
      w.shelterCooldown = 0;
      emergeCooldown = 1.15;
      outCount++;
    }
  }
  emergeCooldownByRoster.set(walkers, emergeCooldown);

  if (outCount <= maxOut) return;
  while (outCount > maxOut) {
    let farIdx = -1;
    let farDistSq = -1;
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      if (w.shelterState !== 'out') continue;
      const pinned = Boolean(reaction.getAssignment(w.id)) || (w.role === 'sweeper' && (w.hasBroom || wasteSpots.length > 0));
      if (pinned) continue;
      const dSq = (w.x - player.x) ** 2 + (w.z - player.z) ** 2;
      if (dSq < 144) continue;
      if (dSq > farDistSq) {
        farDistSq = dSq;
        farIdx = i;
      }
    }
    if (farIdx < 0) break;
    walkers[farIdx].shelterState = 'retreating';
    walkers[farIdx].shelterCooldown = 0;
    walkers[farIdx].partnerId = null;
    outCount--;
  }
}

export function stepRetreatingNpc(w: NpcWalkerAgent, dt: number): boolean {
  if (w.shelterState === 'sheltered') return true;
  if (w.shelterState !== 'retreating') return false;

  const [sx, sz] = getNpcShelterDoor(w);
  const dist = Math.hypot(sx - w.x, sz - w.z);
  w.shelterCooldown += dt;
  w.phaseClock += dt;
  if (dist < 1.6 || w.shelterCooldown > 14.0) {
    w.x = sx;
    w.z = sz;
    w.speed = 0;
    w.activity = 'idle';
    w.shelterState = 'sheltered';
    updateNpcTerrainY(w);
    return true;
  }

  let gx = sx;
  let gz = sz;
  if (w.id.includes('stable') || w.id.includes('ranch')) {
    computeStablePortalWaypoint(w.x, w.z, sx, sz, npcNavScratch);
    gx = npcNavScratch.x;
    gz = npcNavScratch.z;
  }
  const dx = gx - w.x;
  const dz = gz - w.z;
  const stepDist = Math.max(0.01, Math.hypot(dx, dz));
  const ux = dx / stepDist;
  const uz = dz / stepDist;
  const spd = 1.65;
  w.yaw = normAngle(w.yaw + normAngle(Math.atan2(-ux, -uz) - w.yaw) * Math.min(1, dt * 8));
  w.lookYaw = w.yaw;
  w.speed = spd;
  w.x += ux * spd * dt;
  w.z += uz * spd * dt;
  w.stridePhase += spd * 1.78 * dt;
  w.activity = 'walk';
  updateNpcTerrainY(w);
  return true;
}