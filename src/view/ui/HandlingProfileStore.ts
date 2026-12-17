import {
  readStorageJson,
  removeStorageKey,
  writeStorageJson
} from '../../core/StorageHelper.ts';
import type { VehicleHandlingConfig } from '../../model/entities/vehicle/VehicleHandling.ts';
import type { CarPresetId } from '../../model/entities/vehicle/VehicleTypes.ts';

export interface SavedHandlingProfile {
  readonly id: string;
  readonly name: string;
  readonly config: VehicleHandlingConfig;
}

const ACTIVE_PREFIX = 'silentworld_handling_v1_';
const PROFILES_KEY = 'silentworld_handling_profiles_v1';

const NUMERIC_KEYS: readonly (keyof VehicleHandlingConfig)[] = [
  'maxSpeedKmh', 'enginePower', 'brakePower', 'minSteerDeg',
  'maxSteerDeg', 'steerSpeed', 'awdBias', 'lateralGrip', 'suspensionStiffness'
];

export function loadActiveHandling(presetId: CarPresetId): Partial<VehicleHandlingConfig> | null {
  return readStorageJson<Partial<VehicleHandlingConfig> | null>(ACTIVE_PREFIX + presetId, null);
}

export function saveActiveHandling(presetId: CarPresetId, cfg: VehicleHandlingConfig): void {
  writeStorageJson(ACTIVE_PREFIX + presetId, cfg);
}

export function clearActiveHandling(presetId: CarPresetId): void {
  removeStorageKey(ACTIVE_PREFIX + presetId);
}

export function listSavedProfiles(): SavedHandlingProfile[] {
  const parsed = readStorageJson<SavedHandlingProfile[]>(PROFILES_KEY, []);
  return Array.isArray(parsed) ? parsed : [];
}

export function saveCustomProfile(name: string, config: VehicleHandlingConfig): SavedHandlingProfile[] {
  const trimmed = name.trim().slice(0, 32) || 'Custom';
  const existing = listSavedProfiles();
  const matchIdx = existing.findIndex((p) => p.name === trimmed);
  const entry: SavedHandlingProfile = {
    id: matchIdx >= 0 ? existing[matchIdx].id : `p_${Date.now()}`,
    name: trimmed,
    config: { ...config }
  };
  const next = matchIdx >= 0
    ? existing.map((p, idx) => (idx === matchIdx ? entry : p))
    : [...existing, entry];
  writeStorageJson(PROFILES_KEY, next);
  return next;
}

export function deleteCustomProfile(id: string): SavedHandlingProfile[] {
  const next = listSavedProfiles().filter((p) => p.id !== id);
  writeStorageJson(PROFILES_KEY, next);
  return next;
}

export function parseHandlingJson(raw: string): Partial<VehicleHandlingConfig> | null {
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || typeof data !== 'object') return null;
    const out: Partial<VehicleHandlingConfig> = {};
    let found = 0;
    for (const k of NUMERIC_KEYS) {
      const val = data[k];
      if (typeof val === 'number' && Number.isFinite(val)) {
        out[k] = val;
        found++;
      }
    }
    return found > 0 ? out : null;
  } catch {
    return null;
  }
}