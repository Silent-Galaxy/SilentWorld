import { clamp } from '../../core/MathUtils.ts';
import { getZooSpeciesSpec, ZOO_ANIMALS } from './data/ZooAnimalCatalog.ts';
import {
  ZOO_AQUARIUM_TANK,
  ZOO_ENCLOSURES,
  ZOO_FROG_PALUDARIUM,
  ZOO_FROG_PROPS,
  ZOO_REEF_BASIN,
  ZOO_REEF_ROCKS,
  ZOO_TANK_ROCKS,
  zooGroundHeight
} from './data/ZooLayout.ts';
import { hasZooWallLineOfSight, pushOutZooObstacles } from './data/ZooNavigation.ts';
import type { TimeOfDay } from './WorldConfig.ts';
import type { ZooAnimalSnapshot } from './WorldTypes.ts';
import { tickZooAgentBehavior, type ZooAnimalAgent } from './ZooHerdBehaviors.ts';
import { ZooShelterScheduler } from './ZooShelterScheduler.ts';
import { initSnakeSpine, resolveSnakePhysics } from './ZooSnakeLogic.ts';

export class ZooHerdModel {
  private readonly agents: ZooAnimalAgent[] = [];
  private readonly byEnc = new Map<string, ZooAnimalAgent[]>();
  private readonly snaps: ZooAnimalSnapshot[] = [];
  private readonly scratchBody = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  private readonly shelter = new ZooShelterScheduler();

  constructor() {
    let aviaryBirdSeq = 0;
    for (let i = 0; i < ZOO_ANIMALS.length; i++) {
      const bp = ZOO_ANIMALS[i];
      const enc = ZOO_ENCLOSURES.find((e) => e.id === bp.enclosureId)!;
      const spec = getZooSpeciesSpec(bp.kind);
      const { radius, fencePad } = spec;
      const isBird = bp.role === 'aviary_bird';
      const birdSlot = isBird ? aviaryBirdSeq++ % 8 : -1;
      const startFlying = isBird && bp.initAction === 'fly';
      const targetBird = startFlying ? ZOO_ANIMALS.find((o) => o.role === 'aviary_bird' && o.id !== bp.id) : undefined;
      const tx = startFlying && targetBird ? (enc.minX + enc.maxX) * 0.5 + Math.cos(birdSlot * 1.4) * 3.2 : bp.x;
      const ty = startFlying ? 3.8 + (birdSlot % 3) * 0.5 : bp.y;
      const tz = startFlying && targetBird ? (enc.minZ + enc.maxZ) * 0.5 + Math.sin(birdSlot * 1.4) * 5.2 : bp.z;
      const ag: ZooAnimalAgent = {
        bp, enc, radius, fencePad,
        x: bp.x, y: bp.y, z: bp.z, yaw: bp.heading, speed: startFlying ? spec.runSpd : 0, climb: 0,
        prevX: bp.x, prevZ: bp.z, targetX: tx, targetY: ty, targetZ: tz,
        lookX: null, lookY: null, lookZ: null,
        state: bp.role === 'swimmer' ? 'moving' : startFlying ? 'flying' : 'acting',
        action: bp.initAction, pendingAction: null, recent: [bp.initAction],
        phase: bp.seed * 0.37, timer: bp.initDelay, moveTimer: 0, reactCooldown: 0,
        hunger: 20 + (bp.seed % 30), thirst: 20 + (bp.seed % 35), energy: 75 + (bp.seed % 25),
        perchIdx: birdSlot, shelterState: 'out', emergeStage: 0, shiftTimer: 18 + i * 1.5
      };
      if (bp.kind === 'snake') initSnakeSpine(ag);
      this.agents.push(ag);
      const list = this.byEnc.get(bp.enclosureId) ?? [];
      list.push(ag);
      this.byEnc.set(bp.enclosureId, list);
      this.snaps.push({
        id: bp.id, enclosureId: bp.enclosureId, kind: bp.kind, role: bp.role,
        variant: bp.variant, sex: bp.sex, age: bp.age, seed: bp.seed, radius, sizeOverride: bp.sizeOverride, shapeOverride: bp.shapeOverride,
        x: ag.x, y: ag.y, z: ag.z, yaw: ag.yaw, climb: 0, speed: 0,
        action: ag.action, lookX: null, lookY: null, lookZ: null, sheltered: false
      });
    }
    this.shelter.initEnclosures(this.byEnc);
    for (let i = 0; i < this.agents.length; i++) {
      const ag = this.agents[i];
      const s = this.snaps[i] as { -readonly [K in keyof ZooAnimalSnapshot]: ZooAnimalSnapshot[K] };
      s.x = ag.x; s.y = ag.y; s.z = ag.z; s.yaw = ag.yaw; s.speed = ag.speed; s.action = ag.action;
      s.sheltered = ag.shelterState === 'sheltered';
    }
  }

  private resolveConstraints(a: ZooAnimalAgent, peers: readonly ZooAnimalAgent[], player: { readonly x: number; readonly y: number; readonly z: number }, onFoot: boolean): void {
    if (a.bp.role === 'swimmer') {
      const inReef = a.bp.z > 50.5;
      const pool = inReef ? ZOO_REEF_BASIN : ZOO_AQUARIUM_TANK;
      const pad = a.bp.kind === 'shark' ? 1.85 : inReef ? 0.72 : 0.92;
      for (const p of peers) {
        if (p === a || p.shelterState === 'sheltered' || p.bp.role !== 'swimmer' || (p.bp.z > 50.5) !== inReef) continue;
        const dx = a.x - p.x; const dy = a.y - p.y; const dz = a.z - p.z;
        const minD = a.radius + p.radius + 0.3;
        if (Math.abs(dy) < 0.75 && dx * dx + dz * dz < minD * minD) {
          const d = Math.sqrt(dx * dx + dz * dz);
          const push = (minD - d) * 0.5;
          a.x += (d > 0.001 ? dx / d : Math.cos(a.bp.seed)) * push;
          a.z += (d > 0.001 ? dz / d : Math.sin(a.bp.seed)) * push;
        }
      }
      const rocks = inReef ? ZOO_REEF_ROCKS : ZOO_TANK_ROCKS;
      for (const rk of rocks) {
        if (a.y > rk.topY + 0.26) continue;
        const dx = a.x - rk.x; const dz = a.z - rk.z; const minR = rk.r + a.radius + 0.25;
        const dSq = dx * dx + dz * dz;
        if (dSq < minR * minR) {
          const d = Math.sqrt(dSq);
          a.x = rk.x + (d > 0.001 ? dx / d : 1) * minR;
          a.z = rk.z + (d > 0.001 ? dz / d : 0) * minR;
        }
      }
      a.x = clamp(a.x, pool.minX + pad, pool.maxX - pad);
      a.z = clamp(a.z, pool.minZ + pad, pool.maxZ - pad);
      const maxWaterY = a.bp.kind === 'shark' ? pool.waterY - 0.42 : pool.waterY - 0.22;
      a.y = clamp(a.y, inReef ? 0.34 : 0.56, maxWaterY);
      return;
    }

    if (a.bp.role === 'aviary_bird') {
      for (const p of peers) {
        if (p === a || p.shelterState === 'sheltered' || p.bp.role !== 'aviary_bird' || p.state !== 'flying' || a.state !== 'flying') continue;
        const dx = a.x - p.x; const dz = a.z - p.z; const minD = a.radius + p.radius + 0.55;
        if (Math.abs(a.y - p.y) < 0.9 && dx * dx + dz * dz < minD * minD) {
          const d = Math.sqrt(dx * dx + dz * dz); const push = (minD - d) * 0.5;
          a.x += (d > 0.001 ? dx / d : 1) * push; a.z += (d > 0.001 ? dz / d : 0) * push;
        }
      }
      a.x = clamp(a.x, a.enc.minX + 0.9, a.enc.maxX - 0.9);
      a.z = clamp(a.z, a.enc.minZ + 0.9, a.enc.maxZ - 0.9);
      a.y = clamp(a.y, 0.25, 5.6);
      return;
    }

    if (a.bp.role === 'amphibian') {
      const f = ZOO_FROG_PALUDARIUM;
      if (a.state === 'moving') {
        for (const p of peers) {
          if (p === a || p.shelterState === 'sheltered' || p.bp.role !== 'amphibian') continue;
          const dx = a.x - p.x; const dz = a.z - p.z; const minD = a.radius + p.radius + 0.18;
          if (dx * dx + dz * dz < minD * minD) {
            const d = Math.sqrt(dx * dx + dz * dz);
            const push = (minD - d) * (p.state === 'moving' ? 0.5 : 1.0);
            a.x += (d > 0.001 ? dx / d : 1) * push; a.z += (d > 0.001 ? dz / d : 0) * push;
          }
        }
      }
      for (const ob of ZOO_FROG_PROPS) {
        const dx = a.x - ob.x; const dz = a.z - ob.z; const minR = ob.r + a.radius + 0.08;
        const dSq = dx * dx + dz * dz;
        if (dSq < minR * minR) {
          const d = Math.sqrt(dSq);
          a.x = ob.x + (d > 0.001 ? dx / d : 1) * minR;
          a.z = ob.z + (d > 0.001 ? dz / d : 0) * minR;
        }
      }
      a.x = clamp(a.x, f.minX + 0.48, f.maxX - 0.48);
      a.z = clamp(a.z, f.minZ + 0.48, f.maxZ - 0.48);
      a.y = zooGroundHeight(a.x, a.z);
      return;
    }

    if (a.bp.kind === 'snake') { resolveSnakePhysics(a, peers, player, onFoot); return; }
    if (a.state !== 'moving') return;
    const b = this.scratchBody;
    b.x = a.x; b.y = a.y; b.z = a.z; b.vx = 0; b.vz = 0;
    for (const p of peers) {
      if (p === a || p.shelterState === 'sheltered' || p.state === 'flying') continue;
      const dx = b.x - p.x; const dz = b.z - p.z; const minD = a.radius + p.radius + 0.28;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq);
        const w = p.state === 'moving' ? 0.55 : 1.0;
        b.x += (d > 0.001 ? dx / d : Math.cos(a.bp.seed)) * (minD - d) * w;
        b.z += (d > 0.001 ? dz / d : Math.sin(a.bp.seed)) * (minD - d) * w;
      }
    }
    if (onFoot && Math.abs(player.y - a.y) < 1.6) {
      const dx = b.x - player.x; const dz = b.z - player.z; const minP = a.radius + 0.56;
      const dSq = dx * dx + dz * dz;
      if (dSq < minP * minP) {
        const d = Math.sqrt(dSq);
        b.x = player.x + (d > 0.001 ? dx / d : Math.cos(a.bp.seed)) * minP;
        b.z = player.z + (d > 0.001 ? dz / d : Math.sin(a.bp.seed)) * minP;
      }
    }
    pushOutZooObstacles(b, a.radius);
    b.x = clamp(b.x, a.enc.minX + a.fencePad, a.enc.maxX - a.fencePad);
    b.z = clamp(b.z, a.enc.minZ + a.fencePad, a.enc.maxZ - a.fencePad);
    if (!hasZooWallLineOfSight(a.prevX, a.prevZ, b.x, b.z, 0.04)) {
      if (hasZooWallLineOfSight(a.prevX, a.prevZ, b.x, a.prevZ, 0.04)) b.z = a.prevZ;
      else if (hasZooWallLineOfSight(a.prevX, a.prevZ, a.prevX, b.z, 0.04)) b.x = a.prevX;
      else { b.x = a.prevX; b.z = a.prevZ; }
    }
    a.x = b.x; a.z = b.z; a.y = zooGroundHeight(a.x, a.z);
  }

  public tick(dt: number, player: { readonly x: number; readonly y: number; readonly z: number; readonly speed: number; readonly crouchBlend: number }, timeOfDay: TimeOfDay, onFoot: boolean, crowdBudget = 1.0): void {
    for (const [encId, peers] of this.byEnc) {
      this.shelter.updateEnclosure(encId, peers, player.x, player.z, crowdBudget, dt);
    }
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      const peers = this.byEnc.get(a.bp.enclosureId) ?? [];
      if (!this.shelter.stepShelterTransition(a, peers, dt)) {
        a.prevX = a.x; a.prevZ = a.z;
        tickZooAgentBehavior(a, peers, player.x, player.y, player.z, player.speed, player.crouchBlend, timeOfDay, dt);
        this.resolveConstraints(a, peers, player, onFoot);
      }
      const s = this.snaps[i] as { -readonly [K in keyof ZooAnimalSnapshot]: ZooAnimalSnapshot[K] };
      s.x = a.x; s.y = a.y; s.z = a.z; s.yaw = a.yaw; s.climb = a.climb;
      s.speed = a.speed; s.action = a.action; s.lookX = a.lookX; s.lookY = a.lookY; s.lookZ = a.lookZ;
      s.sheltered = a.shelterState === 'sheltered';
    }
  }

  public getSnapshots(): readonly ZooAnimalSnapshot[] {
    return this.snaps;
  }
}