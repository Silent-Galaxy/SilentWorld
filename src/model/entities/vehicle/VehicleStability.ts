import type RAPIER from '@dimforge/rapier3d-compat';
import type { VehicleHandlingConfig } from './VehicleHandling.ts';
import type { VehicleRuntime } from './VehicleTypes.ts';

export const WHEEL_RADIUS = 0.34;
export const REST_LENGTH = 0.34;
const MAX_SUSPENSION_TRAVEL = 0.26;

export interface Basis3 {
  lx: number; ly: number; lz: number;
  ux: number; uy: number; uz: number;
  fx: number; fy: number; fz: number;
}

const BASIS_OUT: Basis3 = { lx: 1, ly: 0, lz: 0, ux: 0, uy: 1, uz: 0, fx: 0, fy: 0, fz: 1 };

export function fillQuatBasis(r: { x: number; y: number; z: number; w: number }): Readonly<Basis3> {
  BASIS_OUT.lx = 1 - 2 * (r.y * r.y + r.z * r.z);
  BASIS_OUT.ly = 2 * (r.x * r.y + r.w * r.z);
  BASIS_OUT.lz = 2 * (r.x * r.z - r.w * r.y);
  BASIS_OUT.ux = 2 * (r.x * r.y - r.w * r.z);
  BASIS_OUT.uy = 1 - 2 * (r.x * r.x + r.z * r.z);
  BASIS_OUT.uz = 2 * (r.y * r.z + r.w * r.x);
  BASIS_OUT.fx = 2 * (r.x * r.z + r.w * r.y);
  BASIS_OUT.fy = 2 * (r.y * r.z - r.w * r.x);
  BASIS_OUT.fz = 1 - 2 * (r.x * r.x + r.y * r.y);
  return BASIS_OUT;
}

export function configureVehicleWheels(
  controller: RAPIER.DynamicRayCastVehicleController,
  wx: number,
  wz: number,
  mass: number,
  handling: VehicleHandlingConfig
): void {
  controller.setIndexForwardAxis = 2;
  controller.indexUpAxis = 1;

  const dir = { x: 0, y: -1, z: 0 };
  const axle = { x: -1, y: 0, z: 0 };
  const points = [
    { x: wx, y: -0.02, z: wz },
    { x: -wx, y: -0.02, z: wz },
    { x: wx, y: -0.02, z: -wz },
    { x: -wx, y: -0.02, z: -wz }
  ];

  const weightPerWheel = (mass * 9.81) / 4;
  for (let i = 0; i < points.length; i++) {
    controller.addWheel(points[i], dir, axle, REST_LENGTH, WHEEL_RADIUS);
    controller.setWheelSuspensionCompression(i, 4.6);
    controller.setWheelSuspensionRelaxation(i, 5.8);
    controller.setWheelMaxSuspensionTravel(i, MAX_SUSPENSION_TRAVEL);
    controller.setWheelMaxSuspensionForce(i, weightPerWheel * 5.2);
  }
  applyVehicleHandlingToController(controller, handling, 1, false);
}

export function applyVehicleHandlingToController(
  controller: RAPIER.DynamicRayCastVehicleController,
  handling: VehicleHandlingConfig,
  gripFactor: number,
  handbrake: boolean
): void {
  const baseFrictionSlip = Math.max(5.5, 4.5 + handling.lateralGrip * 2.2);
  const frontSide = handling.lateralGrip * 0.56 * gripFactor;
  const rearSide = handbrake
    ? handling.lateralGrip * 0.34
    : handling.lateralGrip * 0.66 * gripFactor;

  for (let i = 0; i < 4; i++) {
    const isRear = i >= 2;
    controller.setWheelSuspensionStiffness(i, handling.suspensionStiffness);
    controller.setWheelFrictionSlip(i, isRear && handbrake ? 4.2 : baseFrictionSlip);
    controller.setWheelSideFrictionStiffness(i, isRear ? rearSide : frontSide);
  }
}

export function computeVehicleKinematics(
  body: RAPIER.RigidBody,
  controller: RAPIER.DynamicRayCastVehicleController,
  runtime: VehicleRuntime
): void {
  const v = body.linvel();
  const b = fillQuatBasis(body.rotation());
  runtime.forwardSpeedMs = v.x * b.fx + v.y * b.fy + v.z * b.fz;
  runtime.lateralSpeedMs = v.x * b.lx + v.y * b.ly + v.z * b.lz;
  runtime.speedMs = runtime.forwardSpeedMs;

  let grounded = 0;
  for (let i = 0; i < 4; i++) {
    if (controller.wheelIsInContact(i)) grounded++;
  }
  runtime.groundedWheels = grounded;
}

export function applyVehicleStabilityAndAssist(
  body: RAPIER.RigidBody,
  controller: RAPIER.DynamicRayCastVehicleController,
  runtime: VehicleRuntime,
  dt: number
): void {
  if (runtime.groundedWheels < 1) return;

  const v = body.linvel();
  const av = body.angvel();
  const m = runtime.mass;
  const h = runtime.handling;
  const { lx, ly, lz, ux, uy, uz, fx, fy, fz } = fillQuatBasis(body.rotation());

  // Anti-Roll Bar from left/right suspension travel delta
  const s0 = controller.wheelIsInContact(0) ? (controller.wheelSuspensionLength(0) ?? REST_LENGTH) : REST_LENGTH;
  const s1 = controller.wheelIsInContact(1) ? (controller.wheelSuspensionLength(1) ?? REST_LENGTH) : REST_LENGTH;
  const s2 = controller.wheelIsInContact(2) ? (controller.wheelSuspensionLength(2) ?? REST_LENGTH) : REST_LENGTH;
  const s3 = controller.wheelIsInContact(3) ? (controller.wheelSuspensionLength(3) ?? REST_LENGTH) : REST_LENGTH;
  const rollDiff = (s0 - s1) + (s2 - s3);
  const rollRate = av.x * fx + av.y * fy + av.z * fz;
  const pitchRate = av.x * lx + av.y * ly + av.z * lz;

  const contactRatio = runtime.groundedWheels / 4;
  const heightFactor = Math.max(1, runtime.spec.height / 1.42);
  const rollGuard = Math.abs(ly) > 0.24 ? -ly * 18 * m * dt : 0;
  const pitchGuard = Math.abs(fy) > 0.16 ? fy * 16 * m * dt : 0;
  const antiRollTorque = (-rollDiff * 26 * heightFactor - rollRate * 2.8 * heightFactor) * m * 0.25 * dt + rollGuard;
  let pitchTorque = -pitchRate * 3.1 * m * 0.25 * dt + pitchGuard;

  // Bounded ABS longitudinal braking (avoids Rapier 0.21 straight-line brake lock catapult).
  const spd = runtime.forwardSpeedMs;
  const absFwd = Math.abs(spd);
  if (runtime.brakeForceNorm > 0.001 && absFwd > 0.02) {
    const maxDecel = 11.8 * h.brakePower * runtime.gripFactor * runtime.surfaceGrip * contactRatio;
    const speedDrop = Math.min(absFwd, maxDecel * runtime.brakeForceNorm * dt);
    const brakeImp = Math.max(-m * 0.26, Math.min(m * 0.26, -Math.sign(spd) * speedDrop * m));
    body.applyImpulse({ x: fx * brakeImp, y: fy * brakeImp, z: fz * brakeImp }, false);
    pitchTorque += Math.max(-m * 0.05, Math.min(m * 0.05, Math.sign(spd) * speedDrop * m * 0.042));
  } else if (absFwd < 0.22 && Math.abs(runtime.input.throttle) < 0.05) {
    body.setLinvel({ x: v.x * 0.8, y: v.y, z: v.z * 0.8 }, false);
  }

  // Aerodynamic downforce
  const downforce = Math.min(m * 4.5, 0.34 * m * (spd * spd) / 1000) * dt;
  body.applyImpulse({ x: -ux * downforce, y: -uy * downforce, z: -uz * downforce }, false);

  // Hybrid lateral grip & controlled drift yaw-rate assist
  const latVel = v.x * lx + v.y * ly + v.z * lz;
  const maxLatDamp = runtime.input.handbrake
    ? 1.48 * runtime.surfaceGrip
    : (2.5 + h.lateralGrip * 1.45) * runtime.gripFactor * runtime.surfaceGrip;
  const latImpulse = Math.max(-m * 0.16, Math.min(m * 0.16, -latVel * m * maxLatDamp * contactRatio * dt));
  body.applyImpulse({ x: lx * latImpulse, y: ly * latImpulse, z: lz * latImpulse }, false);

  const yawRate = av.x * ux + av.y * uy + av.z * uz;
  let yawTorque = 0;
  if (Math.abs(runtime.input.steer) > 0.05 && absFwd > 1.2) {
    const wheelbase = Math.max(2.2, runtime.spec.length * 0.62);
    const slipScale = runtime.input.handbrake ? 1.15 : 0.95;
    const rawTargetYaw = (spd / wheelbase) * Math.tan(runtime.steerAngle) * slipScale;
    const maxYaw = runtime.input.handbrake ? 2.15 : 2.05;
    const targetYaw = Math.max(-maxYaw, Math.min(maxYaw, rawTargetYaw));
    yawTorque = (targetYaw - yawRate) * m * 0.62 * contactRatio * dt;
  } else {
    yawTorque = -yawRate * m * (runtime.input.handbrake ? 0.25 : 0.68) * dt;
  }

  body.applyTorqueImpulse(
    {
      x: fx * antiRollTorque + lx * pitchTorque + ux * yawTorque,
      y: fy * antiRollTorque + ly * pitchTorque + uy * yawTorque,
      z: fz * antiRollTorque + lz * pitchTorque + uz * yawTorque
    },
    false
  );
}