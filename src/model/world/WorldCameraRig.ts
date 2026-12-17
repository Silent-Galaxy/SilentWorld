import { clamp, lerpAngle, normAngle } from '../../core/MathUtils.ts';
import type { VehicleSnapshot } from '../entities/vehicle/VehicleTypes.ts';
import { sampleTerrainHeight } from './TerrainSampler.ts';
import type { MountKind } from './WorldTypes.ts';

export interface CameraPose {
  readonly camX: number;
  readonly camY: number;
  readonly camZ: number;
  readonly camYaw: number;
  readonly camPitch: number;
}

export class WorldCameraRig {
  public yaw = 0;
  public pitch = -0.16;
  private orbitOffsetYaw = 0;
  private idleMouseTimer = 0;
  private smoothX = 0;
  private smoothY = 2.5;
  private smoothZ = 0;
  private chaseInitialized = false;
  private horseCamY = 0;
  private horseCamInit = false;

  public applyLookDelta(mounted: boolean, dYaw: number, dPitch: number): void {
    if (dYaw === 0 && dPitch === 0) return;
    this.idleMouseTimer = 0;
    if (mounted) this.orbitOffsetYaw = normAngle(this.orbitOffsetYaw + dYaw);
    else this.yaw = normAngle(this.yaw + dYaw);
    this.pitch = clamp(this.pitch + dPitch, -1.45, 1.45);
  }

  public onEnterMount(defaultPitch: number): void {
    this.orbitOffsetYaw = 0;
    this.pitch = defaultPitch;
    this.chaseInitialized = false;
    this.horseCamInit = false;
  }

  public onExitMount(): void {
    this.orbitOffsetYaw = 0;
    this.chaseInitialized = false;
    this.horseCamInit = false;
  }

  public tickIdle(dt: number): void {
    this.idleMouseTimer += dt;
  }

  public updateCarChase(car: VehicleSnapshot, vx: number, vz: number, dt: number): void {
    let chaseHeading = car.yaw;
    if (car.speedMs > 3.5) {
      const velYaw = Math.atan2(vx, vz);
      chaseHeading = lerpAngle(car.yaw, velYaw, 0.35);
    }
    const targetCamYaw = chaseHeading + Math.PI;
    if (this.idleMouseTimer > 0.75 && Math.abs(car.speedMs) > 0.9) {
      this.orbitOffsetYaw *= Math.pow(0.08, dt);
    }
    this.yaw = normAngle(lerpAngle(this.yaw, targetCamYaw + this.orbitOffsetYaw, Math.min(1, dt * 7.5)));
  }

  public updateHeliChase(heliYaw: number, dt: number): void {
    if (this.idleMouseTimer > 1.1) this.orbitOffsetYaw *= Math.pow(0.14, dt);
    this.yaw = normAngle(lerpAngle(this.yaw, heliYaw + this.orbitOffsetYaw, Math.min(1, dt * 5.5)));
  }

  public updateHorseChase(horseYaw: number, speedMs: number, dt: number): void {
    const targetCamYaw = horseYaw + Math.PI;
    if (this.idleMouseTimer > 0.85 && Math.abs(speedMs) > 0.8) {
      this.orbitOffsetYaw *= Math.pow(0.1, dt);
    }
    this.yaw = normAngle(lerpAngle(this.yaw, targetCamYaw + this.orbitOffsetYaw, Math.min(1, dt * 6.5)));
  }

  public computePose(
    mountKind: MountKind,
    x: number,
    y: number,
    z: number,
    eyeY: number,
    speedMs: number,
    dt: number,
    thirdPersonFoot = false,
    stridePhase = 0,
    landImpact = 0,
    grounded = true,
    mountYaw = 0,
    crouchBlend = 0,
    slideBlend = 0
  ): CameraPose {
    if (mountKind === 'car' && !thirdPersonFoot) {
      const seatX = x + Math.cos(mountYaw) * 0.34 - Math.sin(mountYaw) * 0.05;
      const seatZ = z - Math.sin(mountYaw) * 0.34 - Math.cos(mountYaw) * 0.05;
      return { camX: seatX, camY: y + 0.56, camZ: seatZ, camYaw: this.yaw, camPitch: this.pitch };
    }
    if (mountKind === 'horse') {
      const groundH = sampleTerrainHeight(x, z);
      const jumpLift = Math.max(0, y - groundH);
      const targetAnchorY = groundH + jumpLift * (thirdPersonFoot ? 0.42 : 0.88);
      if (!this.horseCamInit) {
        this.horseCamY = targetAnchorY;
        this.horseCamInit = true;
      } else {
        this.horseCamY += (targetAnchorY - this.horseCamY) * Math.min(1, 1 - Math.exp(-12 * Math.max(dt, 0.001)));
      }
      if (!thirdPersonFoot) {
        return { camX: x, camY: this.horseCamY + 2.04, camZ: z, camYaw: this.yaw, camPitch: this.pitch };
      }
    }
    if (mountKind === 'foot') {
      const moving = grounded && speedMs > 0.45 ? Math.min(1, speedMs / 8) : 0;
      if (!thirdPersonFoot) {
        const bobY = Math.abs(Math.sin(stridePhase)) * 0.042 * moving - landImpact * 0.2;
        const bobSide = Math.cos(stridePhase) * 0.022 * moving;
        return {
          camX: x + Math.cos(this.yaw) * bobSide,
          camY: eyeY + bobY,
          camZ: z - Math.sin(this.yaw) * bobSide,
          camYaw: this.yaw,
          camPitch: this.pitch
        };
      }
      const dist = 3.45 + Math.min(0.45, speedMs * 0.045) + (grounded ? 0 : 0.75);
      const horiz = Math.cos(this.pitch * 0.65);
      const targetX = x + Math.sin(this.yaw) * dist * horiz;
      const targetZ = z + Math.cos(this.yaw) * dist * horiz;
      const strideFlow = Math.sin(stridePhase * 2) * 0.014 * moving;
      const postureDrop = crouchBlend * 0.42 + slideBlend * 0.56;
      const targetY = y + 1.6 - postureDrop - landImpact * 0.14 + strideFlow - Math.sin(this.pitch) * dist * 0.85;
      const safeY = Math.max(sampleTerrainHeight(targetX, targetZ) + 0.55, targetY);
      return { camX: targetX, camY: safeY, camZ: targetZ, camYaw: this.yaw, camPitch: this.pitch };
    }

    const absSpd = Math.abs(speedMs);
    const dist =
      mountKind === 'heli'
        ? 14.5
        : mountKind === 'horse'
          ? 4.3 + Math.min(0.9, absSpd * 0.045)
          : 6.7 + Math.min(1.5, absSpd * 0.035);
    const heightOff =
      mountKind === 'heli'
        ? 4.4
        : mountKind === 'horse'
          ? 2.15 + Math.min(0.25, absSpd * 0.015)
          : 2.3 + Math.min(0.45, absSpd * 0.01);
    const horiz = Math.cos(this.pitch * 0.65);

    const targetX = x + Math.sin(this.yaw) * dist * horiz;
    const targetZ = z + Math.cos(this.yaw) * dist * horiz;
    const anchorY = mountKind === 'horse' ? this.horseCamY : y;
    const rawY = anchorY + heightOff - Math.sin(this.pitch) * dist * 0.85;
    const targetY = Math.max(sampleTerrainHeight(targetX, targetZ) + 0.85, rawY);

    if (!this.chaseInitialized) {
      this.smoothX = targetX;
      this.smoothY = targetY;
      this.smoothZ = targetZ;
      this.chaseInitialized = true;
    } else {
      const alpha = Math.min(1, 1 - Math.exp(-18 * Math.max(dt, 0.001)));
      this.smoothX += (targetX - this.smoothX) * alpha;
      this.smoothY += (targetY - this.smoothY) * alpha;
      this.smoothZ += (targetZ - this.smoothZ) * alpha;
    }

    return {
      camX: this.smoothX,
      camY: Math.max(sampleTerrainHeight(this.smoothX, this.smoothZ) + 0.85, this.smoothY),
      camZ: this.smoothZ,
      camYaw: this.yaw,
      camPitch: this.pitch
    };
  }
}

