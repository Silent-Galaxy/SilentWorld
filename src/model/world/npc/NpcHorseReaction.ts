import { pushOutStableObstacles } from '../data/StableLayout.ts';
import {
  computeStablePortalWaypoint,
  hasStableWallLineOfSight,
  isInsideStablePaddock
} from '../data/StableNavigation.ts';
import type { WorldSnapshot } from '../WorldTypes.ts';
import { normAngle } from './NpcRoutes.ts';
import { applyStaticAndDynamicSeparation, updateNpcTerrainY } from './NpcSteering.ts';
import type { HorseNpcTarget, NpcWalkerAgent } from './NpcWalkerRoster.ts';

export type { HorseNpcTarget };

export interface PetAssignment {
  readonly horseIdx: number;
  readonly side: 1 | -1;
  readonly phase: 'wave' | 'pet' | 'feed';
  readonly tx: number;
  readonly tz: number;
  readonly lookX: number;
  readonly lookZ: number;
  readonly biteProgress: number;
}

interface SessionState {
  readonly horseIdx: number;
  readonly side: 1 | -1;
  readonly feeder: boolean;
  approachTime: number;
  lastDist: number;
  stalledTime: number;
  elapsed: number;
  atSpot: boolean;
}

export class NpcHorseReactionTracker {
  private readonly sessions = new Map<string, SessionState>();
  private readonly cooldowns = new Map<string, number>();
  private readonly petMap = new Map<string, PetAssignment>();
  private readonly walkerById = new Map<string, NpcWalkerAgent>();
  private readonly usedSides = new Set<1 | -1>();
  private readonly steerScratch = { x: 0, z: 0 };
  private readonly navScratch = { x: 0, z: 0 };
  private readonly spotBody = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };

  public getAssignment(walkerId: string): PetAssignment | undefined {
    return this.petMap.get(walkerId);
  }

  public assign(
    walkers: readonly NpcWalkerAgent[],
    horses: readonly HorseNpcTarget[],
    dt: number,
    playerFeedingHorseId: string | null = null
  ): void {
    this.petMap.clear();
    this.walkerById.clear();
    for (const w of walkers) this.walkerById.set(w.id, w);

    for (const [id, cd] of this.cooldowns) {
      if (cd - dt <= 0) this.cooldowns.delete(id);
      else this.cooldowns.set(id, cd - dt);
    }

    for (const [id, st] of this.sessions) {
      const h = horses[st.horseIdx];
      const w = this.walkerById.get(id);
      const maxTime = st.feeder ? 6.4 : 3.0;
      const playerTookHorse = Boolean(h?.id && playerFeedingHorseId === h.id);
      const stuck = !st.atSpot && (st.stalledTime > 3.2 || st.approachTime > 14.5);
      const lostSight = st.atSpot && h && w ? !hasStableWallLineOfSight(w.x, w.z, h.x, h.z) : false;
      if (
        !h || !w || h.sheltered || h.occupied || h.urinating || playerTookHorse ||
        Math.abs(h.speedMs) > 0.5 || w.dodgeTimer > 0 || lostSight ||
        Math.hypot(w.x - h.x, w.z - h.z) > 28.0 || stuck || st.elapsed >= maxTime
      ) {
        this.cooldowns.set(id, st.elapsed >= maxTime ? 8.0 : 3.5);
        this.sessions.delete(id);
      }
    }

    for (let hi = 0; hi < horses.length; hi++) {
      const h = horses[hi];
      if (h.sheltered || h.occupied || h.urinating || Math.abs(h.speedMs) > 0.45 || h.eating) continue;
      if (h.id && playerFeedingHorseId === h.id) continue;

      this.usedSides.clear();
      let hasFeeder = false;
      for (const st of this.sessions.values()) {
        if (st.horseIdx === hi) {
          this.usedSides.add(st.side);
          if (st.feeder) hasFeeder = true;
        }
      }

      for (const side of [1, -1] as const) {
        if (this.usedSides.has(side)) continue;
        let best: NpcWalkerAgent | null = null;
        let bestD = 26.0;
        const hInRanch = isInsideStablePaddock(h.x, h.z);
        for (const w of walkers) {
          if (w.role === 'jogger' || w.role === 'sweeper' || w.dodgeTimer > 0) continue;
          if (this.sessions.has(w.id) || this.cooldowns.has(w.id)) continue;
          if (isInsideStablePaddock(w.x, w.z) !== hInRanch && !hasStableWallLineOfSight(w.x, w.z, h.x, h.z)) continue;
          const d = Math.hypot(w.x - h.x, w.z - h.z);
          if (w.partnerId !== null && d > 14.0) continue;
          if (d < bestD) { bestD = d; best = w; }
        }
        if (best) {
          best.partnerId = null;
          best.waveTimer = 0;
          const makeFeeder = !hasFeeder;
          if (makeFeeder) hasFeeder = true;
          this.sessions.set(best.id, {
            horseIdx: hi, side, feeder: makeFeeder,
            approachTime: 0, lastDist: bestD, stalledTime: 0, elapsed: 0, atSpot: false
          });
          this.usedSides.add(side);
        }
      }
    }

    for (const [id, st] of this.sessions) {
      const h = horses[st.horseIdx];
      if (!h) continue;
      const fx = Math.sin(h.yaw);
      const fz = Math.cos(h.yaw);
      let phase: 'wave' | 'pet' | 'feed' = 'pet';
      if (st.elapsed < 0.35) phase = 'wave';
      else if (st.feeder && st.elapsed >= 1.4) phase = 'feed';
      const fwd = st.feeder ? 1.16 : 0.96;
      const sideOff = (st.feeder ? 0.72 : 0.92) * st.side;
      this.spotBody.x = h.x + fx * fwd + fz * sideOff;
      this.spotBody.y = 0;
      this.spotBody.z = h.z + fz * fwd - fx * sideOff;
      this.spotBody.vx = 0;
      this.spotBody.vz = 0;
      pushOutStableObstacles(this.spotBody, 0.38);
      const lookFwd = phase === 'feed' ? 1.38 : 0.72;
      const biteProgress = phase === 'feed' ? Math.min(1, Math.max(0, (st.elapsed - 1.9) / 4.4)) : 0;
      this.petMap.set(id, {
        horseIdx: st.horseIdx, side: st.side, phase,
        tx: this.spotBody.x, tz: this.spotBody.z, lookX: h.x + fx * lookFwd, lookZ: h.z + fz * lookFwd, biteProgress
      });
    }
  }

  public stepPetHorse(
    w: NpcWalkerAgent, selfIdx: number, allWalkers: readonly NpcWalkerAgent[],
    obstacles: readonly { readonly x: number; readonly z: number }[],
    pet: PetAssignment, dt: number
  ): void {
    const st = this.sessions.get(w.id);
    const dx = pet.tx - w.x;
    const dz = pet.tz - w.z;
    const dist = Math.hypot(dx, dz);
    const faceYaw = Math.atan2(-(pet.lookX - w.x), -(pet.lookZ - w.z));
    const stopDist = st?.atSpot ? 0.76 : 0.38;

    const clearSight = hasStableWallLineOfSight(w.x, w.z, pet.lookX, pet.lookZ);
    if (dist > stopDist || !clearSight) {
      if (st) {
        st.atSpot = false;
        st.approachTime += dt;
        if (st.lastDist - dist < 0.15 * dt) st.stalledTime += dt;
        else st.stalledTime = Math.max(0, st.stalledTime - dt * 2);
        st.lastDist = dist;
      }
      computeStablePortalWaypoint(w.x, w.z, pet.tx, pet.tz, this.navScratch);
      const ndx = this.navScratch.x - w.x;
      const ndz = this.navScratch.z - w.z;
      const nDist = Math.max(0.01, Math.hypot(ndx, ndz));
      this.steerScratch.x = ndx / nDist;
      this.steerScratch.z = ndz / nDist;
      applyStaticAndDynamicSeparation(w, selfIdx, allWalkers, obstacles, this.steerScratch);
      const len = Math.max(0.01, Math.hypot(this.steerScratch.x, this.steerScratch.z));
      const ux = this.steerScratch.x / len;
      const uz = this.steerScratch.z / len;
      w.yaw = normAngle(w.yaw + normAngle(Math.atan2(-ux, -uz) - w.yaw) * Math.min(1, dt * 8));
      w.lookYaw = faceYaw;
      const wantSpd = Math.min(2.2, Math.max(0.95, dist * 2.4));
      w.speed += (wantSpd - w.speed) * Math.min(1, dt * 8);
      w.x += ux * w.speed * dt;
      w.z += uz * w.speed * dt;
      updateNpcTerrainY(w);
      w.stridePhase += w.speed * 1.78 * dt;
      w.activity = 'walk';
      return;
    }

    if (st) {
      st.atSpot = true;
      st.elapsed += dt;
    }
    w.speed *= Math.max(0, 1 - dt * 10);
    w.yaw = normAngle(w.yaw + normAngle(faceYaw - w.yaw) * Math.min(1, dt * 10));
    w.lookYaw = w.yaw;
    w.activity = pet.phase;
  }

  public buildFeedCarrot(
    horses: readonly HorseNpcTarget[],
    player: { readonly x: number; readonly z: number }
  ): { carrot: WorldSnapshot['carrot']; horseEatingIdx: number; handX: number; handZ: number } | null {
    let best: { w: NpcWalkerAgent; pet: PetAssignment; h: HorseNpcTarget; dSq: number } | null = null;
    for (const [id, pet] of this.petMap) {
      if (pet.phase !== 'feed') continue;
      const w = this.walkerById.get(id);
      const h = horses[pet.horseIdx];
      if (!w || !h || w.activity !== 'feed') continue;
      const dSq = (w.x - player.x) ** 2 + (w.z - player.z) ** 2;
      if (!best || dSq < best.dSq) best = { w, pet, h, dSq };
    }
    if (!best) return null;
    const { w, pet, h } = best;
    const toH = Math.atan2(pet.lookX - w.x, pet.lookZ - w.z);
    const hx = w.x + Math.sin(toH) * 0.48;
    const hy = w.y + 1.44;
    const hz = w.z + Math.cos(toH) * 0.48;
    const stage: 'offering' | 'biting' | 'chewing' =
      pet.biteProgress > 0.28 ? 'chewing' : pet.biteProgress > 0.05 ? 'biting' : 'offering';
    return {
      carrot: {
        stage, horseId: h.id ?? null, feederNpcId: w.id,
        handX: hx, handY: hy, handZ: hz,
        offerWeight: stage === 'chewing' ? 0 : 1,
        biteProgress: pet.biteProgress
      },
      horseEatingIdx: pet.horseIdx, handX: hx, handZ: hz
    };
  }
}