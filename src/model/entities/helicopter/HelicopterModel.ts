import { clamp } from '../../../core/MathUtils.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import type { PhysicsWorld } from '../../physics/PhysicsWorld.ts';
import { sampleWorldGroundHeight } from '../../world/data/MilitaryBaseLayout.ts';
import { WORLD_CONFIG } from '../../world/WorldConfig.ts';

const HELI_THIN_AIR_START = 740;
const HELI_MAX_ALTITUDE = 880;

export interface HeliInput {
  readonly forward: number;
  readonly yawInput: number;
  readonly collective: number;
  readonly boost: boolean;
}

export interface HelicopterSnapshot {
  readonly id: string;
  readonly nameFa: string;
  readonly nameEn: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly qx: number;
  readonly qy: number;
  readonly qz: number;
  readonly qw: number;
  readonly yaw: number;
  readonly rotorAngle: number;
  readonly rotorRpm: number;
  readonly speedMs: number;
  readonly altitude: number;
  readonly lightsOn: boolean;
  readonly occupied: boolean;
}

export class HelicopterModel {
  public readonly id: string;
  public x: number;
  public y: number;
  public z: number;
  public yaw: number;
  public occupied = false;
  public lightsOn = true;

  private readonly body: RAPIER.RigidBody;
  private rotorAngle = 0;
  private rotorRpm = 0;
  private pitchTilt = 0;
  private rollTilt = 0;

  constructor(physics: PhysicsWorld, id: string, x: number, z: number, yaw: number, y?: number) {
    this.id = id;
    this.x = x;
    this.z = z;
    this.y = y ?? sampleWorldGroundHeight(x, z) + 0.12;
    this.yaw = yaw;

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(this.x, this.y, this.z)
      .setRotation({ x: 0, y: Math.sin(yaw * 0.5), z: 0, w: Math.cos(yaw * 0.5) })
      .setLinearDamping(0.85)
      .setAngularDamping(3.5);

    this.body = physics.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(1.15, 0.95, 2.45)
      .setTranslation(0, 0.95, 0)
      .setDensity(1.5)
      .setFriction(0.85);
    physics.world.createCollider(colDesc, this.body);
  }

  public toggleLights(): boolean {
    this.lightsOn = !this.lightsOn;
    return this.lightsOn;
  }

  public getLinearVelocity(): { readonly x: number; readonly z: number } {
    const v = this.body.linvel();
    return { x: v.x, z: v.z };
  }

  public tick(input: HeliInput, dt: number): void {
    const targetRpm = this.occupied ? 1 : 0;
    const spoolRate = this.occupied ? 2.4 : 0.75;
    this.rotorRpm += (targetRpm - this.rotorRpm) * Math.min(1, dt * spoolRate);
    this.rotorAngle += this.rotorRpm * 32 * dt;

    const pos = this.body.translation();
    const vel = this.body.linvel();
    const mass = this.body.mass();

    if (this.occupied && this.rotorRpm > 0.32) {
      this.body.wakeUp();
      const boost = input.boost ? 2.0 : 1;
      const airDensity = clamp(1 - Math.max(0, pos.y - HELI_THIN_AIR_START) / (HELI_MAX_ALTITUDE - HELI_THIN_AIR_START), 0.08, 1);
      const hoverLift = mass * 9.81;
      const climbInput = input.collective > 0 ? input.collective * airDensity : input.collective;
      const hoverDamp = Math.abs(input.collective) < 0.05 ? -vel.y * mass * 1.45 : 0;
      const totalLift = Math.max(0, hoverLift * 0.99 + climbInput * mass * 21 * boost + hoverDamp);

      this.yaw -= input.yawInput * 1.55 * dt;
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const fwdThrust = input.forward * mass * 32 * boost;

      this.body.applyImpulse(
        { x: fx * fwdThrust * dt, y: totalLift * dt, z: fz * fwdThrust * dt },
        true
      );

      this.pitchTilt += (-input.forward * 0.22 - this.pitchTilt) * Math.min(1, dt * 5.5);
      this.rollTilt += (-input.yawInput * 0.24 - this.rollTilt) * Math.min(1, dt * 5.5);

      const q = eulerYXZToQuat(this.pitchTilt, this.yaw, this.rollTilt);
      this.body.setRotation(q, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    } else {
      const groundH = sampleWorldGroundHeight(pos.x, pos.z, pos.y);
      if (pos.y > groundH + 0.45) {
        this.body.wakeUp();
        if (this.rotorRpm > 0.15) {
          const residualLift = mass * 9.81 * 0.35 * this.rotorRpm * this.rotorRpm;
          this.body.applyImpulse({ x: 0, y: residualLift * dt, z: 0 }, true);
        }
      } else {
        this.pitchTilt *= Math.pow(0.1, dt);
        this.rollTilt *= Math.pow(0.1, dt);
      }
    }

    const limit = WORLD_CONFIG.worldHalfSize - 20;
    if (Math.abs(pos.x) > limit || Math.abs(pos.z) > limit || pos.y > HELI_MAX_ALTITUDE) {
      this.body.setTranslation(
        { x: clamp(pos.x, -limit, limit), y: Math.min(HELI_MAX_ALTITUDE, pos.y), z: clamp(pos.z, -limit, limit) },
        true
      );
      if (pos.y >= HELI_MAX_ALTITUDE && vel.y > 0) this.body.setLinvel({ x: vel.x, y: 0, z: vel.z }, true);
    }

    const latest = this.body.translation();
    this.x = latest.x;
    this.y = latest.y;
    this.z = latest.z;
  }

  public getSnapshot(): HelicopterSnapshot {
    const p = this.body.translation();
    const q = this.body.rotation();
    const v = this.body.linvel();
    return {
      id: this.id,
      nameFa: 'هلیکوپتر ارتش (هما ۲۱۴)',
      nameEn: 'Army Homa-214 Chopper',
      x: p.x, y: p.y, z: p.z, qx: q.x, qy: q.y, qz: q.z, qw: q.w,
      yaw: this.yaw, rotorAngle: this.rotorAngle, rotorRpm: this.rotorRpm,
      speedMs: Math.hypot(v.x, v.z), altitude: Math.max(0, Math.round(p.y)),
      lightsOn: this.lightsOn, occupied: this.occupied
    };
  }
}

function eulerYXZToQuat(x: number, y: number, z: number): { x: number; y: number; z: number; w: number } {
  const c1 = Math.cos(x / 2); const s1 = Math.sin(x / 2);
  const c2 = Math.cos(y / 2); const s2 = Math.sin(y / 2);
  const c3 = Math.cos(z / 2); const s3 = Math.sin(z / 2);
  return {
    x: s1 * c2 * c3 + c1 * s2 * s3,
    y: c1 * s2 * c3 - s1 * c2 * s3,
    z: c1 * c2 * s3 - s1 * s2 * c3,
    w: c1 * c2 * c3 + s1 * s2 * s3
  };
}