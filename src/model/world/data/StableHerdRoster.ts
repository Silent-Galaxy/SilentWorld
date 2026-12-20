import type { RanchAnimalSnapshot } from '../WorldTypes.ts';

export type RanchAnimalKind = RanchAnimalSnapshot['kind'];

export interface RanchAnimalAgent {
  readonly id: string;
  readonly kind: RanchAnimalKind;
  readonly variant: string;
  readonly sex: 'male' | 'female';
  readonly age: 'adult' | 'juvenile';
  readonly seed: number;
  readonly radius: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  action: string;
  targetAction: string;
  actionTimer: number;
  moveTimer: number;
  lookX: number | null;
  lookZ: number | null;
  stuckTimer: number;
  prevX: number;
  prevZ: number;
  lastYCheckX: number;
  lastYCheckZ: number;
  targetX: number;
  targetZ: number;
  rng: number;
  recent: string[];
  shelterState: 'out' | 'emerging' | 'retreating' | 'sheltered';
  emergeStage: number;
  shiftTimer: number;
  stallIdx: number;
}

export interface RanchDef {
  readonly id: string;
  readonly kind: RanchAnimalKind;
  readonly variant: string;
  readonly sex: 'male' | 'female';
  readonly age: 'adult' | 'juvenile';
  readonly seed: number;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly initAction: string;
}

export const RANCH_ROSTER: readonly RanchDef[] = [
  { id: 'ranch_goat', kind: 'goat', variant: 'alpine', sex: 'male', age: 'adult', seed: 107, x: 47.2, z: 16.5, yaw: 0.5, initAction: 'eat' },
  { id: 'ranch_sheep', kind: 'sheep', variant: 'merino', sex: 'female', age: 'adult', seed: 109, x: 50.5, z: 34.5, yaw: 1.2, initAction: 'walk' },
  { id: 'ranch_dog', kind: 'dog', variant: 'shepherd', sex: 'male', age: 'adult', seed: 113, x: 44.6, z: 25.6, yaw: -1.57, initAction: 'sit' },
  { id: 'ranch_cat', kind: 'cat', variant: 'calico', sex: 'female', age: 'adult', seed: 117, x: 56.2, z: 27.6, yaw: -1.9, initAction: 'loaf' },
  { id: 'ranch_chick', kind: 'chicken', variant: 'red', sex: 'female', age: 'adult', seed: 121, x: 54.4, z: 31.4, yaw: 0.8, initAction: 'eat' }
];