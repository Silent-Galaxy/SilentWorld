import RAPIER from '@dimforge/rapier3d-compat';
import type { PhysicsWorld } from '../../physics/PhysicsWorld.ts';
import type { VehicleHandlingConfig } from './VehicleHandling.ts';
import { configureVehicleWheels, REST_LENGTH } from './VehicleStability.ts';
import type { CarSpec } from './VehicleTypes.ts';

export interface MutableWheelTelemetry {
  suspensionLength: number;
  steering: number;
  rotation: number;
  inContact: boolean;
}

export interface VehiclePhysicsRig {
  readonly body: RAPIER.RigidBody;
  readonly controller: RAPIER.DynamicRayCastVehicleController;
  readonly mass: number;
}

export function createVehiclePhysicsRig(
  physics: PhysicsWorld,
  spec: CarSpec,
  x: number,
  y: number,
  z: number,
  yaw: number,
  handling: VehicleHandlingConfig
): VehiclePhysicsRig {
  const halfY = Math.sin(yaw * 0.5);
  const halfW = Math.cos(yaw * 0.5);

  const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(x, y, z)
    .setRotation({ x: 0, y: halfY, z: 0, w: halfW })
    .setLinearDamping(0.05)
    .setAngularDamping(0.45)
    .setCcdEnabled(true);

  const body = physics.world.createRigidBody(bodyDesc);
  physics.world.createCollider(
    RAPIER.ColliderDesc.cuboid(spec.width * 0.44, 0.24, spec.length * 0.44)
      .setTranslation(0, 0.36, 0)
      .setDensity(155)
      .setFriction(0.25)
      .setRestitution(0.04),
    body
  );
  // Keep weighted floor collider clear of full suspension compression to avoid terrain snagging.
  physics.world.createCollider(
    RAPIER.ColliderDesc.cuboid(spec.width * 0.39, 0.09, spec.length * 0.41)
      .setTranslation(0, -0.05, 0)
      .setDensity(840)
      .setFriction(0.32)
      .setRestitution(0.02),
    body
  );

  const mass = body.mass();
  const controller = physics.world.createVehicleController(body);
  configureVehicleWheels(controller, spec.width * 0.44, spec.length * 0.31, mass, handling);
  return { body, controller, mass };
}

export function computeCarSteer(
  steerInput: number,
  forwardSpeedMs: number,
  curSteerAngle: number,
  h: VehicleHandlingConfig,
  dt: number
): { readonly steerAngle: number; readonly steerDeg: number } {
  const speedRatio = Math.min(1, Math.abs(forwardSpeedMs) / 38);
  const loDeg = Math.min(h.minSteerDeg, h.maxSteerDeg);
  const hiDeg = Math.max(h.minSteerDeg, h.maxSteerDeg);
  const activeSteerDeg = hiDeg - (hiDeg - loDeg) * Math.pow(speedRatio, 0.72);
  const targetSteer = -steerInput * ((activeSteerDeg * Math.PI) / 180);
  const steerRate = Math.abs(steerInput) > 0.05 ? h.steerSpeed : h.steerSpeed * 1.8;
  const steerAngle = curSteerAngle + (targetSteer - curSteerAngle) * Math.min(1, dt * steerRate);
  return { steerAngle, steerDeg: Math.round((steerAngle * 180) / Math.PI) };
}

export function createWheelTelemetryBuffer(): MutableWheelTelemetry[] {
  return [
    { suspensionLength: REST_LENGTH, steering: 0, rotation: 0, inContact: true },
    { suspensionLength: REST_LENGTH, steering: 0, rotation: 0, inContact: true },
    { suspensionLength: REST_LENGTH, steering: 0, rotation: 0, inContact: true },
    { suspensionLength: REST_LENGTH, steering: 0, rotation: 0, inContact: true }
  ];
}

export function writeWheelTelemetry(
  controller: RAPIER.DynamicRayCastVehicleController,
  out: MutableWheelTelemetry[]
): void {
  for (let i = 0; i < 4; i++) {
    const w = out[i];
    w.suspensionLength = Math.min(0.55, Math.max(0.08, controller.wheelSuspensionLength(i) ?? REST_LENGTH));
    w.steering = controller.wheelSteering(i) ?? 0;
    w.rotation = controller.wheelRotation(i) ?? 0;
    w.inContact = controller.wheelIsInContact(i);
  }
}
