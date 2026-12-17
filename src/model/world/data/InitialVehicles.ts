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

export const INITIAL_HORSE_SPAWN = {
  id: 'horse_kurd',
  nameFa: 'اسب کرد اصیل (سمند)',
  nameEn: 'Kurdish Stallion',
  x: 17.5,
  y: 0.08,
  z: 13.8,
  yaw: -2.4
} as const;