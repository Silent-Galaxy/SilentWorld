import { clamp, damp, normAngle } from '../../core/MathUtils.ts';
import { sampleWorldGroundHeight } from '../world/data/MilitaryBaseLayout.ts';
import { sampleTerrainHeight } from '../world/TerrainSampler.ts';
import type { SurfaceType } from '../world/WorldConfig.ts';
import type { ExplorerState } from './ExplorerStateTypes.ts';

export interface SurfaceFeel {
  readonly speedMul: number;
  readonly accel: number;
  readonly decel: number;
  readonly slideDrag: number;
}

export const SURFACE_FEEL: Record<SurfaceType, SurfaceFeel> = {
  asphalt: { speedMul: 1.04, accel: 28, decel: 24, slideDrag: 4.3 },
  concrete: { speedMul: 1.04, accel: 28, decel: 24, slideDrag: 4.2 },
  cobble: { speedMul: 1.01, accel: 26, decel: 22, slideDrag: 4.0 },
  grass: { speedMul: 0.96, accel: 24, decel: 20, slideDrag: 3.1 },
  sand: { speedMul: 0.85, accel: 18, decel: 15, slideDrag: 4.9 },
  mud: { speedMul: 0.76, accel: 15, decel: 12, slideDrag: 1.85 }
};

export interface SlopeSample {
  readonly dhdx: number;
  readonly dhdz: number;
  readonly slopeMag: number;
}

export function sampleExplorerSlope(x: number, z: number): SlopeSample {
  const hL = sampleTerrainHeight(x - 0.6, z);
  const hR = sampleTerrainHeight(x + 0.6, z);
  const hD = sampleTerrainHeight(x, z - 0.6);
  const hU = sampleTerrainHeight(x, z + 0.6);
  const dhdx = (hR - hL) / 1.2;
  const dhdz = (hU - hD) / 1.2;
  return { dhdx, dhdz, slopeMag: Math.hypot(dhdx, dhdz) };
}

export interface GroundStepParams {
  vx: number;
  vz: number;
  dx: number;
  dz: number;
  wishLen: number;
  sprint: boolean;
  crouch: boolean;
  grounded: boolean;
  slideTimer: number;
  surf: SurfaceFeel;
  slope: SlopeSample;
  dt: number;
}

export function stepHorizontalVelocity(p: GroundStepParams): {
  vx: number;
  vz: number;
  slopeSliding: boolean;
  slideActive: boolean;
} {
  let { vx, vz } = p;
  const { dx, dz, wishLen, surf, slope, dt } = p;
  const uphill = wishLen > 0.05 ? dx * slope.dhdx + dz * slope.dhdz : 0;
  const slopeSpeedMul = uphill > 0 ? Math.max(0.55, 1 / (1 + uphill * 0.72)) : Math.min(1.12, 1 - uphill * 0.14);
  const crouchMul = p.crouch ? 0.54 : p.sprint ? 2.15 : 1.0;
  const maxWalkSpeed = 4.5 * crouchMul * surf.speedMul * slopeSpeedMul;
  const slopeSliding = p.grounded && slope.slopeMag > 0.72;
  const slideActive = p.grounded && p.slideTimer > 0 && Math.hypot(vx, vz) > 2.1;

  if (p.grounded) {
    if (slideActive) {
      const drag = Math.max(0, 1 - surf.slideDrag * dt);
      vx *= drag;
      vz *= drag;
      // Downhill slides pick up natural gravity momentum; slight steering allowed.
      vx += (-slope.dhdx * 11 + dx * wishLen * 4.5) * dt;
      vz += (-slope.dhdz * 11 + dz * wishLen * 4.5) * dt;
    } else if (slopeSliding) {
      const downhill = (slope.slopeMag - 0.65) * 19 * dt;
      vx -= (slope.dhdx / slope.slopeMag) * downhill;
      vz -= (slope.dhdz / slope.slopeMag) * downhill;
      if (wishLen > 0.05) {
        vx += dx * 3.8 * dt;
        vz += dz * 3.8 * dt;
      }
      const dampDrag = Math.max(0, 1 - dt * 1.4);
      vx *= dampDrag;
      vz *= dampDrag;
    } else if (wishLen > 0.05) {
      const step = Math.min(1, surf.accel * dt * 0.16);
      vx += (dx * maxWalkSpeed - vx) * step;
      vz += (dz * maxWalkSpeed - vz) * step;
    } else {
      const damp = Math.max(0, 1 - surf.decel * dt * 0.45);
      vx *= damp;
      vz *= damp;
    }
  } else if (wishLen > 0.05) {
    const airMax = Math.max(maxWalkSpeed, Math.hypot(vx, vz) * 0.98);
    const step = clamp(dt * 3.6, 0, 1);
    vx += (dx * airMax - vx) * step;
    vz += (dz * airMax - vz) * step;
  }

  return { vx, vz, slopeSliding, slideActive };
}

const GRAVITY = 24;

export function stepVerticalVelocity(vy: number, jumpHeld: boolean, dt: number): number {
  const gravScale = !jumpHeld && vy > 2 ? 1.65 : 1;
  let nextVy = vy - GRAVITY * gravScale * dt;
  if (nextVy < -14) {
    nextVy *= Math.max(0.5, 1 - 0.42 * dt);
  }
  return Math.max(-38, nextVy);
}

export function updateExplorerFacing(
  state: ExplorerState,
  dirX: number,
  dirZ: number,
  mag: number,
  dt: number
): void {
  if (mag > 0.25) {
    const targetFacing = Math.atan2(-dirX, -dirZ);
    const diff = normAngle(targetFacing - state.facingYaw);
    state.facingYaw = normAngle(state.facingYaw + diff * Math.min(1, dt * 12));
    const targetBank = clamp(diff * Math.min(1, mag / 6) * 0.16, -0.15, 0.15);
    state.bankRoll += (targetBank - state.bankRoll) * Math.min(1, dt * 10);
  } else {
    state.bankRoll *= Math.max(0, 1 - dt * 10);
  }
}

export function stepFlyMovement(
  state: ExplorerState,
  vx: number,
  vz: number,
  dx: number,
  dz: number,
  wishLen: number,
  moveUp: number,
  sprint: boolean,
  limit: number,
  dt: number
): { readonly vx: number; readonly vz: number } {
  const prevX = state.x;
  const prevZ = state.z;
  const altBoost = 1 + Math.min(4, Math.max(0, state.y) / 300);
  const flySpeed = 32 * altBoost * (sprint ? 2.4 : 1);
  const nvx = vx + (dx * flySpeed - vx) * Math.min(1, dt * 8);
  const nvz = vz + (dz * flySpeed - vz) * Math.min(1, dt * 8);
  state.x = clamp(state.x + nvx * dt, -limit, limit);
  state.z = clamp(state.z + nvz * dt, -limit, limit);
  state.y = Math.min(2200, state.y + moveUp * flySpeed * 0.85 * dt);
  const ground = sampleWorldGroundHeight(state.x, state.z, state.y);
  if (state.y < ground) state.y = ground;
  state.grounded = false;
  state.landImpact = 0;
  state.airJumpsUsed = 0;
  state.posture = 'fly';
  state.crouchBlend = damp(state.crouchBlend, 0, 14, dt);
  state.slideBlend = damp(state.slideBlend, 0, 14, dt);
  state.slopePitch *= Math.max(0, 1 - dt * 8);
  updateExplorerFacing(state, dx, dz, wishLen, dt);
  state.speed = Math.hypot(state.x - prevX, state.z - prevZ) / Math.max(dt, 0.0001);
  return { vx: nvx, vz: nvz };
}
