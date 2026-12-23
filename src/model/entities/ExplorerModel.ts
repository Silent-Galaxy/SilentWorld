import { clamp, damp } from '../../core/MathUtils.ts';
import { sampleWorldGroundHeight } from '../world/data/MilitaryBaseLayout.ts';
import { sampleTerrain } from '../world/TerrainSampler.ts';
import { WORLD_CONFIG } from '../world/WorldConfig.ts';
import { sampleWaterAt } from '../world/WaterZones.ts';
import {
  sampleExplorerSlope,
  stepFlyMovement,
  stepHorizontalVelocity,
  stepVerticalVelocity,
  SURFACE_FEEL,
  updateExplorerFacing
} from './ExplorerLocomotion.ts';
import { resolveExplorerObstacles, type ExplorerObstacleEnv } from './ExplorerObstacles.ts';
import { getWaterWadeFactor, stepSwimMovement } from './ExplorerWaterPhysics.ts';
import type { ExplorerInput, ExplorerPosture, ExplorerState } from './ExplorerStateTypes.ts';

export type { ExplorerInput, ExplorerPosture, ExplorerState };

const STAND_EYE_HEIGHT = 1.72;
const BODY_RADIUS = 0.45;

export class ExplorerModel {
  public readonly state: ExplorerState = {
    x: WORLD_CONFIG.spawnPoint.x,
    y: sampleWorldGroundHeight(WORLD_CONFIG.spawnPoint.x, WORLD_CONFIG.spawnPoint.z),
    z: WORLD_CONFIG.spawnPoint.z,
    vy: 0,
    yaw: 0,
    pitch: -0.05,
    facingYaw: 0,
    grounded: true,
    flying: false,
    speed: 0,
    stridePhase: 0,
    landImpact: 0,
    slopePitch: 0,
    bankRoll: 0,
    posture: 'stand',
    crouchBlend: 0,
    slideBlend: 0,
    airJumpsUsed: 0,
    doubleJumpPulse: 0,
    afkTime: 0
    , waterDepth: 0,
    waterKind: 'none',
    waterSurfaceY: 0
  };

  private vx = 0;
  private vz = 0;
  private coyoteTimer = 0.12;
  private jumpBufferTimer = 0;
  private prevJump = false;
  private prevCrouch = false;
  private slideTimer = 0;
  private slideCooldown = 0;

  public getEyeY(): number {
    const swimEyeDrop = this.state.posture === 'swim' ? 0.28 : 0;
    return this.state.y + STAND_EYE_HEIGHT - swimEyeDrop - this.state.crouchBlend * 0.46 - this.state.slideBlend * 0.74;
  }

  public setPosition(x: number, y: number, z: number, vx = 0, vz = 0, facingYaw?: number, vy = 0): void {
    this.state.x = x;
    this.state.y = y;
    this.state.z = z;
    this.state.vy = vy;
    this.state.grounded = y <= sampleWorldGroundHeight(x, z, y) + 0.14;
    this.vx = vx;
    this.vz = vz;
    if (facingYaw !== undefined) this.state.facingYaw = facingYaw;
    this.state.speed = 0;
    this.state.landImpact = 0;
    this.state.slopePitch = 0;
    this.state.bankRoll = 0;
    this.state.crouchBlend = 0;
    this.state.slideBlend = 0;
    this.state.airJumpsUsed = 0;
    this.state.doubleJumpPulse = 0;
    this.state.afkTime = 0;
    this.slideTimer = 0;
    this.state.waterDepth = 0;
    this.state.waterKind = 'none';
    this.state.waterSurfaceY = 0;
  }

  public toggleFly(): boolean {
    this.state.flying = !this.state.flying;
    this.state.vy = 0;
    this.slideTimer = 0;
    return this.state.flying;
  }

  public setFlying(flying: boolean): void {
    this.state.flying = flying;
    this.state.vy = 0;
    this.slideTimer = 0;
  }

  public tick(input: ExplorerInput, dt: number, env?: ExplorerObstacleEnv): void {
    this.state.yaw = input.yaw;
    this.state.pitch = input.pitch;
    this.state.doubleJumpPulse = Math.max(0, this.state.doubleJumpPulse - dt * 2.2);
    this.slideCooldown = Math.max(0, this.slideCooldown - dt);

    const fx = -Math.sin(input.yaw);
    const fz = -Math.cos(input.yaw);
    const rx = Math.cos(input.yaw);
    const rz = -Math.sin(input.yaw);

    let dx = fx * input.moveForward + rx * input.moveRight;
    let dz = fz * input.moveForward + rz * input.moveRight;
    const wishLen = Math.hypot(dx, dz);
    if (wishLen > 1) {
      dx /= wishLen;
      dz /= wishLen;
    }

    const limit = WORLD_CONFIG.worldHalfSize - 8;
    const prevX = this.state.x;
    const prevZ = this.state.z;

    if (this.state.flying) {
      this.state.afkTime = 0;
      const nextVel = stepFlyMovement(this.state, this.vx, this.vz, dx, dz, wishLen, input.moveUp, input.sprint, limit, dt);
      this.vx = nextVel.vx;
      this.vz = nextVel.vz;
      const fw = sampleWaterAt(this.state.x, this.state.z);
      this.state.waterKind = fw.kind;
      this.state.waterSurfaceY = fw.surfaceY;
      this.state.waterDepth = fw.kind !== 'none' ? Math.max(0, fw.surfaceY - this.state.y) : 0;
      return;
    }

    const jumpPressed = input.jump && !this.prevJump;
    this.prevJump = input.jump;
    const preGround = sampleWorldGroundHeight(this.state.x, this.state.z, this.state.y);
    const preWater = sampleWaterAt(this.state.x, this.state.z, preGround);
    const preWaterDepth = preWater.kind !== 'none' ? Math.max(0, preWater.surfaceY - this.state.y) : 0;

    const swimEnterDepth = this.state.posture === 'swim' ? 0.92 : 1.16;
    if (preWaterDepth > swimEnterDepth && preWater.kind !== 'none') {
      this.slideTimer = 0;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      const sw = stepSwimMovement({
        state: this.state, vx: this.vx, vz: this.vz, dx, dz, wishLen, input, jumpPressed,
        water: preWater, ground: preGround, prevX, prevZ, limit, dt, env
      });
      this.vx = sw.vx;
      this.vz = sw.vz;
      const postWater = sampleWaterAt(this.state.x, this.state.z);
      this.state.waterKind = postWater.kind;
      this.state.waterSurfaceY = postWater.surfaceY;
      this.state.waterDepth = postWater.kind !== 'none' ? Math.max(0, postWater.surfaceY - this.state.y) : 0;
      return;
    }

    const curSpeed = Math.hypot(this.vx, this.vz);
    if (input.crouch && !this.prevCrouch && this.state.grounded && curSpeed >= 5.6 && preWaterDepth < 0.25 && this.slideCooldown <= 0) {
      this.slideTimer = 0.78;
      this.slideCooldown = 0.92;
      const boost = Math.min(11.4, curSpeed * 1.14) / Math.max(0.01, curSpeed);
      this.vx *= boost;
      this.vz *= boost;
    }
    this.prevCrouch = input.crouch;
    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);

    const here = sampleTerrain(this.state.x, this.state.z);
    const wadeMul = getWaterWadeFactor(preWaterDepth, preWater.kind);
    const rawSurf = SURFACE_FEEL[here.surface];
    const surf = wadeMul < 0.99 ? { ...rawSurf, speedMul: rawSurf.speedMul * wadeMul, decel: rawSurf.decel * 1.3 } : rawSurf;
    const slope = sampleExplorerSlope(this.state.x, this.state.z);
    const hStep = stepHorizontalVelocity({
      vx: this.vx, vz: this.vz, dx, dz, wishLen,
      sprint: input.sprint, crouch: input.crouch, grounded: this.state.grounded,
      slideTimer: preWaterDepth < 0.28 ? this.slideTimer : 0, surf, slope, dt
    });
    if (!hStep.slideActive) this.slideTimer = 0;

    const flowVx = preWaterDepth > 0.04 ? preWater.flowX * 0.45 : 0;
    const flowVz = preWaterDepth > 0.04 ? preWater.flowZ * 0.45 : 0;
    const body = {
      x: clamp(this.state.x + (hStep.vx + flowVx) * dt, -limit, limit),
      y: this.state.y,
      z: clamp(this.state.z + (hStep.vz + flowVz) * dt, -limit, limit),
      vx: hStep.vx,
      vz: hStep.vz
    };
    resolveExplorerObstacles(body, BODY_RADIUS, env);
    this.state.x = clamp(body.x, -limit, limit);
    this.state.z = clamp(body.z, -limit, limit);
    this.vx = body.vx;
    this.vz = body.vz;

    if (jumpPressed) this.jumpBufferTimer = 0.13;
    else this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    this.coyoteTimer = this.state.grounded ? 0.12 : Math.max(0, this.coyoteTimer - dt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.state.vy = preWaterDepth > 0.35 ? 7.5 : 8.4;
      this.state.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.slideTimer = 0;
    } else if (jumpPressed && !this.state.grounded && this.state.airJumpsUsed < 1) {
      this.state.vy = 7.9;
      this.state.airJumpsUsed = 1;
      this.state.doubleJumpPulse = 1.0;
      this.jumpBufferTimer = 0;
      if (wishLen > 0.05) { this.vx += dx * 2.4; this.vz += dz * 2.4; }
    }

    this.state.vy = stepVerticalVelocity(this.state.vy, input.jump, dt);
    this.state.y += this.state.vy * dt;

    const ground = sampleWorldGroundHeight(this.state.x, this.state.z, this.state.y);
    this.state.landImpact = Math.max(0, this.state.landImpact - dt * 4.2);
    if (this.state.y <= ground) {
      if (!this.state.grounded && this.state.vy < -2.4) {
        const impact = clamp(-this.state.vy / 12, 0.15, 1);
        this.state.landImpact = Math.max(this.state.landImpact, impact);
        this.vx *= 1 - impact * 0.16;
        this.vz *= 1 - impact * 0.16;
      }
      this.state.y = ground;
      this.state.vy = 0;
      this.state.grounded = true;
      this.state.airJumpsUsed = 0;
    } else if (this.state.y > ground + 0.14) {
      this.state.grounded = false;
    }

    const horizSpd = Math.hypot(this.state.x - prevX, this.state.z - prevZ) / Math.max(dt, 0.0001);
    this.state.speed = horizSpd;
    updateExplorerFacing(this.state, this.vx, this.vz, horizSpd, dt);

    const posture: ExplorerPosture = !this.state.grounded ? 'air'
      : hStep.slideActive ? 'slide'
        : hStep.slopeSliding ? 'slopeSlide'
          : input.crouch ? 'crouch' : 'stand';
    this.state.posture = posture;
    this.state.crouchBlend = damp(this.state.crouchBlend, posture === 'crouch' ? 1 : 0, 14, dt);
    this.state.slideBlend = damp(this.state.slideBlend, posture === 'slide' || posture === 'slopeSlide' ? 1 : 0, 16, dt);

    const fSlope = -Math.sin(this.state.facingYaw) * slope.dhdx - Math.cos(this.state.facingYaw) * slope.dhdz;
    const targetSlopePitch = this.state.grounded ? Math.atan(clamp(fSlope, -0.58, 0.58)) : 0;
    this.state.slopePitch += (targetSlopePitch - this.state.slopePitch) * Math.min(1, dt * 10);

    if (this.state.grounded && horizSpd > 0.35 && posture !== 'slide' && posture !== 'slopeSlide') {
      const cadence = posture === 'crouch' ? 2.1 : input.sprint ? 1.45 : 1.78;
      this.state.stridePhase += horizSpd * cadence * dt;
    }

    const standingAfk = this.state.grounded && wishLen < 0.05 && !input.jump && !input.crouch && horizSpd < 0.15;
    this.state.afkTime = standingAfk ? this.state.afkTime + dt : 0;
    const endWater = sampleWaterAt(this.state.x, this.state.z, ground);
    this.state.waterKind = endWater.kind;
    this.state.waterSurfaceY = endWater.surfaceY;
    this.state.waterDepth = endWater.kind !== 'none' ? Math.max(0, endWater.surfaceY - this.state.y) : 0;
  }

}
