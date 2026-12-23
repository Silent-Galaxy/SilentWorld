import { clamp, lerpAngle } from '../../../core/MathUtils.ts';
import { HorseIdleBehaviorState } from './HorseIdleBehaviors.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import type { PhysicsWorld } from '../../physics/PhysicsWorld.ts';
import { sampleWorldGroundHeight } from '../../world/data/MilitaryBaseLayout.ts';
import { pushOutStableHorseHull, STABLE_PADDOCK_BOUNDS } from '../../world/data/StableLayout.ts';
import { sampleTerrainHeight } from '../../world/TerrainSampler.ts';
import { WORLD_CONFIG } from '../../world/WorldConfig.ts';
import type { WaterKind } from '../../world/WaterZones.ts';
import { stepHorseWater } from './HorseWaterHelper.ts';
import {
  classifyHorseGait,
  DEFAULT_HORSE_HANDLING,
  stepHorseMotion,
  type HorseHandlingConfig,
  type HorseInput,
  type HorseMotionState,
  type HorseSnapshot
} from './HorseHandling.ts';

export type { HorseInput, HorseSnapshot };

export class HorseModel {
  public readonly id: string;
  public readonly variant: string;
  public readonly seed: number;
  public readonly nameFa: string;
  public readonly nameEn: string;
  public x: number;
  public y: number;
  public z: number;
  public occupied = false;
  public sheltered = false;
  public readonly handling: HorseHandlingConfig = { ...DEFAULT_HORSE_HANDLING };

  private readonly physicsWorld: RAPIER.World;
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly motion: HorseMotionState;

  private pitchTilt = 0;
  private gaitPhase = 0;
  private grounded = true;
  private jumpCooldown = 0;
  private rearTimer = 0;
  private rearCounter = 0;
  private petLookX: number | null = null;
  private petLookZ: number | null = null;
  private petEating = false;
  private readonly idleBehavior: HorseIdleBehaviorState;
  private waterDepth = 0;
  private waterKind: WaterKind = 'none';

  constructor(
    physics: PhysicsWorld,
    id: string,
    nameFa: string,
    nameEn: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    variant = 'darkbay',
    seed = 7
  ) {
    this.physicsWorld = physics.world;
    this.id = id;
    this.variant = variant;
    this.seed = seed;
    this.nameFa = nameFa;
    this.nameEn = nameEn;
    this.x = x;
    this.z = z;
    this.y = Math.max(y, sampleTerrainHeight(x, z));
    this.motion = { forwardSpeed: 0, yaw, bankTilt: 0, stamina: 100, exhausted: false };
    this.idleBehavior = new HorseIdleBehaviorState(seed);

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(this.x, this.y + 0.02, this.z)
      .setLinearDamping(0.2)
      .setAngularDamping(1.0)
      .lockRotations()
      .setCcdEnabled(true);

    this.body = physics.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.capsule(0.45, 0.52)
      .setTranslation(0, 0.97, 0)
      .setDensity(360)
      .setFriction(0.0)
      .setRestitution(0.0);
    this.collider = physics.world.createCollider(colDesc, this.body);
  }

  public get yaw(): number {
    return this.motion.yaw;
  }

  public placeAt(x: number, z: number, yaw: number): void {
    if (this.sheltered) {
      this.sheltered = false;
      this.collider.setEnabled(true);
      this.body.setGravityScale(1, true);
    }
    const gy = sampleWorldGroundHeight(x, z);
    this.motion.yaw = yaw;
    this.motion.forwardSpeed = 0;
    this.motion.bankTilt = 0;
    this.pitchTilt = 0;
    this.x = x;
    this.y = gy + 0.05;
    this.z = z;
    this.body.setTranslation({ x, y: gy + 0.05, z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.wakeUp();
  }

  public triggerRear(): boolean {
    if (!this.occupied || !this.grounded || this.rearTimer > 0) return false;
    this.rearTimer = 1.85;
    this.rearCounter++;
    return true;
  }

  public isBusyForCarrot(force = false): boolean {
    return this.occupied || this.rearTimer > 0 || this.idleBehavior.isBusyForCarrot(force);
  }

  public seekCarrot(x: number, z: number, force = false): boolean {
    return !this.occupied && this.rearTimer <= 0 && this.idleBehavior.seekCarrot(x, z, force);
  }

  public updateCarrotTarget(x: number, z: number): void {
    this.idleBehavior.updateCarrotTarget(x, z);
  }

  public consumeCarrotDone(): boolean {
    return this.idleBehavior.consumeCarrotDone();
  }

  public cancelCarrot(): void {
    this.idleBehavior.cancelCarrot();
  }

  public getCarrotState(): { readonly stage: HorseSnapshot['carrotStage']; readonly progress: number } {
    return { stage: this.idleBehavior.carrotStage, progress: this.idleBehavior.carrotBiteProgress };
  }

  public setPetVisitor(x: number | null, z: number | null, eating = false): void {
    this.petLookX = x;
    this.petLookZ = z;
    this.petEating = eating;
  }
  public hasPetVisitor(): boolean {
    return this.petLookX !== null;
  }

  public setSheltered(sheltered: boolean, x = this.x, z = this.z, yaw = this.motion.yaw): void {
    if (this.sheltered === sheltered && !sheltered) return;
    this.sheltered = sheltered;
    this.idleBehavior.cancelAll();
    this.motion.forwardSpeed = 0;
    this.motion.bankTilt = 0;
    this.pitchTilt = 0;
    this.motion.yaw = yaw;
    const gy = sampleWorldGroundHeight(x, z);
    this.x = x;
    this.y = gy + 0.02;
    this.z = z;
    this.collider.setEnabled(!sheltered);
    this.body.setGravityScale(sheltered ? 0 : 1, !sheltered);
    this.body.setTranslation({ x, y: this.y, z }, !sheltered);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, !sheltered);
    if (sheltered) this.body.sleep();
    else this.body.wakeUp();
  }

  public kickstartRoam(): void {
    this.idleBehavior.kickstartRoam();
  }

  public recoverUpright(): void {
    const p = this.body.translation();
    const gy = sampleTerrainHeight(p.x, p.z);
    this.body.setTranslation({ x: p.x, y: Math.max(p.y + 0.5, gy + 0.1), z: p.z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.motion.forwardSpeed = 0;
    this.rearTimer = 0;
  }

  public tick(input: HorseInput, dt: number, shelterTarget?: { readonly x: number; readonly z: number } | null): void {
    if (this.sheltered) return;
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    const cfg = this.handling;
    const pos = this.body.translation();
    const vel = this.body.linvel();

    const ray = new RAPIER.Ray({ x: pos.x, y: pos.y + 0.65, z: pos.z }, { x: 0, y: -1, z: 0 });
    const hit = this.physicsWorld.castRay(ray, 1.15, true, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, this.collider);
    const terrainY = sampleWorldGroundHeight(pos.x, pos.z, pos.y);
    const groundY = hit ? Math.max(terrainY, pos.y + 0.65 - hit.timeOfImpact) : terrainY;
    const distToGround = pos.y - groundY;
    const rawGrounded = distToGround <= 0.24 && vel.y <= 1.5;
    const waterState = stepHorseWater(this.body, pos, vel, groundY, rawGrounded, vel.y, dt);
    this.waterDepth = waterState.depth;
    this.waterKind = waterState.kind;
    this.grounded = waterState.grounded;

    if (!this.occupied) {
      this.rearTimer = 0;
      this.motion.bankTilt *= Math.pow(0.05, dt);
      this.motion.stamina = Math.min(100, this.motion.stamina + cfg.staminaRegenIdle * dt);
      if (this.motion.stamina >= 22) this.motion.exhausted = false;
      if (shelterTarget) {
        this.idleBehavior.cancelAll();
        this.body.wakeUp();
        const wantYaw = Math.atan2(shelterTarget.x - pos.x, shelterTarget.z - pos.z);
        this.motion.yaw = lerpAngle(this.motion.yaw, wantYaw, Math.min(1, dt * 5.0));
        this.motion.forwardSpeed += (2.65 - this.motion.forwardSpeed) * Math.min(1, dt * 5.0);
        this.body.setLinvel({ x: Math.sin(this.motion.yaw) * this.motion.forwardSpeed, y: waterState.vy, z: Math.cos(this.motion.yaw) * this.motion.forwardSpeed }, true);
        if (this.grounded) this.gaitPhase += (2.4 + Math.abs(this.motion.forwardSpeed) * 0.65) * dt;
      } else {
        this.idleBehavior.tickBiology(this.grounded, Math.abs(this.motion.forwardSpeed) >= 0.35, dt);
        this.idleBehavior.tick(this.body, this.motion, pos, vel, this.grounded, dt, (step) => { this.gaitPhase += step; });
        if (waterState.swimming) {
          const curV = this.body.linvel();
          this.body.setLinvel({ x: curV.x * waterState.dragMul, y: waterState.vy, z: curV.z * waterState.dragMul }, true);
        }
      }
      this.resolveStableAndSync();
      return;
    }

    this.idleBehavior.cancelAll();
    this.idleBehavior.tickBiology(this.grounded, true, dt);
    this.body.wakeUp();
    if (this.rearTimer > 0) {
      this.rearTimer = Math.max(0, this.rearTimer - dt);
      this.motion.forwardSpeed *= Math.max(0, 1 - dt * 11);
      this.motion.bankTilt *= Math.max(0, 1 - dt * 10);
    } else {
      stepHorseMotion(this.motion, input, cfg, this.grounded, dt);
    }

    let vy = waterState.vy;
    let jumped = false;
    if (waterState.swimming) {
      if (input.jump) vy = Math.max(vy, 2.2);
    } else if (input.jump && this.grounded && this.jumpCooldown <= 0 && this.rearTimer <= 0) {
      vy = cfg.jumpSpeedMs;
      this.grounded = false;
      this.jumpCooldown = 0.32;
      jumped = true;
    } else if (!this.grounded) {
      vy -= 5.2 * dt;
    } else if (distToGround > 0.01) {
      vy = Math.min(vy, -2.2);
    }

    const fx = Math.sin(this.motion.yaw);
    const fz = Math.cos(this.motion.yaw);
    const moveSpd = this.motion.forwardSpeed * waterState.dragMul;
    this.body.setLinvel({ x: fx * moveSpd, y: vy, z: fz * moveSpd }, true);

    const hFront = sampleTerrainHeight(pos.x + fx * 0.9, pos.z + fz * 0.9);
    const hBack = sampleTerrainHeight(pos.x - fx * 0.9, pos.z - fz * 0.9);
    const rearLift = this.rearTimer > 0 ? Math.sin(Math.PI * (1 - this.rearTimer / 1.85)) * 0.56 : 0;
    const targetPitch = this.grounded ? -Math.atan2(hFront - hBack, 1.8) - rearLift : -clamp(vy * 0.028, -0.16, 0.2);
    this.pitchTilt += (targetPitch - this.pitchTilt) * Math.min(1, dt * 9);

    if (this.grounded && Math.abs(this.motion.forwardSpeed) > 0.25 && !jumped) {
      const strideFreq = 2.4 + Math.abs(this.motion.forwardSpeed) * 0.65;
      this.gaitPhase += strideFreq * dt;
    }

    this.resolveStableAndSync();
  }

  private resolveStableAndSync(): void {
    const p = this.body.translation();
    const sb = STABLE_PADDOCK_BOUNDS;
    if (p.x >= sb.minX - 1.5 && p.x <= sb.maxX + 1.6 && p.z >= sb.minZ - 1.5 && p.z <= sb.maxZ + 1.5) {
      const hull = pushOutStableHorseHull(p.x, p.y, p.z, this.motion.yaw, 0.6, 0.76, 0.7, false);
      if (Math.abs(hull.x - p.x) > 0.001 || Math.abs(hull.z - p.z) > 0.001) {
        const v = this.body.linvel();
        this.body.setTranslation({ x: hull.x, y: p.y, z: hull.z }, true);
        this.body.setLinvel({ x: v.x * 0.4, y: v.y, z: v.z * 0.4 }, true);
      }
    }
    this.syncBounds(this.body.translation());
  }
  private syncBounds(pos: { x: number; y: number; z: number }): void {
    const limit = WORLD_CONFIG.worldHalfSize - 10;
    if (Math.abs(pos.x) > limit || Math.abs(pos.z) > limit) {
      const cx = clamp(pos.x, -limit, limit);
      const cz = clamp(pos.z, -limit, limit);
      this.body.setTranslation({ x: cx, y: pos.y, z: cz }, true);
      this.x = cx;
      this.y = pos.y;
      this.z = cz;
      return;
    }
    this.x = pos.x;
    this.y = pos.y;
    this.z = pos.z;
  }

  public getSnapshot(): HorseSnapshot {
    const p = this.body.translation();
    return {
      id: this.id,
      variant: this.variant,
      seed: this.seed,
      nameFa: this.nameFa,
      nameEn: this.nameEn,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: this.motion.yaw,
      pitchTilt: this.pitchTilt,
      bankTilt: this.motion.bankTilt,
      speedMs: this.motion.forwardSpeed,
      kmh: Math.round(Math.abs(this.motion.forwardSpeed) * 3.6),
      gait: classifyHorseGait(this.motion.forwardSpeed),
      gaitPhase: this.gaitPhase,
      grounded: this.grounded,
      stamina: Math.round(this.motion.stamina),
      occupied: this.occupied,
      rearTimer: this.rearTimer,
      rearCounter: this.rearCounter,
      eating: this.idleBehavior.eatTimer > 0 || this.petEating,
      postEatSnort: this.idleBehavior.postEatTimer > 0,
      carrotStage: this.idleBehavior.carrotStage !== 'none' ? this.idleBehavior.carrotStage : this.petEating ? 'chewing' : 'none',
      carrotBiteProgress: this.idleBehavior.carrotBiteProgress,
      urinating: this.idleBehavior.urineTimer > 0,
      grazing: this.idleBehavior.grazeTimer > 0,
      poopCounter: this.idleBehavior.poopCounter,
      pooping: this.idleBehavior.poopTimer > 0,
      petLookX: this.petLookX,
      petLookZ: this.petLookZ,
      sheltered: this.sheltered,
      waterDepth: this.waterDepth,
      waterKind: this.waterKind
    };
  }
}