import type { CarPresetId } from '../entities/vehicle/VehicleTypes.ts';
import type { SavedAnimalSpawn, SavedHorseSpawn, SavedVehicleSpawn, SpawnableAnimalKind } from '../world/CustomSpawnStore.ts';
import type { NpcActivity, NpcPersonSnapshot } from '../world/npc/NpcWalkerRoster.ts';
import type { WorldTagEntry } from './WorldOverrideOps.ts';

export interface BlankNpcDef {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly skin?: string;
  readonly activity?: NpcActivity;
  readonly speed?: number;
  readonly patrol?: readonly [number, number][];
  readonly jacketHex?: number;
  readonly pantsHex?: number;
  readonly tag?: string;
}

export interface PlanetSpawnsData {
  animals: SavedAnimalSpawn[];
  npcs: BlankNpcDef[];
  vehicles?: SavedVehicleSpawn[];
  horses?: (SavedHorseSpawn & { readonly id?: string })[];
}

interface BlankNpcRuntime {
  readonly def: BlankNpcDef;
  readonly snap: {
    id: string; jacketHex: number; pantsHex: number; hairHex: number; skinHex: number;
    x: number; y: number; z: number; yaw: number; lookYaw: number;
    speed: number; stridePhase: number; activity: NpcActivity; phaseClock: number;
    sheltered: boolean; skinKey?: string;
  };
  wpIdx: number;
}

const activeTags = new Map<string, WorldTagEntry>();
let activeSpawns: PlanetSpawnsData = { animals: [], npcs: [], vehicles: [], horses: [] };
const npcRuntimes: BlankNpcRuntime[] = [];
const npcSnapsOut: NpcPersonSnapshot[] = [];

export function rebuildNpcRuntimes(): void {
  npcRuntimes.length = 0;
  npcSnapsOut.length = 0;
  for (let i = 0; i < activeSpawns.npcs.length; i++) {
    const d = activeSpawns.npcs[i];
    const snap: BlankNpcRuntime['snap'] = {
      id: d.id,
      jacketHex: d.jacketHex ?? 0x2563eb,
      pantsHex: d.pantsHex ?? 0x1e293b,
      hairHex: 0x241a14,
      skinHex: 0xd9a282,
      x: d.x,
      y: 0,
      z: d.z,
      yaw: d.yaw,
      lookYaw: d.yaw,
      speed: 0,
      stridePhase: 0,
      activity: d.activity ?? 'idle',
      phaseClock: i * 0.7,
      sheltered: false,
      skinKey: d.skin
    };
    npcRuntimes.push({ def: d, snap, wpIdx: d.patrol && d.patrol.length > 1 ? 1 : 0 });
    npcSnapsOut.push(snap);
  }
}

export function clearActiveTags(): void { activeTags.clear(); } export function deleteActiveTag(name: string): boolean { return activeTags.delete(name.trim().toLowerCase()); }

export function upsertTag(entry: WorldTagEntry): void {
  const name = entry.name.trim();
  if (!name) return;
  activeTags.set(name.toLowerCase(), { ...entry, name });
}

export function getActiveTagsList(): WorldTagEntry[] {
  return Array.from(activeTags.values());
}

export function serializeActiveTags(): WorldTagEntry[] | undefined {
  return activeTags.size > 0 ? Array.from(activeTags.values()) : undefined;
}

export function deserializeActiveTags(list?: readonly WorldTagEntry[]): void {
  activeTags.clear();
  if (!Array.isArray(list)) return;
  for (const t of list) if (t?.name) upsertTag(t);
}

export function findTagByName(name?: string): WorldTagEntry | undefined {
  if (!name) return undefined;
  return activeTags.get(name.trim().toLowerCase());
}

export function resolveAnchor(
  x: number | undefined, z: number | undefined, at: string | undefined,
  dx: number | undefined, dz: number | undefined, fallbackX: number, fallbackZ: number
): { x: number; z: number } {
  if (at) {
    if (at === 'player' || at === 'here') return { x: fallbackX + (dx ?? 0), z: fallbackZ + (dz ?? 0) };
    const tag = findTagByName(at);
    if (tag) return { x: tag.x + (dx ?? 0), z: tag.z + (dz ?? 0) };
  }
  return { x: (x ?? fallbackX) + (dx ?? 0), z: (z ?? fallbackZ) + (dz ?? 0) };
}

export function getBlankAnimalSpawns(): readonly SavedAnimalSpawn[] { return activeSpawns.animals; }
export function getBlankVehicleSpawns(): readonly SavedVehicleSpawn[] { return activeSpawns.vehicles ?? []; }
export function getBlankHorseSpawns(): readonly (SavedHorseSpawn & { readonly id?: string })[] { return activeSpawns.horses ?? []; }
export function hasBlankNpcs(): boolean { return npcRuntimes.length > 0; }
export function getBlankNpcSnapshots(): readonly NpcPersonSnapshot[] { return npcSnapsOut; }
export function getActiveSpawnsSnapshot(): PlanetSpawnsData { return activeSpawns; }

export function clearActiveSpawns(): void {
  activeSpawns = { animals: [], npcs: [], vehicles: [], horses: [] };
  rebuildNpcRuntimes();
}

export function serializeActiveSpawns(): PlanetSpawnsData | undefined {
  const hasAny = activeSpawns.animals.length > 0 || activeSpawns.npcs.length > 0
    || (activeSpawns.vehicles?.length ?? 0) > 0 || (activeSpawns.horses?.length ?? 0) > 0;
  if (!hasAny) return undefined;
  return {
    animals: [...activeSpawns.animals],
    npcs: [...activeSpawns.npcs],
    vehicles: activeSpawns.vehicles?.length ? [...activeSpawns.vehicles] : undefined,
    horses: activeSpawns.horses?.length ? [...activeSpawns.horses] : undefined
  };
}

export function deserializeActiveSpawns(data?: PlanetSpawnsData): void {
  activeSpawns = {
    animals: Array.isArray(data?.animals) ? [...data.animals] : [],
    npcs: Array.isArray(data?.npcs) ? [...data.npcs] : [],
    vehicles: Array.isArray(data?.vehicles) ? [...data.vehicles] : [],
    horses: Array.isArray(data?.horses) ? [...data.horses] : []
  };
  rebuildNpcRuntimes();
}

export function addBlankAnimalSpawn(id: string, kind: SpawnableAnimalKind, x: number, z: number, yaw: number): void {
  activeSpawns.animals.push({ id, kind, x, z, yaw });
}

export function removeBlankAnimalSpawn(id: string): void {
  activeSpawns.animals = activeSpawns.animals.filter((a) => a.id !== id);
}

export function addBlankVehicleSpawn(id: string, presetId: CarPresetId, x: number, z: number, yaw: number): void {
  if (!activeSpawns.vehicles) activeSpawns.vehicles = [];
  activeSpawns.vehicles.push({ id, presetId, x, z, yaw });
}

export function addBlankHorseSpawn(id: string, x: number, z: number, yaw: number): void {
  if (!activeSpawns.horses) activeSpawns.horses = [];
  const prev = activeSpawns.horses.findIndex((h) => h.id === id);
  if (prev >= 0) activeSpawns.horses[prev] = { id, x, z, yaw };
  else activeSpawns.horses.push({ id, x, z, yaw });
}

export function addBlankNpcDef(def: BlankNpcDef): void {
  activeSpawns.npcs.push(def);
  rebuildNpcRuntimes();
}

export function tickBlankNpcs(dt: number, groundFn: (x: number, z: number) => number): void {
  for (let i = 0; i < npcRuntimes.length; i++) {
    const r = npcRuntimes[i];
    const s = r.snap;
    const pts = r.def.patrol;
    s.phaseClock += dt;
    if (pts && pts.length >= 2) {
      const target = pts[r.wpIdx];
      const dx = target[0] - s.x;
      const dz = target[1] - s.z;
      const dist = Math.hypot(dx, dz);
      const spd = r.def.speed ?? (r.def.activity === 'jog' ? 3.1 : 1.5);
      if (dist <= 0.65) {
        r.wpIdx = (r.wpIdx + 1) % pts.length;
        s.speed = 0;
      } else {
        const step = Math.min(dist, spd * dt);
        s.x += (dx / dist) * step;
        s.z += (dz / dist) * step;
        s.yaw = Math.atan2(-(dx / dist), -(dz / dist));
        s.lookYaw = s.yaw;
        s.speed = spd;
        s.stridePhase += dt * spd * 2.3;
        s.activity = spd > 2.4 ? 'jog' : 'walk';
      }
    } else {
      s.speed = 0;
      s.activity = r.def.activity ?? 'idle';
    }
    s.y = groundFn(s.x, s.z);
  }
}