import * as THREE from 'three';
import { damp } from '../../core/MathUtils.ts';
import type { HorseSnapshot } from '../../model/entities/horse/HorseModel.ts';
import type { HorseLegRig, HorseRig } from './HorseSculptBuilder.ts';
import type { MountSocketRefs } from './RigSockets.ts';

function evalEquineLeg(
  phase: number,
  amp: number,
  kneeBend: number,
  isHind: boolean,
  reverse: boolean
): { upperX: number; lowerX: number } {
  const tau = Math.PI * 2;
  const p = (((reverse ? -phase : phase) % tau) + tau) % tau;
  const u = p / tau;
  const stanceFrac = 0.56;
  const s = u < stanceFrac ? u / stanceFrac : 0;
  const w = u >= stanceFrac ? (u - stanceFrac) / (1 - stanceFrac) : 0;
  const upperX = u < stanceFrac ? (-0.9 + s * 1.85) * amp : (0.95 - w * w * (3 - 2 * w) * 1.85) * amp;
  const lift = u < stanceFrac ? Math.sin(s * Math.PI) * 0.14 : Math.sin(Math.pow(w, 0.85) * Math.PI);
  return { upperX, lowerX: isHind ? -lift * kneeBend * 0.72 : lift * kneeBend };
}

function applyLegPose(leg: HorseLegRig, pose: { upperX: number; lowerX: number }, rate: number, dt: number): void {
  leg.upper.rotation.x = damp(leg.upper.rotation.x, pose.upperX, rate, dt);
  leg.lower.rotation.x = damp(leg.lower.rotation.x, pose.lowerX, rate, dt);
}

export interface ProceduralHorseSocketRig {
  readonly sockets: MountSocketRefs;
  update(steerBias: number, gallopMix: number, jumpMix: number, highSpeedJump: number, rearMix: number): void;
}

export function readProceduralMouthPose(
  attachments: Record<string, THREE.Object3D | undefined>,
  posOut: THREE.Vector3,
  quatOut: THREE.Quaternion
): boolean {
  const m = attachments.mouth ?? attachments.head;
  if (!m) return false;
  m.getWorldPosition(posOut);
  m.getWorldQuaternion(quatOut);
  return true;
}

export function createProceduralHorseSockets(
  attachments: Record<string, THREE.Object3D | undefined>,
  fallback: MountSocketRefs
): ProceduralHorseSocketRig {
  const back = attachments.back;
  const stirrupL = attachments.stirrupL;
  const stirrupR = attachments.stirrupR;

  const seatSocket = new THREE.Object3D();
  seatSocket.name = 'socket_bareback_seat';
  seatSocket.position.set(0, -0.008, -0.02);

  const leftGrip = new THREE.Object3D();
  leftGrip.name = 'socket_mane_grip_l';
  leftGrip.position.set(0.11, 0.18, 0.34);

  const rightGrip = new THREE.Object3D();
  rightGrip.name = 'socket_mane_grip_r';
  rightGrip.position.set(-0.11, 0.18, 0.34);

  if (back) back.add(seatSocket, leftGrip, rightGrip);

  const leftFootPeg = new THREE.Object3D();
  leftFootPeg.position.set(0.045, -0.02, -0.02);
  if (stirrupL) stirrupL.add(leftFootPeg);

  const rightFootPeg = new THREE.Object3D();
  rightFootPeg.position.set(-0.045, -0.02, -0.02);
  if (stirrupR) stirrupR.add(rightFootPeg);

  return {
    sockets: {
      seat: back ? seatSocket : fallback.seat,
      barrelHalfWidth: 0.31,
      leftFootPeg: stirrupL ? leftFootPeg : fallback.leftFootPeg,
      rightFootPeg: stirrupR ? rightFootPeg : fallback.rightFootPeg,
      leftGrip: back ? leftGrip : fallback.leftGrip,
      rightGrip: back ? rightGrip : fallback.rightGrip
    },
    update(steerBias: number, gallopMix: number, jumpMix: number, highSpeedJump: number, rearMix: number): void {
      if (!back) return;
      const pull = Math.max(-0.06, Math.min(0.06, steerBias * 0.24));
      const fwd = gallopMix * 0.06 + jumpMix * (0.08 + highSpeedJump * 0.08) + rearMix * 0.06;
      const drop = gallopMix * 0.02 + rearMix * 0.02;
      seatSocket.position.set(0, -0.008 + jumpMix * (0.04 + highSpeedJump * 0.04) - rearMix * 0.015, -0.02 + rearMix * 0.05);
      leftGrip.position.set(0.11 + pull * 0.25, 0.18 - drop, 0.34 + fwd - Math.max(0, -pull));
      rightGrip.position.set(-0.11 + pull * 0.25, 0.18 - drop, 0.34 + fwd - Math.max(0, pull));
      const fUp = gallopMix * 0.05 + jumpMix * (0.1 + highSpeedJump * 0.07) + rearMix * 0.04;
      const fBack = -0.02 - gallopMix * 0.04 - jumpMix * (0.1 + highSpeedJump * 0.07);
      leftFootPeg.position.set(0.045, -0.02 + fUp, fBack);
      rightFootPeg.position.set(-0.045, -0.02 + fUp, fBack);
    }
  };
}

export function animateSculptedHorse(rig: HorseRig, next: HorseSnapshot, idleClock: number, dt: number): void {
  const rate = 14;
  if (next.rearTimer > 0) {
    const r = Math.sin(Math.PI * (1 - next.rearTimer / 1.85));
    rig.torso.position.y = damp(rig.torso.position.y, 1.18 + r * 0.22, rate, dt);
    rig.neck.rotation.x = damp(rig.neck.rotation.x, r * 0.3, rate, dt);
    applyLegPose(rig.frontLeft, { upperX: -1.05 * r, lowerX: 0.9 * r }, rate, dt);
    applyLegPose(rig.frontRight, { upperX: -0.85 * r, lowerX: 0.85 * r }, rate, dt);
    applyLegPose(rig.backLeft, { upperX: 0.3 * r, lowerX: -0.35 * r }, rate, dt);
    applyLegPose(rig.backRight, { upperX: 0.3 * r, lowerX: -0.35 * r }, rate, dt);
    return;
  }
  if (next.eating) {
    rig.torso.position.y = damp(rig.torso.position.y, 1.18, rate, dt);
    rig.neck.rotation.x = damp(rig.neck.rotation.x, 0.28 + Math.sin(idleClock * 11.0) * 0.08, rate, dt);
    rig.neck.rotation.y = damp(rig.neck.rotation.y, Math.sin(idleClock * 2.4) * 0.05, rate, dt);
    return;
  }
  if (next.postEatSnort) {
    rig.torso.position.y = damp(rig.torso.position.y, 1.18, rate, dt);
    rig.neck.rotation.x = damp(rig.neck.rotation.x, -0.14 + Math.sin(idleClock * 14.0) * 0.11, rate, dt);
    rig.neck.rotation.y = damp(rig.neck.rotation.y, Math.sin(idleClock * 8.5) * 0.14, rate, dt);
    return;
  }
  if (next.grazing) {
    rig.torso.position.y = damp(rig.torso.position.y, 1.16, rate, dt);
    rig.neck.rotation.x = damp(rig.neck.rotation.x, 0.72 + Math.sin(idleClock * 9.0) * 0.06, rate, dt);
    rig.neck.rotation.y = damp(rig.neck.rotation.y, Math.sin(idleClock * 1.8) * 0.12, rate, dt);
    return;
  }
  if (next.urinating) {
    rig.torso.position.y = damp(rig.torso.position.y, 1.13, rate, dt);
    rig.tail.rotation.x = damp(rig.tail.rotation.x, -0.45, rate, dt);
    applyLegPose(rig.backLeft, { upperX: 0.14, lowerX: -0.1 }, rate, dt);
    applyLegPose(rig.backRight, { upperX: 0.14, lowerX: -0.1 }, rate, dt);
    return;
  }
  rig.tail.rotation.x = damp(rig.tail.rotation.x, next.pooping ? -0.52 : 0, rate, dt);
  const absSpd = Math.abs(next.speedMs);
  if (absSpd < 0.35) {
    rig.torso.position.y = damp(rig.torso.position.y, 1.18 + Math.sin(idleClock * 2.1) * 0.008, rate, dt);
    const lookTurn = next.petLookX !== null && next.petLookZ !== null
      ? Math.max(-0.45, Math.min(0.45, Math.atan2(next.petLookX - next.x, next.petLookZ - next.z) - next.yaw))
      : 0;
    rig.neck.rotation.x = damp(rig.neck.rotation.x, Math.sin(idleClock * 1.2) * 0.055, rate, dt);
    rig.neck.rotation.y = damp(rig.neck.rotation.y, lookTurn, rate, dt);
    const rest = { upperX: 0, lowerX: 0 };
    applyLegPose(rig.frontLeft, rest, rate, dt);
    applyLegPose(rig.frontRight, rest, rate, dt);
    applyLegPose(rig.backLeft, rest, rate, dt);
    applyLegPose(rig.backRight, rest, rate, dt);
    return;
  }
  const p = next.gaitPhase;
  const amp = next.gait === 'gallop' ? 0.76 : next.gait === 'trot' ? 0.5 : 0.34;
  const knee = next.gait === 'gallop' ? 1.0 : next.gait === 'trot' ? 0.78 : 0.55;
  const q = next.gait === 'walk' ? Math.PI * 0.5 : Math.PI;
  applyLegPose(rig.frontLeft, evalEquineLeg(p, amp, knee, false, next.gait === 'reverse'), rate, dt);
  applyLegPose(rig.backRight, evalEquineLeg(p - q, amp, knee * 0.9, true, next.gait === 'reverse'), rate, dt);
  applyLegPose(rig.frontRight, evalEquineLeg(p - q * 2, amp, knee, false, next.gait === 'reverse'), rate, dt);
  applyLegPose(rig.backLeft, evalEquineLeg(p - q * 3, amp, knee * 0.9, true, next.gait === 'reverse'), rate, dt);
  rig.torso.position.y = damp(rig.torso.position.y, 1.18 + Math.abs(Math.sin(p)) * 0.03, rate, dt);
}