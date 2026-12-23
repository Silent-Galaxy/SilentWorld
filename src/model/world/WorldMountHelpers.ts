import { normAngle } from '../../core/MathUtils.ts';
import type { ExplorerModel } from '../entities/ExplorerModel.ts';
import { resolveExplorerObstacles, type ExplorerObstacleEnv } from '../entities/ExplorerObstacles.ts';
import type { HelicopterModel } from '../entities/helicopter/HelicopterModel.ts';
import type { HorseModel } from '../entities/horse/HorseModel.ts';
import type { VehicleModel } from '../entities/vehicle/VehicleModel.ts';
import type { MountLabel } from './WorldTypes.ts';
import { sampleWorldGroundHeight } from './data/MilitaryBaseLayout.ts';
import type { WorldCameraRig } from './WorldCameraRig.ts';
import { clamp } from '../../core/MathUtils.ts';
import { sampleWaterAt } from './WaterZones.ts';
import { WORLD_CONFIG } from './WorldConfig.ts';

export type NearbyMountResult =
  | { readonly kind: 'heli'; readonly label: MountLabel }
  | { readonly kind: 'horse'; readonly horse: HorseModel; readonly label: MountLabel }
  | { readonly kind: 'car'; readonly car: VehicleModel; readonly label: MountLabel };

export function findNearestMount(
  vehicles: readonly VehicleModel[],
  heli: HelicopterModel,
  horses: readonly HorseModel[],
  px: number,
  pz: number
): NearbyMountResult | null {
  if (Math.hypot(heli.x - px, heli.z - pz) < 6.5) {
    return {
      kind: 'heli',
      label: { fa: 'هلیکوپتر ارتش (هما ۲۱۴)', en: 'Army Homa-214 Chopper' }
    };
  }
  let bestHorse: HorseModel | null = null;
  let bestHorseDist = 4.5;
  for (const h of horses) {
    if (h.sheltered) continue;
    const d = Math.hypot(h.x - px, h.z - pz);
    if (d < bestHorseDist) {
      bestHorseDist = d;
      bestHorse = h;
    }
  }
  if (bestHorse) {
    return {
      kind: 'horse',
      horse: bestHorse,
      label: { fa: bestHorse.nameFa, en: bestHorse.nameEn }
    };
  }
  for (const v of vehicles) {
    if (Math.hypot(v.x - px, v.z - pz) < 5.5) {
      const snap = v.getSnapshot();
      return {
        kind: 'car',
        car: v,
        label: { fa: snap.nameFa, en: snap.nameEn }
      };
    }
  }
  return null;
}

export interface MountStateRefs {
  activeCarId: string | null;
  inHeli: boolean;
  activeHorseId: string | null;
}

function findSafeExitSpot(
  candidates: readonly (readonly [number, number, number])[],
  env?: ExplorerObstacleEnv
): { x: number; y: number; z: number; yaw: number } {
  for (const [cx, cz, yaw] of candidates) {
    const cy = sampleWorldGroundHeight(cx, cz);
    const trial = { x: cx, y: cy, z: cz, vx: 0, vz: 0 };
    resolveExplorerObstacles(trial, 0.45, env);
    if (Math.hypot(trial.x - cx, trial.z - cz) < 0.12) {
      return { x: cx, y: cy, z: cz, yaw };
    }
  }
  const [fx, fz, fyaw] = candidates[0];
  const fy = sampleWorldGroundHeight(fx, fz);
  const resolved = { x: fx, y: fy, z: fz, vx: 0, vz: 0 };
  resolveExplorerObstacles(resolved, 0.45, env);
  return { x: resolved.x, y: sampleWorldGroundHeight(resolved.x, resolved.z), z: resolved.z, yaw: fyaw };
}

export function togglePlayerMount(
  state: MountStateRefs,
  vehicles: readonly VehicleModel[],
  heli: HelicopterModel,
  horses: readonly HorseModel[],
  explorer: ExplorerModel,
  cameraRig: WorldCameraRig,
  env?: ExplorerObstacleEnv
): void {
  if (state.activeCarId) {
    const car = vehicles.find((v) => v.id === state.activeCarId);
    if (car) {
      const cos = Math.cos(car.yaw);
      const sin = Math.sin(car.yaw);
      const exitCandidates: readonly (readonly [number, number, number])[] = [
        [car.x + cos * 1.78 + sin * 0.12, car.z - sin * 1.78 + cos * 0.12, normAngle(-car.yaw - Math.PI * 0.5)],
        [car.x - cos * 1.78 + sin * 0.12, car.z + sin * 1.78 + cos * 0.12, normAngle(-car.yaw + Math.PI * 0.5)],
        [car.x - sin * 3.05, car.z - cos * 3.05, normAngle(-car.yaw)]
      ];
      const spot = findSafeExitSpot(exitCandidates, env);
      const vel = car.getLinearVelocity();
      const speed = Math.hypot(vel.x, vel.z);
      const carry = speed > 2.5 ? 0.52 : 0;
      explorer.setPosition(spot.x, spot.y, spot.z, vel.x * carry, vel.z * carry, spot.yaw);
    }
    state.activeCarId = null;
    cameraRig.onExitMount();
    return;
  }
  if (state.inHeli) {
    heli.occupied = false;
    state.inHeli = false;
    const cos = Math.cos(heli.yaw);
    const sin = Math.sin(heli.yaw);
    const hx = heli.x + cos * 2.55 - sin * 0.55;
    const hz = heli.z - sin * 2.55 - cos * 0.55;
    const groundY = sampleWorldGroundHeight(hx, hz, heli.y);
    const agl = heli.y - groundY;
    const outYaw = normAngle(-heli.yaw - Math.PI * 0.5);
    explorer.state.flying = false;
    if (agl > 2.2) {
      const hVel = heli.getLinearVelocity();
      explorer.setPosition(hx, Math.max(groundY + 0.3, heli.y + 0.1), hz, hVel.x * 0.55, hVel.z * 0.55, outYaw, -1.2);
    } else {
      const spot = findSafeExitSpot([
        [hx, hz, outYaw],
        [heli.x - cos * 2.55 - sin * 0.55, heli.z + sin * 2.55 - cos * 0.55, normAngle(-heli.yaw + Math.PI * 0.5)]
      ], env);
      explorer.setPosition(spot.x, spot.y, spot.z, 0, 0, spot.yaw);
    }
    cameraRig.onExitMount();
    return;
  }
  if (state.activeHorseId) {
    const horse = horses.find((h) => h.id === state.activeHorseId);
    state.activeHorseId = null;
    if (horse) {
      horse.occupied = false;
      const cos = Math.cos(horse.yaw);
      const sin = Math.sin(horse.yaw);
      const spot = findSafeExitSpot([
        [horse.x + cos * 1.35, horse.z - sin * 1.35, normAngle(-horse.yaw - Math.PI * 0.5)],
        [horse.x - cos * 1.35, horse.z + sin * 1.35, normAngle(-horse.yaw + Math.PI * 0.5)]
      ], env);
      explorer.setPosition(spot.x, spot.y, spot.z, 0, 0, spot.yaw);
    }
    cameraRig.onExitMount();
    return;
  }

  const hit = findNearestMount(vehicles, heli, horses, explorer.state.x, explorer.state.z);
  if (!hit) return;
  if (hit.kind === 'heli') {
    state.inHeli = true;
    heli.occupied = true;
    cameraRig.onEnterMount(-0.22);
  } else if (hit.kind === 'horse') {
    state.activeHorseId = hit.horse.id;
    hit.horse.occupied = true;
    cameraRig.onEnterMount(-0.18);
  } else {
    state.activeCarId = hit.car.id;
    cameraRig.onEnterMount(-0.2);
  }
}

export function teleportExplorerOp(
  state: MountStateRefs,
  heli: HelicopterModel,
  horses: readonly HorseModel[],
  explorer: ExplorerModel,
  cameraRig: WorldCameraRig,
  x: number,
  z: number
): { readonly x: number; readonly z: number } {
  if (state.activeCarId || state.inHeli || state.activeHorseId) {
    state.activeCarId = null;
    if (state.inHeli) { state.inHeli = false; heli.occupied = false; }
    if (state.activeHorseId) {
      const h = horses.find((item) => item.id === state.activeHorseId);
      if (h) h.occupied = false;
      state.activeHorseId = null;
    }
    cameraRig.onExitMount();
  }
  const lim = WORLD_CONFIG.worldHalfSize - 12;
  const tx = clamp(x, -lim, lim);
  const tz = clamp(z, -lim, lim);
  const gy = sampleWorldGroundHeight(tx, tz);
  const water = sampleWaterAt(tx, tz, gy);
  const surfaceBase = water.kind !== 'none' && water.surfaceY - gy > 1.0 ? Math.max(gy, water.surfaceY - 0.8) : gy + 0.08;
  const ty = explorer.state.flying ? Math.max(surfaceBase + 6, water.surfaceY + 6) : surfaceBase;
  explorer.setPosition(tx, ty, tz, 0, 0, explorer.state.facingYaw);
  return { x: tx, z: tz };
}