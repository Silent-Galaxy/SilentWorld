import type RAPIER from '@dimforge/rapier3d-compat';
import { clamp, lerpAngle } from '../../../core/MathUtils.ts';
import { STABLE_PADDOCK_BOUNDS, STABLE_REST_SPOTS } from '../../world/data/StableLayout.ts';
import { computeStablePortalWaypoint } from '../../world/data/StableNavigation.ts';
import type { HorseCarrotStage, HorseMotionState } from './HorseHandling.ts';

export class HorseIdleBehaviorState {
  public eatTimer = 0;
  public postEatTimer = 0;
  public carrotTarget: { x: number; z: number } | null = null;
  public carrotStage: HorseCarrotStage = 'none';
  public carrotBiteProgress = 0;
  public carrotDone = false;
  public urineCooldown: number;
  public urineTimer = 0;
  public grazeCooldown: number;
  public grazeTimer = 0;
  public poopCooldown: number;
  public poopTimer = 0;
  public poopCounter = 0;
  private readonly seed: number;
  private roamTarget: { x: number; z: number } | null = null;
  private roamCooldown: number;
  private roamTimer = 0;
  private readonly navScratch = { x: 0, z: 0 };

  constructor(seed: number) {
    this.seed = seed;
    this.urineCooldown = 28 + (Math.abs(seed * 9) % 14);
    this.grazeCooldown = 10 + (Math.abs(seed * 13) % 11);
    this.poopCooldown = 18 + (Math.abs(seed * 7) % 10);
    this.roamCooldown = 2 + (Math.abs(seed * 11) % 6);
  }

  public isBusyForCarrot(force = false): boolean {
    if (force) return this.eatTimer > 0 || this.carrotTarget !== null || this.urineTimer > 0;
    return this.eatTimer > 0 || this.postEatTimer > 0 || this.carrotTarget !== null || this.urineTimer > 0;
  }

  public seekCarrot(x: number, z: number, force = false): boolean {
    if (this.isBusyForCarrot(force)) return false;
    this.postEatTimer = 0;
    this.grazeTimer = 0;
    this.carrotTarget = { x, z };
    this.carrotStage = 'seeking';
    this.carrotBiteProgress = 0;
    this.carrotDone = false;
    return true;
  }

  public updateCarrotTarget(x: number, z: number): void {
    if (this.carrotTarget) {
      this.carrotTarget.x = x;
      this.carrotTarget.z = z;
    }
  }

  public consumeCarrotDone(): boolean {
    const done = this.carrotDone;
    this.carrotDone = false;
    return done;
  }

  public cancelCarrot(): void {
    this.carrotTarget = null;
    this.eatTimer = 0;
    this.carrotStage = 'none';
    this.carrotBiteProgress = 0;
    this.carrotDone = false;
  }

  public cancelAll(): void {
    this.cancelCarrot();
    this.roamTarget = null;
    this.postEatTimer = 0;
    this.urineTimer = 0;
    this.grazeTimer = 0;
  }

  public kickstartRoam(): void {
    const idx = (Math.abs(this.seed) + Math.floor(this.urineCooldown + this.poopCooldown)) % STABLE_REST_SPOTS.length;
    const sp = STABLE_REST_SPOTS[idx];
    this.roamTarget = {
      x: clamp(sp[0] + Math.sin(this.seed) * 3.5, STABLE_PADDOCK_BOUNDS.minX + 2.6, STABLE_PADDOCK_BOUNDS.maxX - 2.5),
      z: clamp(sp[1] + Math.cos(this.seed) * 3.5, STABLE_PADDOCK_BOUNDS.minZ + 2.5, STABLE_PADDOCK_BOUNDS.maxZ - 2.5)
    };
    this.roamTimer = 0;
    this.roamCooldown = 4 + (Math.abs(this.seed * 19) % 6);
  }

  public tickBiology(grounded: boolean, isMovingOrMounted: boolean, dt: number): void {
    if (this.poopTimer > 0) this.poopTimer = Math.max(0, this.poopTimer - dt);
    if (isMovingOrMounted) this.urineCooldown = Math.max(12.0, this.urineCooldown - dt * 0.3);
    if (!grounded) return;
    this.poopCooldown = Math.max(0, this.poopCooldown - dt);
    if (this.poopCooldown <= 0) {
      this.poopCounter++;
      this.poopTimer = 1.4;
      this.poopCooldown = 62 + (Math.abs(this.seed * 17) % 28);
    }
  }

  public tick(
    body: RAPIER.RigidBody,
    motion: HorseMotionState,
    pos: { readonly x: number; readonly z: number },
    vel: { readonly x: number; readonly y: number; readonly z: number },
    grounded: boolean,
    dt: number,
    onStepGait: (strideAdvance: number) => void
  ): void {
    if (this.eatTimer > 0) {
      this.eatTimer = Math.max(0, this.eatTimer - dt);
      const elapsed = 3.9 - this.eatTimer;
      this.carrotStage = elapsed < 1.15 ? 'biting' : 'chewing';
      this.carrotBiteProgress = Math.min(1, Math.max(0, (elapsed - 0.6) / 3.25));
      if (this.carrotTarget) {
        const dx = this.carrotTarget.x - pos.x;
        const dz = this.carrotTarget.z - pos.z;
        motion.yaw = lerpAngle(motion.yaw, Math.atan2(dx, dz), Math.min(1, dt * 5.5));
      }
      motion.forwardSpeed *= Math.max(0, 1 - dt * 10);
      body.setLinvel({ x: vel.x * 0.75, y: vel.y, z: vel.z * 0.75 }, true);
      if (this.eatTimer === 0) {
        this.carrotTarget = null;
        this.carrotStage = 'none';
        this.carrotBiteProgress = 0;
        this.carrotDone = true;
        this.postEatTimer = 2.1;
        this.urineCooldown = Math.min(this.urineCooldown, 24);
        this.poopCooldown = Math.min(this.poopCooldown, 18);
      }
      return;
    }

    if (this.postEatTimer > 0) {
      this.postEatTimer = Math.max(0, this.postEatTimer - dt);
      motion.forwardSpeed *= Math.max(0, 1 - dt * 10);
      body.setLinvel({ x: 0, y: vel.y, z: 0 }, true);
      return;
    }

    if (this.carrotTarget) {
      const dx = this.carrotTarget.x - pos.x;
      const dz = this.carrotTarget.z - pos.z;
      const dist = Math.hypot(dx, dz);
      motion.yaw = lerpAngle(motion.yaw, Math.atan2(dx, dz), Math.min(1, dt * 4.8));
      if (dist > 1.44) {
        body.wakeUp();
        motion.forwardSpeed += (2.1 - motion.forwardSpeed) * Math.min(1, dt * 6);
        const fx = Math.sin(motion.yaw);
        const fz = Math.cos(motion.yaw);
        body.setLinvel({ x: fx * motion.forwardSpeed, y: vel.y, z: fz * motion.forwardSpeed }, true);
        onStepGait((2.4 + motion.forwardSpeed * 0.65) * dt);
      } else {
        this.eatTimer = 3.9;
        this.carrotStage = 'biting';
        motion.forwardSpeed = 0;
        body.setLinvel({ x: 0, y: vel.y, z: 0 }, true);
      }
      return;
    }

    if (this.urineTimer > 0) {
      this.urineTimer = Math.max(0, this.urineTimer - dt);
      motion.forwardSpeed *= Math.max(0, 1 - dt * 10);
      body.setLinvel({ x: 0, y: vel.y, z: 0 }, true);
      return;
    }

    if (grounded && Math.abs(motion.forwardSpeed) < 0.35) {
      this.urineCooldown = Math.max(0, this.urineCooldown - dt);
      if (this.urineCooldown <= 0) {
        this.grazeTimer = 0;
        this.urineTimer = 4.2;
        this.urineCooldown = 75 + (Math.abs(this.seed * 13) % 30);
        return;
      }
    }

    if (this.grazeTimer > 0) {
      this.grazeTimer = Math.max(0, this.grazeTimer - dt);
      motion.forwardSpeed *= Math.max(0, 1 - dt * 10);
      body.setLinvel({ x: 0, y: vel.y, z: 0 }, false);
      return;
    }

    const inPaddock = pos.x >= STABLE_PADDOCK_BOUNDS.minX && pos.x <= STABLE_PADDOCK_BOUNDS.maxX && pos.z >= STABLE_PADDOCK_BOUNDS.minZ && pos.z <= STABLE_PADDOCK_BOUNDS.maxZ;
    if (grounded && inPaddock && this.roamTarget) {
      this.roamTimer += dt;
      const d = Math.hypot(this.roamTarget.x - pos.x, this.roamTarget.z - pos.z);
      if (d < 1.25 || this.roamTimer > 16.0) {
        this.roamTarget = null;
        this.roamCooldown = 4 + (Math.abs(this.seed * 19) % 6);
      } else {
        body.wakeUp();
        computeStablePortalWaypoint(pos.x, pos.z, this.roamTarget.x, this.roamTarget.z, this.navScratch);
        motion.yaw = lerpAngle(motion.yaw, Math.atan2(this.navScratch.x - pos.x, this.navScratch.z - pos.z), Math.min(1, dt * 4.2));
        motion.forwardSpeed += (1.85 - motion.forwardSpeed) * Math.min(1, dt * 4.5);
        body.setLinvel({ x: Math.sin(motion.yaw) * motion.forwardSpeed, y: vel.y, z: Math.cos(motion.yaw) * motion.forwardSpeed }, true);
        onStepGait((2.4 + motion.forwardSpeed * 0.65) * dt);
        return;
      }
    }

    if (grounded && Math.abs(motion.forwardSpeed) < 0.28) {
      this.grazeCooldown = Math.max(0, this.grazeCooldown - dt);
      if (this.grazeCooldown <= 0) {
        this.grazeTimer = 4.8;
        this.grazeCooldown = 20 + (Math.abs(this.seed * 17) % 14);
      } else if (inPaddock) {
        this.roamCooldown = Math.max(0, this.roamCooldown - dt);
        if (this.roamCooldown <= 0) {
          const idx = (Math.abs(this.seed) + Math.floor(this.urineCooldown + this.poopCooldown)) % STABLE_REST_SPOTS.length;
          const sp = STABLE_REST_SPOTS[idx];
          this.roamTarget = {
            x: clamp(sp[0] + Math.sin(this.seed) * 3.5, STABLE_PADDOCK_BOUNDS.minX + 2.6, STABLE_PADDOCK_BOUNDS.maxX - 2.5),
            z: clamp(sp[1] + Math.cos(this.seed) * 3.5, STABLE_PADDOCK_BOUNDS.minZ + 2.5, STABLE_PADDOCK_BOUNDS.maxZ - 2.5)
          };
          this.roamTimer = 0;
        }
      }
    }

    motion.forwardSpeed *= Math.max(0, 1 - dt * 6);
    body.setLinvel({ x: vel.x * 0.82, y: vel.y, z: vel.z * 0.82 }, false);
  }
}