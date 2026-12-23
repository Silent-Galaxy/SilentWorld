import { clamp } from '../../core/MathUtils.ts';
import { HorseModel } from '../entities/horse/HorseModel.ts';
import { IRANIAN_CAR_PRESETS } from '../entities/vehicle/IranianCarPresets.ts';
import { VehicleModel } from '../entities/vehicle/VehicleModel.ts';
import type { CarPresetId } from '../entities/vehicle/VehicleTypes.ts';
import type { PhysicsWorld } from '../physics/PhysicsWorld.ts';
import { SPAWNABLE_ANIMALS, saveCustomSpawns, type CustomSpawnsData, type SpawnableAnimalKind } from '../world/CustomSpawnStore.ts';
import type { NpcActivity } from '../world/npc/NpcWalkerRoster.ts';
import { sampleTerrainHeight } from '../world/TerrainSampler.ts';
import { sampleWaterAt } from '../world/WaterZones.ts';
import {
  addBlankAnimalSpawn, addBlankHorseSpawn, addBlankNpcDef, addBlankVehicleSpawn,
  resolveAnchor, upsertTag
} from './CreatorTagsAndSpawns.ts';
import type { AiSpawnOp } from './WorldOverrideOps.ts';

export interface AiSpawnWorldContext {
  readonly isBlank: boolean;
  readonly playerX: number;
  readonly playerZ: number;
  readonly physics: PhysicsWorld;
  readonly vehicles: VehicleModel[];
  readonly horses: HorseModel[];
  readonly customSpawns: CustomSpawnsData;
  readonly blankVisibleHorses: Set<string>;
  readonly blankVisibleVehicles: Set<string>;
  readonly nextSeq: () => number;
}

const VALID_ANIMALS = new Set<string>(SPAWNABLE_ANIMALS.map((a) => a.kind).filter((k) => k !== 'horse'));
const VALID_NPCS = new Set<string>(['idle', 'walk', 'jog', 'chat', 'wave', 'watch', 'tend']);

export function applyAiSpawnToWorld(op: AiSpawnOp, ctx: AiSpawnWorldContext): number {
function snapToWalkableSpot(x: number, z: number): { x: number; z: number } {
  const okAt = (px: number, pz: number): boolean => {
    const gy = sampleTerrainHeight(px, pz);
    if (sampleWaterAt(px, pz, gy).depth > 0.12) return false;
    const sx = Math.abs(sampleTerrainHeight(px + 2, pz) - sampleTerrainHeight(px - 2, pz)) * 0.25;
    const sz = Math.abs(sampleTerrainHeight(px, pz + 2) - sampleTerrainHeight(px, pz - 2)) * 0.25;
    return Math.max(sx, sz) <= 0.55;
  };
  if (okAt(x, z)) return { x, z };
  for (let r = 4; r <= 28; r += 4) {
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const cx = x + Math.cos(ang) * r, cz = z + Math.sin(ang) * r;
      if (okAt(cx, cz)) return { x: Math.round(cx * 100) / 100, z: Math.round(cz * 100) / 100 };
    }
  }
  return { x, z };
}
  const anchor = resolveAnchor(op.x, op.z, op.at, op.dx, op.dz, ctx.playerX, ctx.playerZ);
  const count = clamp(Math.round(op.n ?? 1), 1, 18);
  const scatterR = clamp(op.r ?? (count > 1 ? 14 : 0), 0, 120);
  const baseYaw = op.yaw ?? 0;
  let placed = 0;

  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0 : Math.sqrt((i + 0.5) / count);
    const ang = i * 2.399963 + baseYaw;
    const rawX = Math.round((anchor.x + Math.cos(ang) * scatterR * frac) * 100) / 100;
    const rawZ = Math.round((anchor.z + Math.sin(ang) * scatterR * frac) * 100) / 100;
    const needsDry = !(op.kind === 'animal' && (op.type === 'eagle' || op.type === 'crow' || op.type === 'frog'));
    const snapped = needsDry ? snapToWalkableSpot(rawX, rawZ) : { x: rawX, z: rawZ };
    const sx = snapped.x, sz = snapped.z;
    const syaw = count > 1 ? (ang + Math.PI * 0.5) : baseYaw;
    const seq = ctx.nextSeq();

    if (op.kind === 'animal') {
      const kind = (op.type && VALID_ANIMALS.has(op.type) ? op.type : 'deer') as SpawnableAnimalKind;
      const id = `ai_ani_${Date.now().toString(36)}_${seq}`;
      if (ctx.isBlank) addBlankAnimalSpawn(id, kind, sx, sz, syaw);
      else ctx.customSpawns.animals.push({ id, kind, x: sx, z: sz, yaw: syaw });
      placed++;
    } else if (op.kind === 'horse') {
      const horse = ctx.horses.find((h) => ctx.isBlank ? !ctx.blankVisibleHorses.has(h.id) : !h.occupied) ?? ctx.horses[i % ctx.horses.length];
      if (horse) {
        horse.placeAt(sx, sz, syaw);
        if (ctx.isBlank) {
          ctx.blankVisibleHorses.add(horse.id);
          addBlankHorseSpawn(horse.id, sx, sz, syaw);
        }
        placed++;
      }
    } else if (op.kind === 'vehicle') {
      const presetId = (op.type && op.type in IRANIAN_CAR_PRESETS ? op.type : 'peugeot405') as CarPresetId;
      const id = `ai_car_${Date.now().toString(36)}_${seq}`;
      ctx.vehicles.push(new VehicleModel(ctx.physics, id, presetId, sx, sz, syaw));
      if (ctx.isBlank) {
        ctx.blankVisibleVehicles.add(id);
        addBlankVehicleSpawn(id, presetId, sx, sz, syaw);
      } else {
        ctx.customSpawns.vehicles.push({ id, presetId, x: sx, z: sz, yaw: syaw });
      }
      placed++;
    } else if (op.kind === 'npc') {
      const id = `ai_npc_${Date.now().toString(36)}_${seq}`;
      const act = (op.act && VALID_NPCS.has(op.act) ? op.act : 'idle') as NpcActivity;
      addBlankNpcDef({
        id, x: sx, z: sz, yaw: syaw, skin: op.skin ?? op.type,
        activity: act, speed: op.speed, patrol: op.patrol, tag: op.tag
      });
      placed++;
    }
  }

  if (!ctx.isBlank && placed > 0) saveCustomSpawns(ctx.customSpawns);
  if (op.tag && placed > 0) {
    upsertTag({
      name: op.tag, kind: op.kind, x: Math.round(anchor.x), z: Math.round(anchor.z),
      r: Math.max(6, Math.round(scatterR)), yaw: baseYaw, note: op.note ?? `${count}x ${op.type ?? op.kind}`
    });
  }
  return placed;
}