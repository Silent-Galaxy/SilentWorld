import type { HorseModel } from '../entities/horse/HorseModel.ts';
import { VehicleModel } from '../entities/vehicle/VehicleModel.ts';
import type { CarPresetId } from '../entities/vehicle/VehicleTypes.ts';
import type { PhysicsWorld } from '../physics/PhysicsWorld.ts';
import {
  computeSpawnInFront,
  saveCustomSpawns,
  type CustomSpawnsData,
  type SpawnableAnimalKind
} from './CustomSpawnStore.ts';

export function spawnVehicleOp(
  physics: PhysicsWorld, vehicles: VehicleModel[], custom: CustomSpawnsData,
  presetId: CarPresetId, px: number, py: number, pz: number, camYaw: number, idSeq: number
): void {
  const p = computeSpawnInFront(px, py, pz, camYaw, 5.2, Math.PI * 0.5);
  const id = `custom_car_${Date.now()}_${idSeq}`;
  vehicles.push(new VehicleModel(physics, id, presetId, p.x, p.z, p.yaw));
  custom.vehicles.push({ id, presetId, x: p.x, z: p.z, yaw: p.yaw });
  saveCustomSpawns(custom);
}

export function removeVehicleOp(vehicles: VehicleModel[], custom: CustomSpawnsData, id: string): void {
  const idx = vehicles.findIndex((v) => v.id === id);
  if (idx >= 0) {
    vehicles[idx].dispose();
    vehicles.splice(idx, 1);
  }
  custom.vehicles = custom.vehicles.filter((v) => v.id !== id);
  saveCustomSpawns(custom);
}

export function summonHorseOp(
  horses: readonly HorseModel[], custom: CustomSpawnsData,
  px: number, py: number, pz: number, camYaw: number
): void {
  const p = computeSpawnInFront(px, py, pz, camYaw, 4.6, Math.PI * 0.5);
  const target = horses.find((h) => !h.occupied && !h.sheltered) ?? horses.find((h) => !h.occupied) ?? horses[0];
  target.placeAt(p.x, p.z, p.yaw);
  if (target === horses[0]) {
    custom.horse = { x: p.x, z: p.z, yaw: p.yaw };
    saveCustomSpawns(custom);
  }
}

export function spawnAnimalOp(
  custom: CustomSpawnsData, kind: SpawnableAnimalKind,
  px: number, py: number, pz: number, camYaw: number, idSeq: number
): void {
  const p = computeSpawnInFront(px, py, pz, camYaw, 4.2, Math.PI);
  custom.animals.push({ id: `custom_ani_${Date.now()}_${idSeq}`, kind, x: p.x, z: p.z, yaw: p.yaw });
  saveCustomSpawns(custom);
}

export function clearCustomSpawnsOp(vehicles: VehicleModel[], custom: CustomSpawnsData): void {
  for (const v of vehicles) v.dispose();
  vehicles.length = 0;
  custom.vehicles = [];
  custom.animals = [];
  saveCustomSpawns(custom);
}