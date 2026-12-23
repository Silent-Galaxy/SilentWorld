import type { CarPresetId } from '../../entities/vehicle/VehicleTypes.ts';
import { sampleTerrainHeight } from '../TerrainSampler.ts';
import { sampleWaterwayBridgeDeck } from '../WaterwayLayout.ts';
import {
  normAngle,
  sampleLoopLookAhead,
  type Pt
} from './NpcRoutes.ts';

export interface NpcCarSnapshot {
  readonly id: string;
  readonly presetId: CarPresetId;
  readonly colorHex: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly speedMs: number;
  readonly wheelRot: number;
  readonly steerAngle: number;
  readonly braking: boolean;
  readonly headlightsOn: boolean;
}

export interface TrafficCarAgent {
  readonly id: string;
  readonly presetId: CarPresetId;
  readonly colorHex: number;
  readonly path: readonly Pt[];
  readonly cruiseSpeed: number;
  readonly yieldsRoundabout: boolean;
  wpIdx: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
  wheelRot: number;
  steerAngle: number;
  braking: boolean;
  blockedTimer: number;
}

export function createInitialTrafficCars(): TrafficCarAgent[] {
  return [];
}

export function tickTrafficCars(
  cars: TrafficCarAgent[],
  dt: number,
  player: { readonly x: number; readonly z: number },
  obstacles: readonly { readonly x: number; readonly z: number }[],
  walkers: readonly { readonly x: number; readonly z: number; readonly speed: number; readonly yaw: number }[]
): void {
  for (let i = 0; i < cars.length; i++) {
    tickSingleCar(cars[i], i, cars, dt, player, obstacles, walkers);
  }
}

function tickSingleCar(
  c: TrafficCarAgent,
  selfIdx: number,
  allCars: readonly TrafficCarAgent[],
  dt: number,
  player: { readonly x: number; readonly z: number },
  obstacles: readonly { readonly x: number; readonly z: number }[],
  walkers: readonly { readonly x: number; readonly z: number; readonly speed: number; readonly yaw: number }[]
): void {
  const tgt = c.path[c.wpIdx];
  if (Math.hypot(tgt[0] - c.x, tgt[1] - c.z) < 5.0) c.wpIdx = (c.wpIdx + 1) % c.path.length;

  const la = sampleLoopLookAhead(c.path, c.wpIdx, c.x, c.z, 5.0 + c.speed * 0.48);
  let yawDiff = normAngle(Math.atan2(la.tx - c.x, la.tz - c.z) - c.yaw);
  const fx = Math.sin(c.yaw);
  const fz = Math.cos(c.yaw);
  const dynGap = 9.5 + c.speed * 0.62;
  let blocked = false;
  let slowRatio = 1.0;
  let bypassSign = 0;

  const checkCorridor = (ox: number, oz: number, maxGap: number, halfW: number): boolean => {
    const rx = ox - c.x;
    const rz = oz - c.z;
    const fwd = rx * fx + rz * fz;
    const side = rx * fz - rz * fx;
    const hit = fwd > 0.35 && fwd <= maxGap && Math.abs(side) < halfW;
    if (hit && c.blockedTimer > 2.0) bypassSign = side >= 0 ? -1 : 1;
    return hit;
  };

  if (checkCorridor(player.x, player.z, dynGap, 2.55)) blocked = true;
  for (const o of obstacles) {
    if (checkCorridor(o.x, o.z, dynGap + 1.5, 2.7)) blocked = true;
  }
  for (const w of walkers) {
    const wdx = w.x - c.x;
    const wdz = w.z - c.z;
    if (wdx * wdx + wdz * wdz > 144) continue;
    const wx = w.x - Math.sin(w.yaw) * w.speed * 0.45;
    const wz = w.z - Math.cos(w.yaw) * w.speed * 0.45;
    if (checkCorridor(w.x, w.z, 9.5, 2.15) || checkCorridor(wx, wz, 9.5, 2.15)) blocked = true;
  }
  const maxCarDistSq = (dynGap + 8) * (dynGap + 8);
  for (let j = 0; j < allCars.length; j++) {
    if (j === selfIdx) continue;
    const o = allCars[j];
    const odx = o.x - c.x;
    const odz = o.z - c.z;
    if (odx * odx + odz * odz > maxCarDistSq) continue;
    const oxPred = o.x + Math.sin(o.yaw) * o.speed * 0.65;
    const ozPred = o.z + Math.cos(o.yaw) * o.speed * 0.65;
    if (checkCorridor(o.x, o.z, dynGap + 2.0, 2.6)) {
      if (c.blockedTimer > 4.2 && o.speed < 0.3 && selfIdx > j) continue;
      blocked = true;
    } else if (checkCorridor(oxPred, ozPred, dynGap + 3.5, 2.8)) {
      slowRatio = Math.min(slowRatio, 0.35);
    }
  }

  if (c.yieldsRoundabout) {
    const rDist = Math.hypot(c.x, c.z);
    if (rDist > 37.5 && rDist < 45.5) {
      for (const o of allCars) {
        if (o !== c && Math.hypot(o.x, o.z) <= 38 && Math.hypot(o.x - c.x, o.z - c.z) < 20) {
          blocked = true;
          break;
        }
      }
    }
  }

  c.blockedTimer = blocked ? c.blockedTimer + dt : 0;
  const canNudge = blocked && bypassSign !== 0 && c.blockedTimer > 2.2;
  if (canNudge) yawDiff = normAngle(yawDiff + bypassSign * 0.48);
  const cornerSlow = Math.max(0.42, 1 - Math.abs(yawDiff) * 0.5 - la.cornerSeverity * 0.38);
  const targetSpd = canNudge ? 3.2 : blocked ? 0 : c.cruiseSpeed * cornerSlow * slowRatio;
  c.braking = blocked || c.speed > targetSpd + 1.1;
  c.speed += (targetSpd - c.speed) * Math.min(1, dt * (blocked ? 15 : 5.8));
  if (c.speed < 0.08 && blocked) c.speed = 0;

  const steerFactor = Math.min(1, 0.25 + c.speed / 4.2);
  c.yaw = normAngle(c.yaw + yawDiff * Math.min(1, dt * 5.2 * steerFactor));
  c.steerAngle += (Math.max(-0.55, Math.min(0.55, yawDiff * 0.9)) - c.steerAngle) * Math.min(1, dt * 8.5);
  if (Math.abs(c.speed) > 0.02) {
    c.x += Math.sin(c.yaw) * c.speed * dt;
    c.z += Math.cos(c.yaw) * c.speed * dt;
    c.wheelRot += (c.speed * dt) / 0.34;
    const fxX = c.x + fx * 1.4; const fxZ = c.z + fz * 1.4;
    const bxX = c.x - fx * 1.4; const bxZ = c.z - fz * 1.4;
    const hF = sampleWaterwayBridgeDeck(fxX, fxZ, sampleTerrainHeight(fxX, fxZ));
    const hB = sampleWaterwayBridgeDeck(bxX, bxZ, sampleTerrainHeight(bxX, bxZ));
    c.y = (hF + hB) * 0.5 + 0.58;
    c.pitch = -Math.atan2(hF - hB, 2.8);
  }
}