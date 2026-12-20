import { clamp, normAngle } from '../../core/MathUtils.ts';
import { RANCH_ROSTER, type RanchAnimalAgent } from './data/StableHerdRoster.ts';
import {
  pushOutStableHorseHull,
  pushOutStableObstacles,
  STABLE_COLLIDER_BOXES,
  STABLE_HAY_SPOTS,
  STABLE_PADDOCK_BOUNDS,
  STABLE_WATER_SPOTS
} from './data/StableLayout.ts';
import { computeStablePortalWaypoint, hasStableWallLineOfSight } from './data/StableNavigation.ts';
import { isClearRestingSpot, isMovingAction, pickNextRanchBehavior } from './StableHerdBehaviors.ts';
import { StableShelterScheduler } from './StableShelterScheduler.ts';
import { sampleTerrainHeight } from './TerrainSampler.ts';
import type { RanchAnimalSnapshot } from './WorldTypes.ts';

export class StableHerdModel {
  private readonly agents: RanchAnimalAgent[];
  private readonly snaps: RanchAnimalSnapshot[];
  private readonly scratchBody = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  private readonly navScratch = { x: 0, z: 0 };
  private readonly shelter = new StableShelterScheduler();

  constructor() {
    this.agents = RANCH_ROSTER.map((d, i) => ({
      id: d.id, kind: d.kind, variant: d.variant, sex: d.sex, age: d.age, seed: d.seed,
      radius: d.kind === 'horse' ? (d.age === 'juvenile' ? 0.68 : 0.86) : d.kind === 'chicken' || d.kind === 'cat' ? 0.32 : 0.54,
      x: d.x, y: sampleTerrainHeight(d.x, d.z), z: d.z, yaw: d.yaw,
      speed: d.initAction === 'run' ? 4.8 : d.initAction === 'trot' ? 3.1 : d.initAction === 'walk' ? 1.5 : 0,
      action: d.initAction, targetAction: d.initAction,
      actionTimer: 3.5 + (i % 6) * 1.4, moveTimer: 0, stuckTimer: 0, prevX: d.x, prevZ: d.z,
      lastYCheckX: d.x, lastYCheckZ: d.z,
      lookX: d.initAction === 'drink' ? STABLE_WATER_SPOTS[0].x : d.initAction === 'eat' ? STABLE_HAY_SPOTS[0].x : null,
      lookZ: d.initAction === 'drink' ? STABLE_WATER_SPOTS[0].z : d.initAction === 'eat' ? STABLE_HAY_SPOTS[0].z : null,
      targetX: d.x + Math.sin(d.yaw) * 4, targetZ: d.z + Math.cos(d.yaw) * 4,
      rng: (d.seed * 2654435761) >>> 0, recent: [d.initAction],
      shelterState: 'out', emergeStage: 0, shiftTimer: 20, stallIdx: i % 3
    }));
    this.shelter.initRoster(this.agents);
    this.snaps = this.agents.map((a) => ({
      id: a.id, kind: a.kind, variant: a.variant, sex: a.sex, age: a.age, seed: a.seed,
      radius: a.radius, x: a.x, y: a.y, z: a.z, yaw: a.yaw, speed: a.speed,
      action: a.action, lookX: a.lookX, lookZ: a.lookZ, sheltered: a.shelterState === 'sheltered'
    }));
  }

  public tick(
    dt: number,
    player: { readonly x: number; readonly z: number },
    horses: readonly { readonly x: number; readonly z: number }[],
    walkers: readonly { readonly x: number; readonly z: number }[],
    crowdBudget = 1.0
  ): void {
    const b = STABLE_PADDOCK_BOUNDS;
    this.shelter.update(this.agents, player.x, player.z, crowdBudget, dt);
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (this.shelter.stepTransition(a, dt)) {
        const s = this.snaps[i] as { -readonly [K in keyof RanchAnimalSnapshot]: RanchAnimalSnapshot[K] };
        s.x = a.x; s.y = a.y; s.z = a.z; s.yaw = a.yaw;
        s.speed = a.speed; s.action = a.action; s.lookX = a.lookX; s.lookZ = a.lookZ;
        s.sheltered = a.shelterState === 'sheltered';
        continue;
      }
      const moving = isMovingAction(a.action);

      if (moving) {
        a.moveTimer += dt;
        const dx = a.targetX - a.x;
        const dz = a.targetZ - a.z;
        const dist = Math.hypot(dx, dz);
        const moved = Math.hypot(a.x - a.prevX, a.z - a.prevZ);
        a.stuckTimer = moved < 0.25 * dt ? a.stuckTimer + dt : 0;
        a.prevX = a.x;
        a.prevZ = a.z;

        if (dist < 1.15 || a.moveTimer > 9.0 || a.stuckTimer > 1.25) {
          a.speed = 0;
          if (a.targetAction !== a.action && isClearRestingSpot(a, this.agents)) {
            a.action = a.targetAction;
            if (a.lookX !== null && a.lookZ !== null) a.yaw = Math.atan2(a.lookX - a.x, a.lookZ - a.z);
            if (a.kind === 'horse') {
              const hull = pushOutStableHorseHull(a.x, a.y, a.z, a.yaw, a.age === 'juvenile' ? 0.48 : 0.62, a.age === 'juvenile' ? 0.62 : 0.78, a.age === 'juvenile' ? 0.56 : 0.72);
              a.x = hull.x;
              a.z = hull.z;
            }
          } else {
            pickNextRanchBehavior(a, this.agents);
          }
        } else {
          computeStablePortalWaypoint(a.x, a.z, a.targetX, a.targetZ, this.navScratch);
          const ndx = this.navScratch.x - a.x;
          const ndz = this.navScratch.z - a.z;
          const nDist = Math.max(0.01, Math.hypot(ndx, ndz));
          let sx = ndx / nDist;
          let sz = ndz / nDist;
          for (const o of this.agents) {
            if (o === a) continue;
            const ox = a.x - o.x;
            const oz = a.z - o.z;
            const dSq = ox * ox + oz * oz;
            const avoid = a.radius + o.radius + 1.1;
            if (dSq > 0.001 && dSq < avoid * avoid) {
              const d = Math.sqrt(dSq);
              const w = (avoid - d) * 1.4;
              sx += (ox / d) * w;
              sz += (oz / d) * w;
            }
          }
          for (const bx of STABLE_COLLIDER_BOXES) {
            const ox = a.x - bx.x;
            const oz = a.z - bx.z;
            const hx = bx.w * 0.5 + 1.45;
            const hz = bx.d * 0.5 + 1.45;
            if (Math.abs(ox) < hx && Math.abs(oz) < hz) {
              if (hx - Math.abs(ox) < hz - Math.abs(oz)) sx += Math.sign(ox || 1) * 1.3;
              else sz += Math.sign(oz || 1) * 1.3;
            }
          }
          const wantYaw = Math.atan2(sx, sz);
          a.yaw = normAngle(a.yaw + normAngle(wantYaw - a.yaw) * Math.min(1, dt * 4.6));
          const maxSpd = a.action === 'run' ? 4.8 : a.action === 'trot' ? 3.1 : a.kind === 'dog' ? 2.1 : 1.55;
          a.speed += (maxSpd - a.speed) * Math.min(1, dt * 5.0);
          a.x += Math.sin(a.yaw) * a.speed * dt;
          a.z += Math.cos(a.yaw) * a.speed * dt;
        }
      } else {
        a.speed = 0;
        a.actionTimer -= dt;
        const pdx = player.x - a.x;
        const pdz = player.z - a.z;
        if (a.action === 'stand' && pdx * pdx + pdz * pdz < 56.25 && hasStableWallLineOfSight(a.x, a.z, player.x, player.z)) {
          a.lookX = player.x;
          a.lookZ = player.z;
        }
        if (a.actionTimer <= 0) pickNextRanchBehavior(a, this.agents);
      }

      if (moving) {
        for (let j = 0; j < this.agents.length; j++) {
          if (j === i) continue;
          const o = this.agents[j];
          const dx = a.x - o.x;
          const dz = a.z - o.z;
          const minD = a.radius + o.radius + 0.36;
          const dSq = dx * dx + dz * dz;
          if (dSq < minD * minD) {
            const d = Math.sqrt(dSq);
            const nx = d > 0.001 ? dx / d : Math.cos(a.seed);
            const nz = d > 0.001 ? dz / d : Math.sin(a.seed);
            const oMoving = isMovingAction(o.action);
            const push = (minD - d) * (oMoving ? 0.5 : 1.0);
            a.x += nx * push;
            a.z += nz * push;
            if (oMoving) { o.x -= nx * push; o.z -= nz * push; }
          }
        }
        for (const h of horses) {
          const dx = a.x - h.x; const dz = a.z - h.z; const minD = a.radius + 0.88; const dSq = dx * dx + dz * dz;
          if (dSq < minD * minD) { const d = Math.sqrt(dSq); const inv = d > 0.001 ? 1 / d : 1; a.x = h.x + dx * inv * minD; a.z = h.z + dz * inv * minD; }
        }
        for (const w of walkers) {
          const dx = a.x - w.x; const dz = a.z - w.z; const minD = a.radius + 0.5; const dSq = dx * dx + dz * dz;
          if (dSq < minD * minD) { const d = Math.sqrt(dSq); const inv = d > 0.001 ? 1 / d : 1; a.x = w.x + dx * inv * minD; a.z = w.z + dz * inv * minD; }
        }
        {
          const dx = a.x - player.x; const dz = a.z - player.z; const minD = a.radius + 0.6; const dSq = dx * dx + dz * dz;
          if (dSq < minD * minD) { const d = Math.sqrt(dSq); const inv = d > 0.001 ? 1 / d : 1; a.x = player.x + dx * inv * minD; a.z = player.z + dz * inv * minD; }
        }

        if (a.kind === 'horse') {
          const hull = pushOutStableHorseHull(a.x, a.y, a.z, a.yaw, a.age === 'juvenile' ? 0.48 : 0.62, a.age === 'juvenile' ? 0.62 : 0.78, a.age === 'juvenile' ? 0.56 : 0.72);
          a.x = hull.x;
          a.z = hull.z;
        } else {
          this.scratchBody.x = clamp(a.x, b.minX + a.radius + 0.2, b.maxX - a.radius - 0.2);
          this.scratchBody.y = a.y;
          this.scratchBody.z = clamp(a.z, b.minZ + a.radius + 0.2, b.maxZ - a.radius - 0.2);
          this.scratchBody.vx = 0; this.scratchBody.vz = 0;
          pushOutStableObstacles(this.scratchBody, a.radius);
          a.x = this.scratchBody.x; a.z = this.scratchBody.z;
        }
        if (!hasStableWallLineOfSight(a.prevX, a.prevZ, a.x, a.z, 0.04)) {
          if (hasStableWallLineOfSight(a.prevX, a.prevZ, a.x, a.prevZ, 0.04)) a.z = a.prevZ;
          else if (hasStableWallLineOfSight(a.prevX, a.prevZ, a.prevX, a.z, 0.04)) a.x = a.prevX;
          else { a.x = a.prevX; a.z = a.prevZ; }
          if (a.kind === 'horse') {
            const hull = pushOutStableHorseHull(a.x, a.y, a.z, a.yaw, a.age === 'juvenile' ? 0.48 : 0.62, a.age === 'juvenile' ? 0.62 : 0.78, a.age === 'juvenile' ? 0.56 : 0.72);
            a.x = hull.x; a.z = hull.z;
          }
        }
        if (Math.abs(a.x - a.lastYCheckX) + Math.abs(a.z - a.lastYCheckZ) > 0.05) {
          a.y = sampleTerrainHeight(a.x, a.z);
          a.lastYCheckX = a.x;
          a.lastYCheckZ = a.z;
        }
      }

      const s = this.snaps[i] as { -readonly [K in keyof RanchAnimalSnapshot]: RanchAnimalSnapshot[K] };
      s.x = a.x; s.y = a.y; s.z = a.z; s.yaw = a.yaw;
      s.speed = a.speed; s.action = a.action; s.lookX = a.lookX; s.lookZ = a.lookZ;
      s.sheltered = false;
    }
  }

  public getSnapshots(): readonly RanchAnimalSnapshot[] {
    return this.snaps;
  }
}