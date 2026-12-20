import * as THREE from 'three';
import type { createAnimal } from 'procedural-animals';

export type AnimalKind = Extract<Parameters<typeof createAnimal>[0], string>;
export type ProceduralAnimal = Awaited<ReturnType<typeof createAnimal>>;

export interface PooledAnimalSnapshot {
  readonly id: string; readonly kind: string; readonly role?: string; readonly variant?: string;
  readonly sex: 'male' | 'female'; readonly age: 'adult' | 'juvenile'; readonly seed: number;
  readonly sizeOverride?: number; readonly shapeOverride?: Record<string, number>; readonly x: number; readonly y: number; readonly z: number; readonly yaw: number;
  readonly climb?: number; readonly speed: number; readonly action: string;
  readonly lookX: number | null; readonly lookY?: number | null; readonly lookZ: number | null;
  readonly sheltered?: boolean;
}

export interface PoolEntry {
  snap: PooledAnimalSnapshot; animal: ProceduralAnimal | null; meshes: THREE.Mesh[];
  lastAction: string; wasMoving: boolean; wasCulled: boolean; accumDt: number;
  shadowOn: boolean; coveringsOn: boolean; lod: 0 | 1 | 2; modelGroundY: number;
}

interface BirdMotionInternal {
  motion?: {
    reset?(p: THREE.Vector3, heading: number): void;
    cfg?: { flight?: { clearance?: number } };
  };
}

const posVec = new THREE.Vector3();
const velVec = new THREE.Vector3();
const zeroVec = new THREE.Vector3();
const lookVec = new THREE.Vector3();

export function initPooledAnimal(entry: PoolEntry, sp: PooledAnimalSnapshot, animal: ProceduralAnimal): void {
  animal.object.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.frustumCulled = false;
      o.castShadow = false;
      entry.meshes.push(o);
    }
  });
  entry.modelGroundY = sp.y;
  posVec.set(sp.x, sp.y, sp.z);
  if (sp.role === 'aviary_bird') {
    if (sp.action === 'fly' || sp.action === 'takeoff') {
      animal.move({ speed: Math.max(5.5, sp.speed), heading: sp.yaw, climb: 0.8 });
      entry.wasMoving = true;
      entry.lastAction = 'fly';
    } else {
      entry.lastAction = sp.action;
      animal.follow(posVec, zeroVec, { heading: sp.yaw });
      if (sp.action !== 'stand' && sp.action !== 'idle') void animal.play(sp.action).catch(() => undefined);
    }
  } else if (sp.role === 'swimmer') {
    velVec.set(Math.sin(sp.yaw) * sp.speed, 0, Math.cos(sp.yaw) * sp.speed);
    animal.follow(posVec, velVec, { heading: sp.yaw });
    entry.wasMoving = true;
  } else if (sp.speed <= 0.15 && sp.action !== 'stand' && sp.action !== 'idle') {
    entry.lastAction = sp.action;
    void animal.play(sp.action).catch(() => undefined);
  }
  animal.update(0.016);
}

export function resetCulledPooledAnimal(rt: PoolEntry, item: PooledAnimalSnapshot): void {
  const a = rt.animal!;
  if (rt.lastAction && rt.lastAction !== 'stand' && rt.lastAction !== 'idle' && rt.lastAction !== 'fly' && rt.lastAction !== 'landing') {
    a.stopAction(rt.lastAction);
  }
  rt.lastAction = '';
  rt.wasMoving = false;
  posVec.set(item.x, item.y, item.z);
  if (item.role === 'aviary_bird') {
    rt.modelGroundY = item.y;
    a.stopAction();
    (a as unknown as BirdMotionInternal).motion?.reset?.(posVec, item.yaw);
    a.follow(posVec, zeroVec, { heading: item.yaw });
    a.update(0.016);
    return;
  }
  if (item.role === 'swimmer') {
    a.stop();
    a.position.set(item.x, item.y, item.z);
    velVec.set(Math.sin(item.yaw) * item.speed, 0, Math.cos(item.yaw) * item.speed);
    a.follow(posVec, velVec, { heading: item.yaw });
    a.update(0.016);
    return;
  }
  a.stop();
  a.position.set(item.x, item.y, item.z);
  a.move({ speed: 0, heading: item.yaw });
  a.update(0.016);
}

export function stepPooledAnimalMotion(
  rt: PoolEntry,
  item: PooledAnimalSnapshot,
  stepDt: number,
  losCheck?: (x1: number, z1: number, x2: number, z2: number) => boolean
): void {
  const a = rt.animal!;
  if (item.role === 'aviary_bird') {
    const internal = a as unknown as BirdMotionInternal;
    const clearance = internal.motion?.cfg?.flight?.clearance ?? 2.0;
    const wantAir = item.action === 'fly' || item.action === 'takeoff';
    const mode = a.state.mode as string;
    if (wantAir) {
      if (rt.lastAction && rt.lastAction !== 'fly' && rt.lastAction !== 'takeoff' && rt.lastAction !== 'landing') {
        a.stopAction(rt.lastAction);
      }
      rt.lastAction = item.action;
      rt.wasMoving = true;
      a.lookAt(null);
      if (mode === 'ground' || mode === 'perch') {
        rt.modelGroundY = item.y;
        a.move({ speed: Math.max(5.5, item.speed), heading: item.yaw, climb: 0.8 });
      } else if (!a.state.grounded && mode !== 'landing') {
        rt.modelGroundY = item.y - clearance - 1.0;
        const spd = Math.max(5.5, item.speed);
        posVec.set(item.x, item.y - clearance * 0.5, item.z);
        velVec.set(Math.sin(item.yaw) * spd, (item.climb ?? 0) * spd * 0.4, Math.cos(item.yaw) * spd);
        a.follow(posVec, velVec, { heading: item.yaw });
      }
    } else {
      rt.modelGroundY = item.y;
      if (!a.state.grounded) {
        if (rt.lastAction !== 'landing') {
          rt.lastAction = 'landing';
          void a.play(item.y > 0.8 ? 'perch' : 'land', { target: posVec.set(item.x, item.y, item.z) }).catch(() => undefined);
        }
      } else {
        if (rt.wasMoving) rt.wasMoving = false;
        const desyncSq = (a.position.x - item.x) ** 2 + (a.position.z - item.z) ** 2;
        if (desyncSq > 6.25 || Math.abs(a.position.y - item.y) > 1.8) {
          internal.motion?.reset?.(posVec.set(item.x, item.y, item.z), item.yaw);
        }
        if (rt.lastAction !== item.action) {
          if (rt.lastAction && rt.lastAction !== 'fly' && rt.lastAction !== 'takeoff' && rt.lastAction !== 'landing') a.stopAction(rt.lastAction);
          rt.lastAction = item.action;
          if (item.action !== 'stand' && item.action !== 'idle') void a.play(item.action).catch(() => undefined);
        }
        if (item.lookX !== null && item.lookZ !== null) {
          lookVec.set(item.lookX, item.lookY ?? item.y, item.lookZ);
          a.lookAt(lookVec);
        } else a.lookAt(null);
        a.follow(posVec.set(item.x, item.y, item.z), zeroVec, { heading: item.yaw });
      }
    }
    a.update(stepDt);
    return;
  }

  if (item.role === 'swimmer') {
    if (rt.lastAction && rt.lastAction !== item.action) { a.stopAction(rt.lastAction); rt.lastAction = ''; }
    if (item.action === 'burst' && rt.lastAction !== 'burst') {
      rt.lastAction = 'burst';
      void a.play('burst').catch(() => undefined);
    }
    rt.wasMoving = true;
    posVec.set(item.x, item.y, item.z);
    velVec.set(Math.sin(item.yaw) * item.speed, (item.climb ?? 0) * item.speed * 0.45, Math.cos(item.yaw) * item.speed);
    a.follow(posVec, velVec, { heading: item.yaw });
    a.update(stepDt);
    return;
  }

  const isSnake = item.role === 'reptile';
  const moving = item.speed > 0.15;
  if (moving) {
    if (rt.lastAction) { if (rt.lastAction !== 'stand' && rt.lastAction !== 'idle') a.stopAction(rt.lastAction); rt.lastAction = ''; }
    rt.wasMoving = true;
    posVec.set(item.x, item.y, item.z);
    const desyncSq = (a.position.x - item.x) ** 2 + (a.position.z - item.z) ** 2;
    const maxDesync = isSnake ? 20.0 : 2.25;
    if (desyncSq > maxDesync || (!isSnake && losCheck && !losCheck(a.position.x, a.position.z, item.x, item.z))) {
      a.stop();
      a.position.set(item.x, item.y, item.z);
      a.move({ speed: 0, heading: item.yaw });
      a.update(0.016);
    }
    velVec.set(Math.sin(item.yaw) * item.speed, 0, Math.cos(item.yaw) * item.speed);
    a.follow(posVec, velVec, { heading: item.yaw });
  } else {
    if (rt.wasMoving) {
      rt.wasMoving = false;
      posVec.set(item.x, item.y, item.z);
      a.follow(posVec, zeroVec, { heading: item.yaw });
    }
    if (item.lookX !== null && item.lookZ !== null) {
      lookVec.set(item.lookX, item.lookY ?? item.y + 0.45, item.lookZ);
      a.lookAt(lookVec);
    } else a.lookAt(null);
    if (item.action !== rt.lastAction) {
      const prevAct = rt.lastAction;
      rt.lastAction = item.action;
      if (prevAct && prevAct !== 'stand' && prevAct !== 'idle') a.stopAction(prevAct);
      if (item.action !== 'idle' && item.action !== 'stand') {
        const useTarget = isSnake && (item.action === 'strike' || item.action === 'eat') && item.lookX !== null;
        void a.play(item.action, useTarget ? { target: lookVec } : undefined).catch(() => undefined);
      }
    }
  }
  a.update(stepDt);
}