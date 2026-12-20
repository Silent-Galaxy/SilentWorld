import * as THREE from 'three';
import { sampleTerrain } from '../../model/world/TerrainSampler.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { findLakeShorePoint, LAKE_CENTER, type PerchRegistry } from './WildlifePerches.ts';
import { playSafe, STABLE_TROUGH_POS, type ManagedAnimal } from './WildlifeTypes.ts';

const tmpLook = new THREE.Vector3();

function tickChicken(c: ManagedAnimal, snap: WorldSnapshot, dt: number): void {
  const a = c.animal;
  if (!a) return;
  if (c.actionLockTimer > 0) {
    c.actionLockTimer -= dt;
    a.update(dt);
    return;
  }
  c.thirst = Math.min(100, c.thirst + dt * 1.1);
  if (snap.timeOfDay === 'night') {
    c.behaviorState = 'sleep';
    c.actionLockTimer = 6.0;
    playSafe(a, 'sleep');
    a.update(dt);
    return;
  }
  c.timer -= dt;
  if (c.timer <= 0) {
    c.phase += 1.7;
    if (c.thirst > 65) {
      c.target.copy(STABLE_TROUGH_POS);
      a.moveTo(c.target, { speed: a.gears.walk ?? 1.4 });
      if (a.position.distanceTo(STABLE_TROUGH_POS) < 2.2) {
        c.thirst = 0;
        c.actionLockTimer = 3.5;
        playSafe(a, 'drink');
      }
    } else if (Math.sin(c.phase * 1.9) > 0.35) {
      c.actionLockTimer = 3.2;
      playSafe(a, 'eat');
    } else {
      const rx = c.homeX + Math.cos(c.phase) * c.roamRadius;
      const rz = c.homeZ + Math.sin(c.phase * 1.3) * c.roamRadius;
      c.target.set(rx, sampleTerrain(rx, rz).height, rz);
      a.moveTo(c.target, { speed: a.gears.walk ?? 1.4 });
    }
    c.timer = 2.8 + (c.seed % 3);
  }
  a.update(dt);
}

function launchFlight(b: ManagedAnimal, dest: THREE.Vector3, isGroundStop: boolean): void {
  const a = b.animal;
  if (!a) return;
  b.behaviorState = 'bird_taking_off';
  b.arrived = false;
  b.landed = false;
  b.glidingPhase = false;
  b.flightTimer = 0;
  b.actionLockTimer = 0.48;
  b.groundForage = isGroundStop;
  b.target.copy(dest);
  a.lookAt(null);
  a.stopAction('perch');
  playSafe(a, 'takeoff');
}

export function tickBird(
  b: ManagedAnimal,
  perches: PerchRegistry,
  wildList: readonly ManagedAnimal[],
  snap: WorldSnapshot,
  dt: number
): void {
  if (b.kind === 'chicken') {
    tickChicken(b, snap, dt);
    return;
  }
  const a = b.animal;
  if (!a) return;

  b.hunger = Math.min(100, b.hunger + dt * 0.9);
  b.thirst = Math.min(100, b.thirst + dt * 0.8);

  if (b.behaviorState === 'bird_taking_off') {
    b.actionLockTimer -= dt;
    if (b.actionLockTimer <= 0) {
      b.behaviorState = 'bird_flying';
      a.moveTo(b.target, { speed: a.gears.flap ?? a.gears.walk ?? 9.5 });
    }
    a.update(dt);
    return;
  }

  if (b.behaviorState === 'bird_flying') {
    b.flightTimer += dt;
    const dist3D = a.position.distanceTo(b.target);
    if (!b.glidingPhase && dist3D > 8 && dist3D < 26 && b.flightTimer > 1.5) {
      b.glidingPhase = true;
      a.moveTo(b.target, { speed: a.gears.glide ?? a.gears.flap ?? 8.2 });
    }
    if (b.arrived || b.landed || dist3D < 1.8 || b.flightTimer > 18) {
      a.stop();
      b.arrived = false;
      b.landed = false;
      if (b.pendingPerch) {
        b.perchNode = b.pendingPerch;
        b.pendingPerch = null;
      }
      if (b.groundForage) {
        b.behaviorState = 'forage';
        b.actionLockTimer = 3.6;
        playSafe(a, b.thirst > 60 ? 'drink' : 'eat');
        if (b.thirst > 60) b.thirst = 0;
        else b.hunger = Math.max(0, b.hunger - 35);
      } else {
        b.behaviorState = 'bird_perched';
        b.timer = 4.5 + ((b.seed + Math.floor(b.phase * 3)) % 7);
        playSafe(a, 'perch');
      }
    }
    a.update(dt);
    return;
  }

  if (b.behaviorState === 'forage') {
    b.actionLockTimer -= dt;
    if (b.actionLockTimer <= 0) {
      b.phase += 1.9;
      const zones: ('plaza' | 'city' | 'stable' | 'wild')[] = b.zone === 'sky' ? ['plaza', 'city', 'wild'] : ['plaza', 'city'];
      const nxt = perches.pickCrossPlazaTarget(a.position, zones, b.tallPerch, 24, 160, b.id, b.phase);
      if (nxt) {
        b.pendingPerch = nxt;
        launchFlight(b, nxt.pos, false);
      } else {
        b.behaviorState = 'bird_perched';
        b.timer = 1.8;
      }
    }
    a.update(dt);
    return;
  }

  b.timer -= dt;
  const playerHoriz = Math.hypot(snap.x - a.position.x, snap.z - a.position.z);
  const startled = playerHoriz < 7.5 && snap.speed > 2.2;
  if (b.timer > 0 && !startled) {
    if (Math.sin(b.timer * 1.4) > 0.4) tmpLook.set(snap.x, snap.y + 1.5, snap.z);
    else tmpLook.set(Math.sin(b.timer + b.seed) * 18, a.position.y - 1.5, Math.cos(b.timer) * 18);
    a.lookAt(tmpLook);
    a.update(dt);
    return;
  }

  b.phase += 2.15;
  perches.releasePerch(b.perchNode, b.id);
  b.perchNode = null;

  const nearOasis = Math.hypot(a.position.x - LAKE_CENTER.x, a.position.z - LAKE_CENTER.z) < 180;
  if (b.kind === 'eagle' && nearOasis && b.hunger > 45) {
    const carcass = wildList.find((w) => w.lifeState === 'dead' && w.carcassFood > 0 && w.animal);
    if (carcass?.animal) {
      launchFlight(b, carcass.animal.position.clone(), true);
      a.update(dt);
      return;
    }
  }
  if (b.kind === 'crow' && !startled && (b.thirst > 68 || Math.sin(b.phase * 2.3) > 0.8)) {
    if (b.thirst > 68) {
      launchFlight(b, STABLE_TROUGH_POS, true);
      a.update(dt);
      return;
    }
    const px = Math.cos(b.phase) * 15;
    const pz = Math.sin(b.phase * 1.2) * 15;
    launchFlight(b, new THREE.Vector3(px, sampleTerrain(px, pz).height, pz), true);
    a.update(dt);
    return;
  }

  const zones: ('plaza' | 'city' | 'stable' | 'wild')[] = b.kind === 'eagle' ? ['plaza', 'city', 'wild'] : ['plaza', 'city', 'stable'];
  const minD = b.kind === 'eagle' ? 55 : 32;
  const maxD = b.kind === 'eagle' ? 420 : 125;
  const nextNode = perches.pickCrossPlazaTarget(a.position, zones, b.tallPerch, minD, maxD, b.id, b.phase);
  if (nextNode) {
    b.pendingPerch = nextNode;
    launchFlight(b, nextNode.pos, false);
  } else {
    b.timer = 3.0;
    if (b.kind === 'eagle') launchFlight(b, findLakeShorePoint(b.phase), true);
  }
  a.update(dt);
}