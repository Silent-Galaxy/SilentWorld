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

export function extractProceduralHorseSockets(attachments: unknown, fallback: MountSocketRefs): MountSocketRefs {
  const raw = attachments as Record<string, unknown> | undefined;
  const seat = raw?.seat instanceof THREE.Object3D ? raw.seat : raw?.back instanceof THREE.Object3D ? raw.back : fallback.seat;
  const stirrups = raw?.stirrups;
  let leftFootPeg = fallback.leftFootPeg;
  let rightFootPeg = fallback.rightFootPeg;
  if (Array.isArray(stirrups)) {
    if (stirrups[0] instanceof THREE.Object3D) leftFootPeg = stirrups[0];
    if (stirrups[1] instanceof THREE.Object3D) rightFootPeg = stirrups[1];
  } else if (stirrups && typeof stirrups === 'object') {
    const rec = stirrups as Record<string, unknown>;
    if (rec.left instanceof THREE.Object3D) leftFootPeg = rec.left;
    if (rec.right instanceof THREE.Object3D) rightFootPeg = rec.right;
  }
  return { seat, barrelHalfWidth: 0.34, leftFootPeg, rightFootPeg };
}

export function animateSculptedHorse(rig: HorseRig, next: HorseSnapshot, idleClock: number, dt: number): void {
  const rate = 14;
  const absSpd = Math.abs(next.speedMs);
  if (absSpd < 0.35) {
    rig.torso.position.y = damp(rig.torso.position.y, 1.18 + Math.sin(idleClock * 2.1) * 0.008, rate, dt);
    rig.neck.rotation.x = damp(rig.neck.rotation.x, Math.sin(idleClock * 1.2) * 0.055, rate, dt);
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