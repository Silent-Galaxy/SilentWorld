import type { CarPresetId } from '../../entities/vehicle/VehicleTypes.ts';

export interface VehicleSpawnDef {
  readonly id: string;
  readonly presetId: CarPresetId;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export const INITIAL_VEHICLES: readonly VehicleSpawnDef[] = [];

export const INITIAL_HELI_SPAWN = {
  id: 'heli_homa',
  x: 185,
  y: 4.12,
  z: -185,
  yaw: -0.45
} as const;

export interface HorseSpawnDef {
  readonly id: string;
  readonly nameFa: string;
  readonly nameEn: string;
  readonly variant: string;
  readonly seed: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

export const INITIAL_HORSES: readonly HorseSpawnDef[] = [
  { id: 'horse_kurd', nameFa: 'اسب کرد اصیل (سمند)', nameEn: 'Kurdish Stallion', variant: 'darkbay', seed: 7, x: 17.5, y: 0.08, z: 13.8, yaw: -2.4 },
  { id: 'horse_stable', nameFa: 'اسب اصطبل (کهربا)', nameEn: 'Ranch Bay Horse', variant: 'bay', seed: 101, x: 59.6, y: 0.08, z: 20.6, yaw: -1.6 },
  { id: 'horse_palomino', nameFa: 'اسب طلایی (زرین)', nameEn: 'Golden Palomino', variant: 'palomino', seed: 301, x: 68.5, y: 0.0, z: 17.5, yaw: 0.4 },
  { id: 'horse_grey', nameFa: 'اسب نقره‌ای (سحاب)', nameEn: 'Silver Grey Mare', variant: 'grey', seed: 307, x: 59.8, y: 0.0, z: 25.65, yaw: -1.55 },
  { id: 'horse_black', nameFa: 'اسب مشکی (شب‌رنگ)', nameEn: 'Midnight Black', variant: 'black', seed: 317, x: 74.5, y: 0.0, z: 22.0, yaw: 2.3 }
];

export const INITIAL_HORSE_SPAWN = INITIAL_HORSES[0];