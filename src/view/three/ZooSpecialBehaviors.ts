import * as THREE from 'three';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { ZOO_AQUARIUM_TANK, ZOO_AVIARY_PERCHES, ZOO_FROG_POOL } from '../../model/world/data/ZooLayout.ts';
import { playZooAction, resolveAnimalConstraints, type ZooAnimalRuntime } from './ZooCollisionAndSteer.ts';

const tmpLook = new THREE.Vector3();

export function tickAquariumOrPond(rt: ZooAnimalRuntime, peers: readonly ZooAnimalRuntime[], snap: WorldSnapshot, dt: number): void {
  const a = rt.animal!;
  rt.timer -= dt;
  rt.reactCooldown = Math.max(0, rt.reactCooldown - dt);
  if (rt.bp.role === 'swimmer') {
    rt.phase += dt * 0.45;
    const tx = ZOO_AQUARIUM_TANK.cx + Math.sin(rt.phase + rt.bp.seed) * 4.5;
    const tz = ZOO_AQUARIUM_TANK.cz + Math.sin(rt.phase * 1.45 + rt.bp.seed * 0.5) * 2.2;
    const distP = Math.hypot(snap.x - a.position.x, snap.z - a.position.z);
    if (rt.timer <= 0 || (distP < 4.2 && snap.speed > 3.5 && rt.reactCooldown <= 0)) {
      rt.timer = 5 + (rt.bp.seed % 4); rt.reactCooldown = 3.0; playZooAction(a, 'burst');
    }
    a.move({ speed: a.gears.walk ?? 1.15, heading: Math.atan2(tx - a.position.x, tz - a.position.z) });
  } else {
    const distP = Math.hypot(snap.x - a.position.x, snap.z - a.position.z);
    if (distP < 3.0 && snap.speed > 2.0 && rt.reactCooldown <= 0) {
      rt.reactCooldown = 3.5;
      rt.target.set(ZOO_FROG_POOL.cx + Math.cos(rt.phase + 2) * 3.5, ZOO_FROG_POOL.waterY, ZOO_FROG_POOL.cz);
      rt.state = 'moving'; a.moveTo(rt.target, { speed: a.gears.walk ?? 1.3 });
    } else if (rt.state === 'moving') {
      rt.moveTimer += dt;
      if (rt.arrived || a.position.distanceTo(rt.target) < 0.7 || rt.moveTimer > 4.2) {
        a.stop(); rt.arrived = false; rt.state = 'acting'; rt.timer = 3.2 + (rt.bp.seed % 4);
        playZooAction(a, rt.bp.seed % 2 === 0 ? 'croak' : 'blink');
      }
    } else if (rt.timer <= 0) {
      rt.phase += 1.9;
      rt.target.set(ZOO_FROG_POOL.cx + Math.cos(rt.phase) * 5.0, ZOO_FROG_POOL.waterY, ZOO_FROG_POOL.cz + Math.sin(rt.phase * 1.3) * 1.8);
      rt.state = 'moving'; rt.moveTimer = 0; rt.arrived = false; a.moveTo(rt.target, { speed: a.gears.walk ?? 1.1 });
    }
  }
  a.update(dt);
  if (resolveAnimalConstraints(rt, peers, snap)) a.update(0);
}

export function tickAviaryEagle(rt: ZooAnimalRuntime, peers: readonly ZooAnimalRuntime[], snap: WorldSnapshot, dt: number): void {
  const a = rt.animal!;
  rt.timer -= dt;
  rt.reactCooldown = Math.max(0, rt.reactCooldown - dt);
  const inside = snap.x > rt.enc.minX && snap.x < rt.enc.maxX && snap.z > rt.enc.minZ && snap.z < rt.enc.maxZ;
  const startle = inside && a.position.y < 1.5 && Math.hypot(snap.x - a.position.x, snap.z - a.position.z) < 4.8 && rt.reactCooldown <= 0;
  if (rt.state === 'flying') {
    rt.moveTimer += dt;
    if (rt.arrived || a.position.distanceTo(rt.target) < 1.5 || rt.moveTimer > 7.5) {
      a.stop(); rt.arrived = false; rt.state = 'acting';
      const groundStop = rt.target.y < 1.0;
      rt.timer = groundStop ? 3.5 : 5.0 + (rt.bp.seed % 4);
      playZooAction(a, groundStop ? 'drink' : 'perch');
    }
  } else if (rt.timer <= 0 || startle) {
    rt.phase += 1.7;
    if (startle) rt.reactCooldown = 5.0;
    if (!startle && Math.sin(rt.phase * 2.1) > 0.65) rt.target.set(rt.enc.waterPos[0], 0.02, rt.enc.waterPos[1]);
    else {
      const p = ZOO_AVIARY_PERCHES[Math.abs(Math.floor(rt.phase * 5 + rt.bp.seed)) % ZOO_AVIARY_PERCHES.length];
      rt.target.set(p[0], p[1], p[2]);
    }
    rt.state = 'flying'; rt.moveTimer = 0; rt.arrived = false;
    a.lookAt(null); a.stopAction('perch'); playZooAction(a, 'takeoff');
    a.moveTo(rt.target, { speed: a.gears.flap ?? a.gears.walk ?? 7.5 });
  } else if (Math.hypot(snap.x - a.position.x, snap.z - a.position.z) < 12) {
    tmpLook.set(snap.x, snap.y + 1.5, snap.z); a.lookAt(tmpLook);
  }
  a.update(dt);
  if (rt.state !== 'flying' && resolveAnimalConstraints(rt, peers, snap)) a.update(0);
}