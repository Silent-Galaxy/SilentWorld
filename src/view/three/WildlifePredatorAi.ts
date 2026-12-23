import * as THREE from 'three';
import { LAKE_CENTER, steerPointOutsideWater } from './WildlifePerches.ts';
import { playSafe, type ManagedAnimal } from './WildlifeTypes.ts';

const tmpLook = new THREE.Vector3();

export function killAnimal(target: ManagedAnimal): void {
  if (target.lifeState === 'dead') return;
  target.lifeState = 'dead';
  target.behaviorState = 'dead';
  target.hp = 0;
  target.deathTimer = 0;
  target.carcassFood = 100;
  target.actionLockTimer = 0;
  target.targetEntity = null;
  if (target.animal) {
    target.animal.stop();
    target.animal.lookAt(null);
    playSafe(target.animal, 'death');
  }
}

export function resolvePredatorStrike(pred: ManagedAnimal, wildList: readonly ManagedAnimal[]): void {
  const pa = pred.animal;
  if (!pa || pred.lifeState === 'dead') return;
  let hit: ManagedAnimal | null = null;
  let bestD = 3.8;
  for (const o of wildList) {
    if (o === pred || o.lifeState === 'dead' || !o.animal || (o.role !== 'prey' && o.role !== 'reptile')) continue;
    const d = pa.position.distanceTo(o.animal.position);
    if (d < bestD) { bestD = d; hit = o; }
  }
  if (!hit) return;

  const dmg = pred.kind === 'lion' ? 60 : pred.kind === 'bear' ? 58 : pred.kind === 'wolf' ? 46 : 36;
  hit.hp -= dmg;
  if (hit.hp <= 0) {
    killAnimal(hit);
    pred.behaviorState = 'feed_carcass';
    pred.targetEntity = hit;
    pred.huntCooldown = 20 + (pred.seed % 6);
  } else if (hit.animal) {
    playSafe(hit.animal, 'hit');
  }
}

export function steerAroundLake(fromX: number, fromZ: number, fx: number, fz: number, out: THREE.Vector3): void {
  steerPointOutsideWater(fromX, fromZ, fx, fz, out, 3.6);
}

function findNearestCarcass(pos: THREE.Vector3, wildList: readonly ManagedAnimal[], maxDist: number): ManagedAnimal | null {
  let best: ManagedAnimal | null = null;
  let bestD = maxDist;
  for (const w of wildList) {
    if (w.lifeState !== 'dead' || w.carcassFood <= 0 || !w.animal) continue;
    const d = pos.distanceTo(w.animal.position);
    if (d < bestD) { bestD = d; best = w; }
  }
  return best;
}

export function tickPredatorAi(c: ManagedAnimal, wildList: readonly ManagedAnimal[], dt: number): boolean {
  const a = c.animal;
  if (!a) return false;
  const carcass = c.hunger > 25 ? findNearestCarcass(a.position, wildList, 65) : null;
  if (carcass?.animal) {
    c.behaviorState = 'feed_carcass';
    c.targetEntity = carcass;
    if (a.position.distanceTo(carcass.animal.position) <= 2.3) {
      c.actionLockTimer = 4.2;
      a.stop();
      a.lookAt(carcass.animal.position);
      playSafe(a, 'eat');
    } else {
      steerPointOutsideWater(a.position.x, a.position.z, carcass.animal.position.x, carcass.animal.position.z, c.target);
      a.moveTo(c.target, { speed: a.gears.trot ?? a.gears.walk ?? 3.6 });
    }
    a.update(dt);
    return true;
  }

  if (c.hunger > 38 && c.huntCooldown <= 0 && c.energy > 18) {
    let prey: ManagedAnimal | null = null;
    let bestD = 76;
    for (const o of wildList) {
      if (o.role !== 'prey' || o.lifeState === 'dead' || !o.animal) continue;
      if (c.kind === 'fox' && o.kind !== 'rabbit') continue;
      const d = a.position.distanceTo(o.animal.position);
      if (d < bestD) { bestD = d; prey = o; }
    }
    if (prey?.animal) {
      c.chaseTimer += dt;
      if (c.chaseTimer > 12) {
        c.chaseTimer = 0; c.huntCooldown = 12; c.behaviorState = 'rest'; c.actionLockTimer = 3.5;
        playSafe(a, 'lie'); a.update(dt); return true;
      }
      if (bestD <= 2.75) {
        c.behaviorState = 'attack'; c.actionLockTimer = 0.85; c.attackDamagePending = true; c.chaseTimer = 0;
        a.stop(); a.lookAt(prey.animal.position); playSafe(a, 'attack');
      } else {
        c.behaviorState = bestD > 26 ? 'stalk' : 'chase';
        const spd = bestD > 26 ? (a.gears.trot ?? a.gears.walk ?? 3.4) : (a.gears.run ?? a.gears.gallop ?? 8.2);
        steerPointOutsideWater(a.position.x, a.position.z, prey.animal.position.x, prey.animal.position.z, c.target);
        a.moveTo(c.target, { speed: spd });
      }
      a.update(dt);
      return true;
    }
  }
  c.chaseTimer = 0;
  return false;
}

export function lookAtLakeAndDrink(c: ManagedAnimal, dt: number): void {
  const a = c.animal;
  if (!a) return;
  if (a.position.distanceTo(c.target) <= 2.4) {
    c.behaviorState = 'drinking';
    c.actionLockTimer = 4.5;
    a.stop();
    tmpLook.set(LAKE_CENTER.x, LAKE_CENTER.waterY, LAKE_CENTER.z);
    a.lookAt(tmpLook);
    playSafe(a, 'drink');
  } else {
    steerPointOutsideWater(a.position.x, a.position.z, c.target.x, c.target.z, tmpLook, 0.2);
    a.moveTo(tmpLook, { speed: a.gears.walk ?? 2.3 });
  }
  a.update(dt);
}

export function roamWildPerimeter(c: ManagedAnimal, dt: number): void {
  const a = c.animal;
  if (!a) return;
  c.behaviorState = 'idle';
  const curAng = Math.atan2(a.position.z - LAKE_CENTER.z, a.position.x - LAKE_CENTER.x);
  const dir = c.seed % 2 === 0 ? 1 : -1;
  const ang = curAng + dir * (0.35 + (c.seed % 3) * 0.14);
  const rad = LAKE_CENTER.waterRadius + 8 + (c.seed % 4) * 7;
  steerPointOutsideWater(a.position.x, a.position.z, LAKE_CENTER.x + Math.cos(ang) * rad, LAKE_CENTER.z + Math.sin(ang) * rad, c.target);
  a.moveTo(c.target, { speed: a.gears.walk ?? 2.3 });
  c.timer = 4.0 + (c.seed % 4);
  a.update(dt);
}

