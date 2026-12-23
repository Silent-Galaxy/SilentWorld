import { clamp, damp } from '../../core/MathUtils.ts';
import type { WaterKind, WaterSample } from '../world/WaterZones.ts';
import { updateExplorerFacing } from './ExplorerLocomotion.ts';
import { resolveExplorerObstacles, type ExplorerObstacleEnv } from './ExplorerObstacles.ts';
import type { ExplorerInput, ExplorerState } from './ExplorerStateTypes.ts';

export function getWaterWadeFactor(waterDepth: number, kind: WaterKind): number {
  if (waterDepth <= 0.04 || kind === 'none') return 1.0;
  const minFactor = kind === 'marsh' ? 0.46 : 0.54;
  const t = clamp((waterDepth - 0.04) / 1.0, 0, 1);
  return 1.0 - t * (1.0 - minFactor);
}

export interface SwimStepParams {
  readonly state: ExplorerState;
  readonly vx: number;
  readonly vz: number;
  readonly dx: number;
  readonly dz: number;
  readonly wishLen: number;
  readonly input: ExplorerInput;
  readonly jumpPressed: boolean;
  readonly water: WaterSample;
  readonly ground: number;
  readonly prevX: number;
  readonly prevZ: number;
  readonly limit: number;
  readonly dt: number;
  readonly env?: ExplorerObstacleEnv;
}

export function stepSwimMovement(p: SwimStepParams): { readonly vx: number; readonly vz: number } {
  const { state, dx, dz, wishLen, input, water, ground, limit, dt } = p;
  const marshSlow = water.kind === 'marsh' ? 0.84 : 1.0;
  const swimSpeed = (input.sprint ? 5.2 : 3.3) * marshSlow;

  const targetVx = dx * swimSpeed + water.flowX * 0.42;
  const targetVz = dz * swimSpeed + water.flowZ * 0.42;
  const accelRate = wishLen > 0.05 ? 6.5 : 4.0;
  const nvx = p.vx + (targetVx - p.vx) * Math.min(1, accelRate * dt);
  const nvz = p.vz + (targetVz - p.vz) * Math.min(1, accelRate * dt);

  const body = {
    x: clamp(state.x + nvx * dt, -limit, limit),
    y: state.y,
    z: clamp(state.z + nvz * dt, -limit, limit),
    vx: nvx,
    vz: nvz
  };
  resolveExplorerObstacles(body, 0.45, p.env);
  state.x = clamp(body.x, -limit, limit);
  state.z = clamp(body.z, -limit, limit);

  const bob = wishLen < 0.1 ? Math.sin(state.stridePhase * 0.9) * 0.022 : 0;
  const floatY = Math.max(ground + 0.04, water.surfaceY - 1.18 + bob);
  const submerged = state.y < water.surfaceY - 1.3;
  const pitchSteer = submerged && input.moveForward > 0.15 && Math.abs(input.pitch) > 0.14;
  if (input.jump) {
    const shallowAtShore = water.surfaceY - ground < 1.32 && state.y >= floatY - 0.18;
    if (p.jumpPressed && shallowAtShore) {
      state.vy = 7.4;
    } else {
      state.vy = damp(state.vy, 3.8, 8, dt);
    }
  } else if (input.crouch || input.moveUp < 0) {
    state.vy = damp(state.vy, -3.5, 8, dt);
  } else if (pitchSteer) {
    const targetVy = Math.sin(input.pitch) * swimSpeed * 0.85;
    state.vy = damp(state.vy, targetVy, 6, dt);
    if (state.y > floatY && state.vy > 0) state.vy = 0;
  } else {
    const buoyAccel = (floatY - state.y) * 14.0 - state.vy * 4.4;
    state.vy = clamp(state.vy + buoyAccel * dt, -4.5, 4.5);
  }

  state.y += state.vy * dt;
  if (state.y < ground) {
    state.y = ground;
    if (state.vy < 0) state.vy = 0;
  }

  const horizSpd = Math.hypot(state.x - p.prevX, state.z - p.prevZ) / Math.max(dt, 0.0001);
  state.speed = horizSpd;
  state.grounded = false;
  state.landImpact = 0;
  state.airJumpsUsed = 0;
  state.posture = 'swim';
  state.crouchBlend = damp(state.crouchBlend, 0, 12, dt);
  state.slideBlend = damp(state.slideBlend, 0, 12, dt);
  const divePitch = (input.crouch || input.moveUp < 0)
    ? -0.45
    : input.jump
      ? 0.24
      : submerged
        ? clamp(input.pitch * 0.65, -0.48, 0.35)
        : wishLen > 0.1
          ? -0.24
          : 0;
  state.slopePitch = damp(state.slopePitch, divePitch, 8, dt);
  updateExplorerFacing(state, body.vx, body.vz, horizSpd, dt);
  state.stridePhase += (1.28 + horizSpd * 1.02) * dt;
  state.afkTime = 0;
  return { vx: body.vx, vz: body.vz };
}