import RAPIER from '@dimforge/rapier3d-compat';
import { SafeRunner } from '../../../core/SafeRunner.ts';
import type { PhysicsWorld } from '../../physics/PhysicsWorld.ts';
import { sampleTerrain, sampleTerrainHeight } from '../../world/TerrainSampler.ts';
import { IRANIAN_CAR_PRESETS } from './IranianCarPresets.ts';
import { EngineSubsystem } from './subsystems/EngineSubsystem.ts';
import { TireWearSubsystem } from './subsystems/TireWearSubsystem.ts';
import { createDefaultHandling, type VehicleHandlingConfig } from './VehicleHandling.ts';
import {
  computeCarSteer,
  createVehiclePhysicsRig,
  createWheelTelemetryBuffer,
  writeWheelTelemetry
} from './VehiclePhysicsSetup.ts';
import {
  applyVehicleHandlingToController,
  applyVehicleStabilityAndAssist,
  computeVehicleKinematics,
  fillQuatBasis
} from './VehicleStability.ts';
import type { CarPresetId, VehicleInput, VehicleRuntime, VehicleSnapshot } from './VehicleTypes.ts';

export class VehicleModel {
  public readonly id: string;
  public x: number;
  public y: number;
  public z: number;
  public yaw: number;

  private readonly physicsWorld: RAPIER.World;
  private readonly body: RAPIER.RigidBody;
  private readonly controller: RAPIER.DynamicRayCastVehicleController;
  private readonly runner = new SafeRunner<VehicleRuntime>();
  private readonly runtime: VehicleRuntime;
  private readonly wheelSlots = createWheelTelemetryBuffer();

  constructor(
    physics: PhysicsWorld,
    id: string,
    presetId: CarPresetId,
    x: number,
    z: number,
    yaw: number
  ) {
    this.id = id;
    this.physicsWorld = physics.world;
    this.x = x;
    this.z = z;
    this.y = sampleTerrainHeight(x, z) + 0.85;
    this.yaw = yaw;

    const spec = IRANIAN_CAR_PRESETS[presetId];
    const handling = createDefaultHandling(spec);
    const rig = createVehiclePhysicsRig(physics, spec, this.x, this.y, this.z, yaw, handling);
    this.body = rig.body;
    this.controller = rig.controller;
    const mass = rig.mass;

    this.runtime = {
      spec,
      mass,
      handling,
      throttlePct: 0,
      smoothThrottle: 0,
      brakePct: 0,
      steerDeg: 0,
      speedMs: 0,
      forwardSpeedMs: 0,
      lateralSpeedMs: 0,
      groundedWheels: 4,
      engineForce: 0,
      frontBrakeForce: 0,
      rearBrakeForce: 0,
      brakeForceNorm: 0,
      reverseHoldTimer: 0,
      steerAngle: 0,
      gear: 'N',
      rpm: 900,
      headlightsOn: true,
      braking: false,
      reversing: false,
      tireHealth: 100,
      gripFactor: 1,
      surfaceGrip: 1,
      input: { throttle: 0, steer: 0, handbrake: false }
    };

    this.runner.register(new EngineSubsystem());
    this.runner.register(new TireWearSubsystem());
  }

  public toggleHeadlights(): boolean {
    this.runtime.headlightsOn = !this.runtime.headlightsOn;
    return this.runtime.headlightsOn;
  }

  public dispose(): void {
    this.physicsWorld.removeVehicleController(this.controller);
    this.physicsWorld.removeRigidBody(this.body);
  }

  public getHandling(): VehicleHandlingConfig {
    return { ...this.runtime.handling };
  }

  public updateHandling(patch: Partial<VehicleHandlingConfig>): void {
    this.runtime.handling = { ...this.runtime.handling, ...patch };
    applyVehicleHandlingToController(
      this.controller,
      this.runtime.handling,
      this.runtime.gripFactor,
      this.runtime.input.handbrake
    );
  }

  public resetHandling(): VehicleHandlingConfig {
    const def = createDefaultHandling(this.runtime.spec);
    this.updateHandling(def);
    return def;
  }

  public recoverUpright(): void {
    const p = this.body.translation();
    const groundY = sampleTerrainHeight(p.x, p.z);
    this.body.setTranslation({ x: p.x, y: Math.max(p.y + 0.9, groundY + 0.9), z: p.z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(this.yaw * 0.5), z: 0, w: Math.cos(this.yaw * 0.5) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  public getLinearVelocity(): { readonly x: number; readonly z: number } {
    const v = this.body.linvel();
    return { x: v.x, z: v.z };
  }

  public tick(input: VehicleInput, dt: number): void {
    this.runtime.input = input;
    computeVehicleKinematics(this.body, this.controller, this.runtime);

    const h = this.runtime.handling;
    const surf = sampleTerrain(this.x, this.z).surface;
    this.runtime.surfaceGrip = surf === 'mud' ? 0.78 : surf === 'sand' ? 0.85 : surf === 'grass' ? 0.92 : 1.0;
    const steerRes = computeCarSteer(input.steer, this.runtime.forwardSpeedMs, this.runtime.steerAngle, h, dt);
    this.runtime.steerAngle = steerRes.steerAngle;
    this.runtime.steerDeg = steerRes.steerDeg;

    this.runner.tickAll(this.runtime, dt);

    const wake =
      Math.abs(input.throttle) > 0.05 ||
      Math.abs(input.steer) > 0.05 ||
      Math.abs(this.runtime.forwardSpeedMs) > 0.15 ||
      Math.abs(this.runtime.lateralSpeedMs) > 0.15;
    if (wake) this.body.wakeUp();

    this.controller.setWheelSteering(0, this.runtime.steerAngle);
    this.controller.setWheelSteering(1, this.runtime.steerAngle);
    for (let i = 0; i < 4; i++) {
      const isRear = i >= 2;
      this.controller.setWheelEngineForce(i, isRear ? this.runtime.engineForce : this.runtime.engineForce * h.awdBias);
      this.controller.setWheelBrake(i, isRear ? this.runtime.rearBrakeForce : this.runtime.frontBrakeForce);
    }
    applyVehicleHandlingToController(this.controller, h, this.runtime.gripFactor * this.runtime.surfaceGrip, input.handbrake);

    this.controller.updateVehicle(dt, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC);
    applyVehicleStabilityAndAssist(this.body, this.controller, this.runtime, dt);
    this.syncTransformFromPhysics();
  }

  private syncTransformFromPhysics(): void {
    const p = this.body.translation();
    const r = this.body.rotation();
    this.x = p.x;
    this.y = p.y;
    this.z = p.z;
    const b = fillQuatBasis(r);
    this.yaw = Math.atan2(b.fx, b.fz);
  }

  public getSnapshot(): VehicleSnapshot {
    const p = this.body.translation();
    const q = this.body.rotation();
    const r = this.runtime;
    return {
      id: this.id, presetId: r.spec.presetId, nameFa: r.spec.nameFa, nameEn: r.spec.nameEn,
      x: p.x, y: p.y, z: p.z, qx: q.x, qy: q.y, qz: q.z, qw: q.w, yaw: this.yaw,
      speedMs: r.speedMs, kmh: Math.round(Math.abs(r.speedMs) * 3.6),
      gear: r.gear, rpm: r.rpm, throttlePct: r.throttlePct, brakePct: r.brakePct,
      steerDeg: r.steerDeg, handbrake: r.input.handbrake,
      headlightsOn: r.headlightsOn, braking: r.braking,
      reversing: r.reversing, tireHealth: Math.round(r.tireHealth),
      handling: r.handling, wheels: (writeWheelTelemetry(this.controller, this.wheelSlots), this.wheelSlots)
    };
  }
}