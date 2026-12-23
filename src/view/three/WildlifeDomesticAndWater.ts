import * as THREE from 'three';
import { getOasisBoulders } from '../../model/world/data/WildRocksLayout.ts';
import { sampleTerrainHeight } from '../../model/world/TerrainSampler.ts';
import { sampleWaterAt } from '../../model/world/WaterZones.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { pushExternalWaterSplash } from './WaterRippleSimulator.ts';
import { computeWaterEscapeTarget, findLakeShorePoint, LAKE_CENTER, steerPointOutsideWater } from './WildlifePerches.ts';
import { clamp, playSafe, STABLE_HAY_POS, STABLE_TROUGH_POS, type ManagedAnimal } from './WildlifeTypes.ts';

const wildSnakeLook = new THREE.Vector3();
const swimPosScratch = new THREE.Vector3();
const swimVelScratch = new THREE.Vector3();

export function tickSwimmerOrReptile(c: ManagedAnimal, snap: WorldSnapshot, dt: number): void {
  const a = c.animal;
  if (!a || c.lifeState === 'dead') return;

  if (c.role === 'swimmer') {
    c.phase += dt * 0.38;
    let tx = LAKE_CENTER.x + Math.cos(c.phase) * c.roamRadius;
    let tz = LAKE_CENTER.z + Math.sin(c.phase * 1.35) * c.roamRadius;
    for (const b of getOasisBoulders()) {
      const dx = tx - b.x;
      const dz = tz - b.z;
      const minR = b.mainR + 1.1;
      const dSq = dx * dx + dz * dz;
      if (dSq < minR * minR && dSq > 0.001) {
        const d = Math.sqrt(dSq);
        tx = b.x + (dx / d) * minR;
        tz = b.z + (dz / d) * minR;
      }
    }
    const bed = sampleTerrainHeight(tx, tz);
    const ty = clamp(-1.35 + Math.sin(c.phase * 1.9) * 0.85, bed + 0.45, LAKE_CENTER.waterY - 0.38);
    const vx = tx - a.position.x;
    const vy = ty - a.position.y;
    const vz = tz - a.position.z;
    const heading = Math.atan2(vx, vz);
    c.timer -= dt;
    if (c.timer <= 0) {
      c.timer = 6 + (c.seed % 5);
      playSafe(a, 'burst');
    }
    swimPosScratch.set(tx, ty, tz);
    swimVelScratch.set(vx, vy, vz);
    a.follow(swimPosScratch, swimVelScratch, { heading });
    a.update(dt);
    return;
  }

  if (c.role === 'reptile') {
    const rw = sampleWaterAt(a.position.x, a.position.z);
    if (rw.kind !== 'none' && rw.depth > 0.08) {
      c.actionLockTimer = 0;
      computeWaterEscapeTarget(a.position.x, a.position.z, c.target);
      a.moveTo(c.target, { speed: (a.gears.slither ?? a.gears.crawl ?? 0.65) * 1.25 });
      pushExternalWaterSplash(a.position.x, a.position.z, -0.16);
      a.update(dt);
      return;
    }
  }

  if (c.actionLockTimer > 0) {
    c.actionLockTimer -= dt;
    a.update(dt);
    return;
  }

  c.timer -= dt;
  if (c.timer <= 0) {
    c.phase += 1.65;
    if (c.role === 'amphibian') {
      if (Math.sin(c.phase * 1.5) > 0.35) {
        c.actionLockTimer = 2.6;
        playSafe(a, 'croak');
      } else {
        a.moveTo(findLakeShorePoint(c.phase, -0.34), { speed: a.gears.walk ?? 1.1 });
      }
      c.timer = 3.2 + (c.seed % 3);
    } else {
      const dPlayer = Math.hypot(snap.x - a.position.x, snap.z - a.position.z);
      if (dPlayer < 8.5) {
        a.stop();
        wildSnakeLook.set(snap.x, snap.y + 1.1, snap.z);
        a.lookAt(wildSnakeLook);
        c.actionLockTimer = dPlayer < 4.5 ? 2.2 : 3.8;
        void a.play(dPlayer < 4.5 ? 'strike' : 'sit', dPlayer < 4.5 ? { target: wildSnakeLook } : undefined).catch(() => undefined);
        c.timer = 4.5;
      } else {
        const sx = c.homeX + Math.cos(c.phase) * c.roamRadius;
        const sz = c.homeZ + Math.sin(c.phase * 1.3) * c.roamRadius;
        const roll = Math.abs(Math.sin(c.phase * 2.1 + c.seed));
        if (roll < 0.25) {
          c.actionLockTimer = 5.2;
          playSafe(a, 'coil');
        } else if (roll < 0.45) {
          c.actionLockTimer = 5.5;
          playSafe(a, 'lie');
        } else if (roll < 0.58) {
          c.actionLockTimer = 4.2;
          playSafe(a, 'eat');
        } else {
          a.lookAt(null);
          steerPointOutsideWater(a.position.x, a.position.z, sx, sz, c.target, 2.2);
          a.moveTo(c.target, { speed: a.gears.slither ?? a.gears.crawl ?? 0.58 });
        }
        c.timer = 4.5 + (c.seed % 4);
      }
    }
  }
  a.update(dt);
}

export function tickDomestic(d: ManagedAnimal, snap: WorldSnapshot, dt: number): void {
  const a = d.animal;
  if (!a) return;

  d.hunger = Math.min(100, d.hunger + dt * 0.9);
  d.thirst = Math.min(100, d.thirst + dt * 0.85);

  if (d.actionLockTimer > 0) {
    d.actionLockTimer -= dt;
    a.update(dt);
    return;
  }

  if (snap.timeOfDay === 'night' && d.kind !== 'dog' && d.kind !== 'cat') {
    d.behaviorState = 'sleep';
    d.actionLockTimer = 7.0;
    playSafe(a, 'sleep');
    a.update(dt);
    return;
  }

  const playerDist = Math.hypot(snap.x - a.position.x, snap.z - a.position.z);
  if (d.kind === 'dog' && playerDist < 5.5 && d.timer < 1.2) {
    d.timer = 5.0;
    d.actionLockTimer = 2.6;
    playSafe(a, 'playbow');
    a.update(dt);
    return;
  }

  d.timer -= dt;
  if (d.timer <= 0) {
    d.phase += 1.65;
    if (d.thirst > 64 && d.kind !== 'horse') {
      d.target.copy(STABLE_TROUGH_POS);
      a.moveTo(d.target, { speed: a.gears.walk ?? 1.8 });
      if (a.position.distanceTo(STABLE_TROUGH_POS) < 2.3) {
        d.thirst = 0;
        d.actionLockTimer = 4.0;
        playSafe(a, 'drink');
      }
    } else if (d.kind === 'cat' && Math.sin(d.phase) < -0.25) {
      d.actionLockTimer = 4.5;
      playSafe(a, Math.sin(d.phase * 3) > 0 ? 'loaf' : 'sleep');
    } else if (d.hunger > 50 || Math.sin(d.phase * 1.7) > 0.35) {
      d.hunger = Math.max(0, d.hunger - 35);
      d.actionLockTimer = 3.8;
      if (d.kind !== 'horse') {
        const rx = STABLE_HAY_POS.x + Math.cos(d.phase) * 1.5;
        const rz = STABLE_HAY_POS.z + Math.sin(d.phase) * 1.5;
        d.target.set(rx, sampleTerrainHeight(rx, rz), rz);
        a.moveTo(d.target, { speed: a.gears.walk ?? 1.8 });
      }
      playSafe(a, 'eat');
    } else {
      const rx = d.homeX + Math.cos(d.phase) * d.roamRadius;
      const rz = d.homeZ + Math.sin(d.phase * 1.3) * d.roamRadius;
      d.target.set(rx, sampleTerrainHeight(rx, rz), rz);
      const spd = d.kind === 'dog' ? (a.gears.trot ?? a.gears.walk ?? 3.2) : (a.gears.walk ?? 1.8);
      a.moveTo(d.target, { speed: spd });
    }
    d.timer = 3.6 + ((d.seed + Math.abs(Math.floor(d.phase * 3))) % 4);
  }
  a.update(dt);
}