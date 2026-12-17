import * as THREE from 'three';
import { clamp } from '../../core/MathUtils.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { computeDetourTarget, pickSafeRoamPoint, playZooAction, resolveAnimalConstraints, type ZooAnimalRuntime } from './ZooCollisionAndSteer.ts';
import type { AnimalKind } from './ZooRoster.ts';
import { tickAquariumOrPond, tickAviaryEagle } from './ZooSpecialBehaviors.ts';

export { playZooAction, type ZooAnimalRuntime };

const ACTIVITY_POOLS: Partial<Record<AnimalKind, readonly string[]>> = {
  lion: ['walk', 'trot', 'roar', 'yawn', 'sleep', 'lie', 'drink', 'eat', 'sit', 'jump'],
  cheetah: ['walk', 'trot', 'run', 'sleep', 'lie', 'drink', 'eat', 'sit', 'jump'],
  bear: ['walk', 'trot', 'standup', 'dig', 'sniff', 'sleep', 'drink', 'eat', 'sit'],
  wolf: ['walk', 'trot', 'sit', 'lie', 'sleep', 'drink', 'eat', 'jump'],
  fox: ['walk', 'trot', 'pounce', 'listen', 'sit', 'sleep', 'drink', 'eat'],
  deer: ['walk', 'trot', 'eat', 'alert', 'stomp', 'sleep', 'drink', 'jump'],
  rabbit: ['hop', 'binky', 'periscope', 'groom', 'thump', 'eat', 'drink', 'sleep'],
  pig: ['walk', 'wallow', 'root', 'sniff', 'grunt', 'frolic', 'drink', 'sleep'],
  goat: ['walk', 'browse', 'bleat', 'headshake', 'paw', 'jump', 'drink', 'sleep'],
  snake: ['walk', 'coil', 'strike', 'drink', 'sleep']
};

const tmpLook = new THREE.Vector3();

function chooseNextActivity(rt: ZooAnimalRuntime, snap: WorldSnapshot): string {
  if (rt.thirst > 68 && !rt.recent.includes('drink')) return 'drink';
  if (rt.hunger > 65 && !rt.recent.includes('eat')) return 'eat';
  if ((rt.energy < 28 || snap.timeOfDay === 'night') && !rt.recent.includes('sleep')) return 'sleep';
  const pool = ACTIVITY_POOLS[rt.bp.kind] ?? ['walk', 'sleep', 'drink', 'eat'];
  const cands = pool.filter((act) => !rt.recent.includes(act));
  const list = cands.length > 0 ? cands : pool;
  rt.phase += 1.43;
  const chosen = list[Math.abs(Math.floor((rt.phase * 7.3 + rt.bp.seed) * 10)) % list.length];
  rt.recent.push(chosen);
  if (rt.recent.length > 3) rt.recent.shift();
  return chosen;
}

function startActivity(rt: ZooAnimalRuntime, act: string, peers: readonly ZooAnimalRuntime[]): void {
  const a = rt.animal;
  if (!a) return;
  rt.arrived = false; rt.moveTimer = 0;

  if (act === 'walk' || act === 'trot' || act === 'run' || act === 'hop' || act === 'frolic') {
    rt.target.copy(pickSafeRoamPoint(rt, peers));
    rt.state = 'moving'; rt.pendingAction = null; rt.lookTarget = null;
    const rawSpd = act === 'run' ? Math.min(7.8, a.gears.run ?? a.gears.trot ?? 6.0) : act === 'trot' || act === 'frolic' ? (a.gears.trot ?? a.gears.walk ?? 3.4) : (a.gears.walk ?? 1.8);
    a.lookAt(null); a.moveTo(rt.target, { speed: rawSpd });
    return;
  }

  let dest: THREE.Vector3 | null = null; let lookAt: THREE.Vector3 | null = null;
  if (act === 'drink') { dest = new THREE.Vector3(rt.enc.waterPos[0], 0.02, rt.enc.waterPos[1]); lookAt = new THREE.Vector3(rt.enc.waterLookAt[0], 0.1, rt.enc.waterLookAt[1]); }
  else if (act === 'eat' || act === 'browse' || act === 'root') { dest = new THREE.Vector3(rt.enc.foodPos[0], 0.02, rt.enc.foodPos[1]); lookAt = new THREE.Vector3(rt.enc.foodLookAt[0], 0.25, rt.enc.foodLookAt[1]); }
  else if (act === 'sleep' || act === 'lie' || act === 'wallow') dest = new THREE.Vector3(rt.enc.restPos[0] + Math.cos(rt.phase) * 0.9, 0.02, rt.enc.restPos[1] + Math.sin(rt.phase) * 0.9);
  else if (act === 'roar' || act === 'standup' || act === 'periscope' || act === 'alert' || act === 'sit') {
    dest = new THREE.Vector3(rt.enc.lookoutPos[0] + Math.cos(rt.phase) * 0.8, 0.02, rt.enc.lookoutPos[1] + Math.sin(rt.phase) * 0.8);
    lookAt = new THREE.Vector3(rt.enc.lookoutLookAt[0], 1.2, rt.enc.lookoutLookAt[1]);
  }

  if (dest && a.position.distanceTo(dest) > 1.5) {
    rt.target.copy(dest); rt.state = 'moving'; rt.pendingAction = act; rt.lookTarget = lookAt;
    a.lookAt(null); a.moveTo(rt.target, { speed: a.gears.walk ?? 2.0 });
    return;
  }
  rt.state = 'acting';
  rt.timer = act === 'sleep' ? 7.5 : act === 'wallow' ? 6.2 : 3.6 + (rt.bp.seed % 3) * 0.8;
  a.stop(); a.lookAt(lookAt);
  if (act === 'drink') rt.thirst = 0;
  if (act === 'eat' || act === 'browse' || act === 'root') rt.hunger = 0;
  if (act === 'sleep' || act === 'lie') rt.energy = 100;
  playZooAction(a, act, () => { rt.timer = 0.2; });
}

function checkPlayerReaction(rt: ZooAnimalRuntime, peers: readonly ZooAnimalRuntime[], snap: WorldSnapshot): boolean {
  const a = rt.animal!; const enc = rt.enc;
  const dist = Math.hypot(snap.x - a.position.x, snap.z - a.position.z);
  const inside = snap.x > enc.minX + 0.3 && snap.x < enc.maxX - 0.3 && snap.z > enc.minZ + 0.3 && snap.z < enc.maxZ - 0.3;
  if (!inside) {
    if ((rt.state === 'idle' || rt.state === 'acting') && dist < 7.0) { tmpLook.set(snap.x, snap.y + 1.45, snap.z); a.lookAt(tmpLook); }
    return false;
  }
  if (rt.reactCooldown > 0) return false;

  const k = rt.bp.kind; const crouching = snap.explorerCrouch > 0.4;
  if (k === 'deer' || k === 'rabbit' || k === 'fox' || k === 'cheetah') {
    const startleDist = crouching ? 3.2 : snap.speed > 4.2 ? 7.8 : 5.2;
    if (dist < startleDist) {
      rt.target.copy(pickSafeRoamPoint(rt, peers, [snap.x, snap.z]));
      rt.state = 'moving'; rt.moveTimer = 0; rt.arrived = false;
      rt.pendingAction = k === 'deer' ? 'alert' : k === 'rabbit' ? 'periscope' : k === 'fox' ? 'listen' : 'sit';
      rt.lookTarget = new THREE.Vector3(snap.x, snap.y + 1.4, snap.z); rt.reactCooldown = 4.6;
      a.lookAt(null); a.moveTo(rt.target, { speed: Math.min(7.5, a.gears.run ?? a.gears.trot ?? 4.8) });
      return true;
    }
    if (dist < 9.2 && rt.state !== 'moving') {
      rt.state = 'acting'; rt.timer = 3.2; rt.reactCooldown = 5.0; a.stop();
      tmpLook.set(snap.x, snap.y + 1.45, snap.z); a.lookAt(tmpLook);
      playZooAction(a, k === 'deer' ? 'alert' : k === 'rabbit' ? 'periscope' : 'listen');
      return true;
    }
  } else if ((k === 'lion' || k === 'bear' || k === 'wolf') && dist < 8.5) {
    rt.state = 'acting'; rt.timer = 3.4; rt.reactCooldown = 5.2; a.stop();
    tmpLook.set(snap.x, snap.y + 1.45, snap.z); a.lookAt(tmpLook);
    playZooAction(a, k === 'lion' ? (dist < 5.0 ? 'roar' : 'sit') : k === 'bear' ? (crouching ? 'sniff' : 'standup') : 'sit');
    return true;
  } else if ((k === 'pig' || k === 'goat') && dist < 8.2 && dist > 2.3) {
    const nx = (a.position.x - snap.x) / Math.max(0.1, dist); const nz = (a.position.z - snap.z) / Math.max(0.1, dist);
    rt.target.set(clamp(snap.x + nx * 2.1, enc.minX + rt.fencePad, enc.maxX - rt.fencePad), 0.02, clamp(snap.z + nz * 2.1, enc.minZ + rt.fencePad, enc.maxZ - rt.fencePad));
    rt.state = 'moving'; rt.moveTimer = 0; rt.arrived = false; rt.pendingAction = k === 'pig' ? 'sniff' : 'bleat';
    rt.lookTarget = new THREE.Vector3(snap.x, snap.y + 1.2, snap.z); rt.reactCooldown = 6.5;
    a.lookAt(null); a.moveTo(rt.target, { speed: a.gears.walk ?? 1.8 });
    return true;
  } else if (k === 'snake' && dist < 4.5) {
    rt.state = 'acting'; rt.timer = 3.4; rt.reactCooldown = 4.2; a.stop();
    tmpLook.set(snap.x, snap.y + 1.1, snap.z); a.lookAt(tmpLook);
    playZooAction(a, dist < 2.6 ? 'strike' : 'coil');
    return true;
  }
  return false;
}

export function tickZooAnimal(rt: ZooAnimalRuntime, peers: readonly ZooAnimalRuntime[], snap: WorldSnapshot, dt: number): void {
  const a = rt.animal;
  if (!a) return;
  if (rt.bp.role === 'swimmer' || rt.bp.role === 'amphibian') { tickAquariumOrPond(rt, peers, snap, dt); return; }
  if (rt.bp.role === 'aviary_bird') { tickAviaryEagle(rt, peers, snap, dt); return; }

  rt.hunger = clamp(rt.hunger + dt * 1.1, 0, 100);
  rt.thirst = clamp(rt.thirst + dt * 1.25, 0, 100);
  rt.energy = clamp(rt.energy - dt * (rt.state === 'moving' ? 1.5 : 0.4), 0, 100);
  rt.reactCooldown = Math.max(0, rt.reactCooldown - dt);

  if (!checkPlayerReaction(rt, peers, snap)) {
    if (rt.state === 'moving') {
      rt.moveTimer += dt; rt.steerTimer += dt; rt.stuckClock += dt;
      if (rt.steerTimer >= 0.35) { rt.steerTimer = 0; a.moveTo(computeDetourTarget(rt, peers) ?? rt.target, { speed: a.gears.walk ?? 2.0 }); }
      let stuck = false;
      if (rt.stuckClock >= 1.25) {
        rt.stuckClock = 0;
        stuck = Math.hypot(a.position.x - rt.lastCheckX, a.position.z - rt.lastCheckZ) < 0.28;
        rt.lastCheckX = a.position.x; rt.lastCheckZ = a.position.z;
      }
      if (rt.arrived || a.position.distanceTo(rt.target) < 1.25 || rt.moveTimer > 6.0 || stuck) {
        a.stop(); rt.arrived = false;
        const canAct = !stuck || !rt.lookTarget || a.position.distanceTo(rt.lookTarget) < 3.6;
        if (rt.pendingAction && canAct) {
          const act = rt.pendingAction; rt.pendingAction = null; rt.state = 'acting';
          rt.timer = act === 'sleep' ? 7.5 : act === 'wallow' ? 6.2 : 4.0;
          a.lookAt(rt.lookTarget);
          if (act === 'drink') rt.thirst = 0;
          if (act === 'eat' || act === 'browse' || act === 'root') rt.hunger = 0;
          if (act === 'sleep' || act === 'lie') rt.energy = 100;
          playZooAction(a, act, () => { rt.timer = 0.2; });
        } else { rt.pendingAction = null; rt.state = 'idle'; rt.timer = 1.2 + (rt.bp.seed % 3) * 0.6; }
      }
    } else { rt.timer -= dt; if (rt.timer <= 0) startActivity(rt, chooseNextActivity(rt, snap), peers); }
  }
  a.update(dt);
  if (resolveAnimalConstraints(rt, peers, snap)) a.update(0);
}