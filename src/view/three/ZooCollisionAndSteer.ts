import * as THREE from 'three';
import { clamp } from '../../core/MathUtils.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { ZOO_AQUARIUM_TANK, type ZooEnclosureDef } from '../../model/world/data/ZooLayout.ts';
import type { ProceduralAnimal, ZooAnimalBlueprint } from './ZooRoster.ts';

export type ZooMoveState = 'idle' | 'acting' | 'moving' | 'flying';

export interface ZooAnimalRuntime {
  readonly bp: ZooAnimalBlueprint;
  readonly enc: ZooEnclosureDef;
  readonly radius: number;
  readonly fencePad: number;
  animal: ProceduralAnimal | null;
  state: ZooMoveState;
  pendingAction: string | null;
  lookTarget: THREE.Vector3 | null;
  target: THREE.Vector3;
  recent: string[];
  phase: number;
  timer: number;
  moveTimer: number;
  steerTimer: number;
  reactCooldown: number;
  stuckClock: number;
  lastCheckX: number;
  lastCheckZ: number;
  hunger: number;
  thirst: number;
  energy: number;
  arrived: boolean;
  shadowOn: boolean;
  coveringsOn: boolean;
  lod: 0 | 1 | 2;
}

export function playZooAction(a: ProceduralAnimal, clip: string, onRefused?: () => void): void {
  void a.play(clip).then((res) => { if (res === 'refused') onRefused?.(); }).catch(() => onRefused?.());
}

export function isPointBlockedInEnclosure(x: number, z: number, r: number, enc: ZooEnclosureDef, peers: readonly ZooAnimalRuntime[], self: ZooAnimalRuntime): boolean {
  for (const sp of enc.solidSpots) if (Math.hypot(x - sp.x, z - sp.z) < sp.r + r + 0.35) return true;
  for (const bx of enc.solidBoxes) if (x > bx.minX - r - 0.3 && x < bx.maxX + r + 0.3 && z > bx.minZ - r - 0.3 && z < bx.maxZ + r + 0.3) return true;
  for (const p of peers) if (p !== self && p.animal && Math.hypot(x - p.animal.position.x, z - p.animal.position.z) < r + p.radius + 0.45) return true;
  return false;
}

export function pickSafeRoamPoint(rt: ZooAnimalRuntime, peers: readonly ZooAnimalRuntime[], awayFrom?: readonly [number, number]): THREE.Vector3 {
  const e = rt.enc; const pad = rt.fencePad;
  const minZ = rt.bp.role === 'amphibian' ? ZOO_AQUARIUM_TANK.maxZ + 0.85 : e.minZ + pad;
  let best = new THREE.Vector3((e.minX + e.maxX) * 0.5, 0.02, (minZ + e.maxZ) * 0.5);
  let bestScore = -Infinity;
  for (let tries = 0; tries < 12; tries++) {
    rt.phase += 1.618;
    const x = e.minX + pad + (0.5 + 0.5 * Math.sin(rt.phase * 1.37 + rt.bp.seed)) * (e.maxX - e.minX - pad * 2);
    const z = minZ + (0.5 + 0.5 * Math.cos(rt.phase * 2.13 + rt.bp.seed * 0.7)) * (e.maxZ - minZ - pad);
    if (isPointBlockedInEnclosure(x, z, rt.radius, e, peers, rt)) continue;
    if (rt.animal && Math.hypot(x - rt.animal.position.x, z - rt.animal.position.z) < 2.1) continue;
    const awayScore = awayFrom ? Math.hypot(x - awayFrom[0], z - awayFrom[1]) : 1;
    if (awayScore > bestScore) { bestScore = awayScore; best.set(x, 0.02, z); if (!awayFrom) break; }
  }
  return best;
}

export function computeDetourTarget(rt: ZooAnimalRuntime, peers: readonly ZooAnimalRuntime[]): THREE.Vector3 | null {
  const a = rt.animal;
  if (!a) return null;
  const dx = rt.target.x - a.position.x; const dz = rt.target.z - a.position.z;
  const distToGoal = Math.hypot(dx, dz);
  if (distToGoal < 1.2) return null;
  const ux = dx / distToGoal; const uz = dz / distToGoal;
  const lookAhead = Math.min(distToGoal, 2.2);
  const side = rt.bp.seed % 2 === 0 ? 1 : -1;

  for (const sp of rt.enc.solidSpots) {
    const px = sp.x - a.position.x; const pz = sp.z - a.position.z;
    const proj = px * ux + pz * uz;
    if (proj <= 0 || proj > lookAhead + sp.r) continue;
    const clearance = sp.r + rt.radius + 0.55;
    if (Math.abs(px * uz - pz * ux) < clearance) {
      return new THREE.Vector3(clamp(sp.x - uz * side * (clearance + 0.6), rt.enc.minX + rt.fencePad, rt.enc.maxX - rt.fencePad), a.position.y, clamp(sp.z + ux * side * (clearance + 0.6), rt.enc.minZ + rt.fencePad, rt.enc.maxZ - rt.fencePad));
    }
  }
  for (const bx of rt.enc.solidBoxes) {
    const cx = (bx.minX + bx.maxX) * 0.5; const cz = (bx.minZ + bx.maxZ) * 0.5;
    const br = Math.hypot(bx.maxX - bx.minX, bx.maxZ - bx.minZ) * 0.5;
    const px = cx - a.position.x; const pz = cz - a.position.z;
    const proj = px * ux + pz * uz;
    if (proj <= 0 || proj > lookAhead + br) continue;
    const clearance = br + rt.radius + 0.45;
    if (Math.abs(px * uz - pz * ux) < clearance) {
      return new THREE.Vector3(clamp(cx - uz * side * (clearance + 0.5), rt.enc.minX + rt.fencePad, rt.enc.maxX - rt.fencePad), a.position.y, clamp(cz + ux * side * (clearance + 0.5), rt.enc.minZ + rt.fencePad, rt.enc.maxZ - rt.fencePad));
    }
  }
  for (const p of peers) {
    if (p === rt || !p.animal || p.state === 'flying') continue;
    const px = p.animal.position.x - a.position.x; const pz = p.animal.position.z - a.position.z;
    const proj = px * ux + pz * uz;
    if (proj > 0 && proj < 2.6 && Math.abs(px * uz - pz * ux) < rt.radius + p.radius + 0.6) {
      return new THREE.Vector3(clamp(a.position.x + ux * 1.4 - uz * side * 1.6, rt.enc.minX + rt.fencePad, rt.enc.maxX - rt.fencePad), a.position.y, clamp(a.position.z + uz * 1.4 + ux * side * 1.6, rt.enc.minZ + rt.fencePad, rt.enc.maxZ - rt.fencePad));
    }
  }
  return null;
}

export function resolveAnimalConstraints(rt: ZooAnimalRuntime, peers: readonly ZooAnimalRuntime[], snap: WorldSnapshot): boolean {
  const a = rt.animal;
  if (!a || rt.state === 'flying') return false;
  if (rt.bp.role === 'swimmer') {
    const x = clamp(a.position.x, ZOO_AQUARIUM_TANK.minX + 0.9, ZOO_AQUARIUM_TANK.maxX - 0.9);
    const z = clamp(a.position.z, ZOO_AQUARIUM_TANK.minZ + 0.9, ZOO_AQUARIUM_TANK.maxZ - 0.9);
    const y = clamp(a.position.y, 0.35, 0.9);
    const changed = Math.abs(x - a.position.x) > 0.001 || Math.abs(z - a.position.z) > 0.001 || Math.abs(y - a.position.y) > 0.001;
    a.position.set(x, y, z);
    return changed;
  }

  let x = a.position.x; let z = a.position.z;
  const r = rt.radius; const enc = rt.enc; const pad = rt.fencePad;
  const minZ = rt.bp.role === 'amphibian' ? ZOO_AQUARIUM_TANK.maxZ + 0.85 : enc.minZ + pad;

  for (let iter = 0; iter < 2; iter++) {
    for (const p of peers) {
      if (p === rt || !p.animal || p.state === 'flying') continue;
      const dx = x - p.animal.position.x; const dz = z - p.animal.position.z;
      const minD = r + p.radius + 0.25; const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq);
        const push = (minD - d) * 0.55;
        x += (d > 0.001 ? dx / d : Math.cos(rt.bp.seed)) * push;
        z += (d > 0.001 ? dz / d : Math.sin(rt.bp.seed)) * push;
      }
    }
    if (snap.mountKind === 'foot') {
      const dx = x - snap.x; const dz = z - snap.z; const minP = r + 0.58; const dSq = dx * dx + dz * dz;
      if (dSq < minP * minP) {
        const d = Math.sqrt(dSq);
        x = snap.x + (d > 0.001 ? dx / d : Math.cos(rt.bp.seed)) * minP;
        z = snap.z + (d > 0.001 ? dz / d : Math.sin(rt.bp.seed)) * minP;
      }
    }
    for (const sp of enc.solidSpots) {
      const dx = x - sp.x; const dz = z - sp.z; const minS = sp.r + r + 0.14; const dSq = dx * dx + dz * dz;
      if (dSq < minS * minS) { const d = Math.sqrt(dSq); x = sp.x + (d > 0.001 ? dx / d : 1) * minS; z = sp.z + (d > 0.001 ? dz / d : 0) * minS; }
    }
    for (const bx of enc.solidBoxes) {
      const cx = (bx.minX + bx.maxX) * 0.5; const cz = (bx.minZ + bx.maxZ) * 0.5;
      const hw = (bx.maxX - bx.minX) * 0.5 + r + 0.12; const hd = (bx.maxZ - bx.minZ) * 0.5 + r + 0.12;
      const dx = x - cx; const dz = z - cz;
      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        if (hw - Math.abs(dx) < hd - Math.abs(dz)) x = cx + Math.sign(dx || 1) * hw; else z = cz + Math.sign(dz || 1) * hd;
      }
    }
    x = clamp(x, enc.minX + pad, enc.maxX - pad);
    z = clamp(z, minZ, enc.maxZ - pad);
  }
  const changed = Math.abs(x - a.position.x) > 0.001 || Math.abs(z - a.position.z) > 0.001;
  a.position.x = x;
  a.position.z = z;
  return changed;
}