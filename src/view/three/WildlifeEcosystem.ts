import * as THREE from 'three';
import { sampleWaterAt } from '../../model/world/WaterZones.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { pushExternalWaterSplash } from './WaterRippleSimulator.ts';
import { computeWaterEscapeTarget, findLakeShorePoint, LAKE_CENTER } from './WildlifePerches.ts';
import {
  killAnimal,
  lookAtLakeAndDrink,
  resolvePredatorStrike,
  roamWildPerimeter,
  steerAroundLake,
  tickPredatorAi
} from './WildlifePredatorAi.ts';
import { clamp, playSafe, type ManagedAnimal } from './WildlifeTypes.ts';

export { killAnimal, resolvePredatorStrike };

const tmpDir = new THREE.Vector3();

export function tickWildEcosystem(
  c: ManagedAnimal,
  wildList: readonly ManagedAnimal[],
  snap: WorldSnapshot,
  dt: number,
  onRespawn: (dead: ManagedAnimal) => void
): void {
  const a = c.animal;
  if (!a) return;

  if (c.lifeState === 'dead') {
    c.deathTimer += dt;
    a.update(dt);
    const feeding = wildList.some((o) => o.lifeState === 'alive' && o.targetEntity === c && o.behaviorState === 'feed_carcass');
    if (c.deathTimer > 52 || (c.carcassFood <= 0 && !feeding && c.deathTimer > 15)) onRespawn(c);
    return;
  }

  const isNocturnal = c.kind === 'wolf' || c.kind === 'fox';
  const activeBias = snap.timeOfDay === 'night' ? (isNocturnal ? 1.2 : 0.4) : 1.0;
  c.hunger = clamp(c.hunger + dt * (c.role === 'predator' ? 1.05 : 1.25) * activeBias, 0, 100);
  c.thirst = clamp(c.thirst + dt * 1.35, 0, 100);
  c.energy = clamp(c.energy - dt * (c.behaviorState === 'chase' || c.behaviorState === 'flee' ? 4.2 : 0.55), 0, 100);
  c.huntCooldown = Math.max(0, c.huntCooldown - dt);

  if (c.hunger >= 99.5) {
    c.hp -= dt * 2.5;
    if (c.hp <= 0) { killAnimal(c); a.update(dt); return; }
  }

  const water = sampleWaterAt(a.position.x, a.position.z);
  if (water.kind !== 'none' && water.depth > 0.14) {
    c.actionLockTimer = 0;
    c.behaviorState = 'flee';
    computeWaterEscapeTarget(a.position.x, a.position.z, c.target);
    const drag = 1 - clamp(water.depth * 0.42, 0.1, 0.56);
    const escSpd = (a.gears.trot ?? a.gears.run ?? a.gears.walk ?? 3.6) * drag;
    a.moveTo(c.target, { speed: escSpd });
    pushExternalWaterSplash(a.position.x, a.position.z, -clamp(0.18 + water.depth * 0.3, 0.18, 0.5));
    a.update(dt);
    return;
  }

  if (c.role === 'prey') {
    let threatPos: THREE.Vector3 | null = null;
    let bestD = 34;
    for (const o of wildList) {
      if (o.role !== 'predator' || o.lifeState === 'dead' || !o.animal) continue;
      if (c.kind !== 'rabbit' && o.kind === 'fox') continue;
      const d = a.position.distanceTo(o.animal.position);
      if (d < bestD) { bestD = d; threatPos = o.animal.position; }
    }
    if (!threatPos && Math.hypot(snap.x - a.position.x, snap.z - a.position.z) < 12 && snap.speed > 3.5) {
      tmpDir.set(snap.x, snap.y, snap.z);
      threatPos = tmpDir;
    }
    if (threatPos) {
      c.actionLockTimer = 0;
      c.behaviorState = 'flee';
      const ax = a.position.x - threatPos.x;
      const az = a.position.z - threatPos.z;
      const len = Math.max(0.1, Math.hypot(ax, az));
      steerAroundLake(a.position.x, a.position.z, a.position.x + (ax / len) * 28, a.position.z + (az / len) * 28, c.target);
      a.moveTo(c.target, { speed: a.gears.gallop ?? a.gears.run ?? 8.5 });
      a.update(dt);
      return;
    }
  }

  if (c.actionLockTimer > 0) {
    c.actionLockTimer -= dt;
    if (c.behaviorState === 'attack' && c.attackDamagePending && c.actionLockTimer < 0.45) {
      c.attackDamagePending = false;
      resolvePredatorStrike(c, wildList);
    }
    if (c.behaviorState === 'drinking') c.thirst = clamp(c.thirst - dt * 28, 0, 100);
    if (c.behaviorState === 'forage') c.hunger = clamp(c.hunger - dt * 22, 0, 100);
    if (c.behaviorState === 'feed_carcass' && c.targetEntity) {
      c.hunger = clamp(c.hunger - dt * 28, 0, 100);
      c.energy = clamp(c.energy + dt * 10, 0, 100);
      c.targetEntity.carcassFood = Math.max(0, c.targetEntity.carcassFood - dt * 22);
    }
    if (c.behaviorState === 'sleep' || c.behaviorState === 'rest') c.energy = clamp(c.energy + dt * 14, 0, 100);
    a.update(dt);
    return;
  }

  if (c.role === 'predator' && tickPredatorAi(c, wildList, dt)) return;

  if (c.thirst > 58) {
    if (c.behaviorState !== 'seek_water') {
      c.behaviorState = 'seek_water';
      const shoreAng = Math.atan2(a.position.z - LAKE_CENTER.z, a.position.x - LAKE_CENTER.x) + ((c.seed % 5) - 2) * 0.14;
      findLakeShorePoint(shoreAng, -0.02, c.target);
    }
    lookAtLakeAndDrink(c, dt);
    return;
  }

  if (c.energy < 24 || (snap.timeOfDay === 'night' && !isNocturnal && Math.sin(c.phase) > 0.2)) {
    c.behaviorState = 'sleep';
    c.actionLockTimer = 7.5;
    a.stop();
    playSafe(a, 'sleep');
    a.update(dt);
    return;
  }

  c.timer -= dt;
  if (c.timer <= 0) {
    c.phase += 1.85;
    if (c.role === 'prey' && (c.hunger > 42 || Math.sin(c.phase * 1.6) > 0.3)) {
      c.behaviorState = 'forage';
      c.actionLockTimer = 3.8;
      a.stop();
      playSafe(a, 'eat');
      a.update(dt);
    } else {
      roamWildPerimeter(c, dt);
    }
    return;
  }
  a.update(dt);
}
