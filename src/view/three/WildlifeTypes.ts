import * as THREE from 'three';
export { clamp } from '../../core/MathUtils.ts';
import type { createAnimal } from 'procedural-animals';
import type { PerchNode } from './WildlifePerches.ts';
import { sampleWaterAt } from '../../model/world/WaterZones.ts';
import { pushExternalWaterSplash } from './WaterRippleSimulator.ts';
import { computeWaterEscapeTarget } from './WildlifePerches.ts';

export type AnimalKind = Parameters<typeof createAnimal>[0];
export type ProceduralAnimal = Awaited<ReturnType<typeof createAnimal>>;

export type AnimalZone = 'plaza' | 'stable' | 'wild' | 'sky';
export type AnimalRole = 'bird' | 'domestic' | 'prey' | 'predator' | 'swimmer' | 'amphibian' | 'reptile';

export type BehaviorState =
  | 'idle'
  | 'forage'
  | 'seek_water'
  | 'drinking'
  | 'flee'
  | 'stalk'
  | 'chase'
  | 'attack'
  | 'feed_carcass'
  | 'rest'
  | 'sleep'
  | 'dead'
  | 'bird_perched'
  | 'bird_taking_off'
  | 'bird_flying';

export interface SpawnBlueprint {
  readonly id: string;
  readonly zone: AnimalZone;
  readonly role: AnimalRole;
  readonly kind: AnimalKind;
  readonly variant: string;
  readonly age?: 'adult' | 'juvenile';
  readonly seed: number;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly sizeOverride?: number;
  readonly shapeOverride?: { readonly length?: number; readonly girth?: number; readonly head?: number; readonly tail?: number };
  readonly tallPerch?: boolean;
  readonly initHunger?: number;
  readonly initThirst?: number;
}

export interface ManagedAnimal {
  readonly id: string;
  readonly zone: AnimalZone;
  readonly role: AnimalRole;
  readonly kind: AnimalKind;
  readonly variant: string;
  age: 'adult' | 'juvenile';
  seed: number;
  generation: number;
  readonly homeX: number;
  readonly homeZ: number;
  readonly roamRadius: number;
  readonly sizeOverride?: number;
  readonly shapeOverride?: { readonly length?: number; readonly girth?: number; readonly head?: number; readonly tail?: number };
  readonly tallPerch: boolean;
  animal: ProceduralAnimal | null;
  hp: number;
  maxHp: number;
  hunger: number;
  thirst: number;
  energy: number;
  lifeState: 'alive' | 'dead';
  behaviorState: BehaviorState;
  phase: number;
  timer: number;
  actionLockTimer: number;
  huntCooldown: number;
  chaseTimer: number;
  deathTimer: number;
  carcassFood: number;
  attackDamagePending: boolean;
  arrived: boolean;
  landed: boolean;
  glidingPhase: boolean;
  flightTimer: number;
  groundForage: boolean;
  target: THREE.Vector3;
  targetEntity: ManagedAnimal | null;
  perchNode: PerchNode | null;
  pendingPerch: PerchNode | null;
  accumDt: number;
  shadowOn: boolean;
  coveringsOn: boolean;
  lod: 0 | 1 | 2;
  meshes: THREE.Mesh[];
}

export const STABLE_TROUGH_POS = new THREE.Vector3(47.86, 0.05, 21.05);
export const STABLE_HAY_POS = new THREE.Vector3(49.56, 0.05, 19.95);

export function tickCustomRoamAnimal(c: ManagedAnimal, dt: number, isBlank = false): void {
  const a = c.animal;
  if (!a) return;
  if (c.role !== 'bird' && c.role !== 'amphibian' && c.role !== 'swimmer') {
    const w = sampleWaterAt(a.position.x, a.position.z);
    if (w.kind !== 'none' && w.depth > 0.14) {
      c.actionLockTimer = 0;
      if (isBlank) c.target.set(c.homeX, c.target.y, c.homeZ);
      else computeWaterEscapeTarget(a.position.x, a.position.z, c.target);
      a.moveTo(c.target, { speed: (a.gears.walk ?? 1.8) * 1.25 });
      pushExternalWaterSplash(a.position.x, a.position.z, -0.2);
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
    if (Math.sin(c.phase * 1.7) > 0.45) {
      c.actionLockTimer = 3.2;
      a.stop();
      playSafe(a, c.role === 'bird' && c.kind !== 'chicken' ? 'perch' : c.role === 'amphibian' ? 'croak' : 'eat');
    } else {
      const rx = c.homeX + Math.cos(c.phase) * c.roamRadius;
      const rz = c.homeZ + Math.sin(c.phase * 1.3) * c.roamRadius;
      c.target.set(rx, c.target.y, rz);
      a.moveTo(c.target, { speed: a.gears.walk ?? 1.8 });
    }
    c.timer = 3.2 + (c.seed % 3);
  }
  a.update(dt);
}


export function playSafe(a: ProceduralAnimal, clip: string): void {
  void a.play(clip).catch(() => undefined);
}

export function createManagedEntry(bp: SpawnBlueprint): ManagedAnimal {
  const maxHp = bp.role === 'predator' ? 130 : bp.kind === 'deer' || bp.kind === 'boar' ? 100 : 60;
  return {
    id: bp.id, zone: bp.zone, role: bp.role, kind: bp.kind, variant: bp.variant,
    age: bp.age === 'juvenile' ? 'juvenile' : 'adult', seed: bp.seed, generation: 1,
    homeX: bp.x, homeZ: bp.z, roamRadius: bp.radius, sizeOverride: bp.sizeOverride, shapeOverride: bp.shapeOverride, tallPerch: Boolean(bp.tallPerch),
    animal: null, hp: maxHp, maxHp,
    hunger: bp.initHunger ?? (20 + (bp.seed % 25)),
    thirst: bp.initThirst ?? (18 + (bp.seed % 32)),
    energy: 82 + (bp.seed % 18),
    lifeState: 'alive',
    behaviorState: bp.role === 'bird' && bp.kind !== 'chicken' ? 'bird_perched' : 'idle',
    phase: bp.seed * 0.45, timer: 1.2 + (bp.seed % 4) * 1.1,
    actionLockTimer: 0, huntCooldown: 4 + (bp.seed % 5) * 4, chaseTimer: 0,
    deathTimer: 0, carcassFood: 0, attackDamagePending: false,
    arrived: false, landed: false, glidingPhase: false, flightTimer: 0, groundForage: false,
    accumDt: 0, shadowOn: false,
    coveringsOn: true, lod: 0, meshes: [],
  target: new THREE.Vector3(bp.x, 0, bp.z), targetEntity: null, perchNode: null, pendingPerch: null
  };
}