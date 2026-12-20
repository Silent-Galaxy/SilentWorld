import { readStorageJson, writeStorageJson } from '../../core/StorageHelper.ts';
import type { CarPresetId } from '../entities/vehicle/VehicleTypes.ts';
import { sampleWorldGroundHeight } from './data/MilitaryBaseLayout.ts';

export type SpawnableAnimalKind =
  | 'dog'
  | 'cat'
  | 'goat'
  | 'sheep'
  | 'rabbit'
  | 'deer'
  | 'boar'
  | 'wolf'
  | 'fox'
  | 'lion'
  | 'bear'
  | 'eagle'
  | 'crow'
  | 'frog'
  | 'chicken';

export interface SavedVehicleSpawn {
  readonly id: string;
  readonly presetId: CarPresetId;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export interface SavedAnimalSpawn {
  readonly id: string;
  readonly kind: SpawnableAnimalKind;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export interface SavedHorseSpawn {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export interface CustomSpawnsData {
  vehicles: SavedVehicleSpawn[];
  animals: SavedAnimalSpawn[];
  horse: SavedHorseSpawn | null;
}

export interface SpawnableAnimalOption {
  readonly kind: SpawnableAnimalKind | 'horse';
  readonly nameFa: string;
  readonly nameEn: string;
  readonly accent: string;
}

export const SPAWNABLE_ANIMALS: readonly SpawnableAnimalOption[] = [
  { kind: 'horse', nameFa: 'اسب سواری (احضار)', nameEn: 'Rideable Horse', accent: '#92400e' },
  { kind: 'dog', nameFa: 'سگ ژرمن', nameEn: 'Shepherd Dog', accent: '#b45309' },
  { kind: 'cat', nameFa: 'گربه', nameEn: 'Cat', accent: '#f59e0b' },
  { kind: 'wolf', nameFa: 'گرگ خاکستری', nameEn: 'Grey Wolf', accent: '#64748b' },
  { kind: 'lion', nameFa: 'شیر', nameEn: 'Lion', accent: '#d97706' },
  { kind: 'bear', nameFa: 'خرس', nameEn: 'Bear', accent: '#78350f' },
  { kind: 'deer', nameFa: 'گوزن', nameEn: 'Deer', accent: '#a16207' },
  { kind: 'fox', nameFa: 'روباه', nameEn: 'Red Fox', accent: '#ea580c' },
  { kind: 'boar', nameFa: 'گراز', nameEn: 'Wild Boar', accent: '#57534e' },
  { kind: 'goat', nameFa: 'بز کوهی', nameEn: 'Alpine Goat', accent: '#737373' },
  { kind: 'sheep', nameFa: 'گوسفند', nameEn: 'Sheep', accent: '#cbd5e1' },
  { kind: 'rabbit', nameFa: 'خرگوش', nameEn: 'Rabbit', accent: '#a8a29e' },
  { kind: 'eagle', nameFa: 'عقاب طلایی', nameEn: 'Golden Eagle', accent: '#854d0e' },
  { kind: 'crow', nameFa: 'کلاغ', nameEn: 'Crow', accent: '#334155' },
  { kind: 'frog', nameFa: 'قورباغه', nameEn: 'Frog', accent: '#4d7c0f' },
  { kind: 'chicken', nameFa: 'مرغ', nameEn: 'Chicken', accent: '#dc2626' }
];

const STORAGE_KEY = 'silentworld_custom_spawns_v1';

export function loadCustomSpawns(): CustomSpawnsData {
  const raw = readStorageJson<Partial<CustomSpawnsData> | null>(STORAGE_KEY, null);
  if (!raw || typeof raw !== 'object') return { vehicles: [], animals: [], horse: null };
  return {
    vehicles: Array.isArray(raw.vehicles) ? raw.vehicles : [],
    animals: Array.isArray(raw.animals) ? raw.animals : [],
    horse: raw.horse && typeof raw.horse.x === 'number' ? raw.horse : null
  };
}

export function saveCustomSpawns(data: CustomSpawnsData): void {
  writeStorageJson(STORAGE_KEY, data);
}

export function computeSpawnInFront(
  px: number,
  py: number,
  pz: number,
  camYaw: number,
  dist: number,
  yawOffset = 0
): { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number } {
  const fx = -Math.sin(camYaw);
  const fz = -Math.cos(camYaw);
  const x = Math.round((px + fx * dist) * 100) / 100;
  const z = Math.round((pz + fz * dist) * 100) / 100;
  const y = sampleWorldGroundHeight(x, z, py + 0.5);
  return { x, y, z, yaw: camYaw + yawOffset };
}