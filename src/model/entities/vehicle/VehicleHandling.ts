import type { CarSpec } from './VehicleTypes.ts';

export type HandlingProfileId = 'standard' | 'sport' | 'drift' | 'offroad';

export interface VehicleHandlingConfig {
  maxSpeedKmh: number;
  enginePower: number;
  brakePower: number;
  minSteerDeg: number;
  maxSteerDeg: number;
  steerSpeed: number;
  awdBias: number;
  lateralGrip: number;
  suspensionStiffness: number;
}

export interface BuiltInProfileMeta {
  readonly id: HandlingProfileId;
  readonly labelFa: string;
  readonly labelEn: string;
}

export const BUILT_IN_PROFILES: readonly BuiltInProfileMeta[] = [
  { id: 'standard', labelFa: 'استاندارد', labelEn: 'Standard' },
  { id: 'sport', labelFa: 'اسپرت', labelEn: 'Sport' },
  { id: 'drift', labelFa: 'دریفت', labelEn: 'Drift' },
  { id: 'offroad', labelFa: 'آفرود', labelEn: 'Offroad' }
];

export function createDefaultHandling(spec: CarSpec): VehicleHandlingConfig {
  return {
    maxSpeedKmh: Math.round(spec.maxSpeedMs * 3.6),
    enginePower: 1.35,
    brakePower: 1.0,
    minSteerDeg: 10,
    maxSteerDeg: 38,
    steerSpeed: 6.2,
    awdBias: 0.45,
    lateralGrip: 2.6,
    suspensionStiffness: 38
  };
}

export function createHandlingForProfile(
  spec: CarSpec,
  profileId: HandlingProfileId
): VehicleHandlingConfig {
  const base = createDefaultHandling(spec);
  if (profileId === 'sport') {
    return {
      ...base,
      maxSpeedKmh: base.maxSpeedKmh + 40,
      enginePower: 1.8,
      brakePower: 1.35,
      minSteerDeg: 10,
      maxSteerDeg: 38,
      steerSpeed: 7.0,
      awdBias: 0.55,
      lateralGrip: 3.3,
      suspensionStiffness: 50
    };
  }
  if (profileId === 'drift') {
    return {
      ...base,
      maxSpeedKmh: base.maxSpeedKmh + 15,
      enginePower: 1.7,
      brakePower: 0.95,
      minSteerDeg: 14,
      maxSteerDeg: 46,
      steerSpeed: 7.8,
      awdBias: 0.0,
      lateralGrip: 1.55,
      suspensionStiffness: 42
    };
  }
  if (profileId === 'offroad') {
    return {
      ...base,
      maxSpeedKmh: Math.max(95, base.maxSpeedKmh - 10),
      enginePower: 1.6,
      brakePower: 1.1,
      minSteerDeg: 12,
      maxSteerDeg: 40,
      steerSpeed: 5.0,
      awdBias: 0.85,
      lateralGrip: 2.7,
      suspensionStiffness: 28
    };
  }
  return base;
}