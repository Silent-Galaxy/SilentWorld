import { clamp, damp, smoothstep } from '../../core/MathUtils.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import type { SculptedExplorerRig } from './ExplorerSculptBuilder.ts';
import { applyFallbackAfkGrooming } from './ExplorerAfkEffects.ts';
import { applyFallbackSwimPose } from './ExplorerAirPosture.ts';

interface LegPose {
  readonly hipX: number;
  readonly kneeX: number;
  readonly footX: number;
}


// Asymmetric stance (58%) vs swing (42%) human gait with ankle heel-strike & toe push-off.
function solveLegCycle(phase: number, sprintMix: number, uphillLift: number): LegPose {
  const tau = Math.PI * 2;
  const p = ((phase % tau) + tau) % tau;
  const u = p / tau;
  const stanceFrac = 0.58 - sprintMix * 0.08;
  const reachFwd = 0.44 + sprintMix * 0.36;
  const reachBack = 0.38 + sprintMix * 0.34;

  let hipX: number;
  let kneeX: number;
  let worldFootPitch: number;

  if (u < stanceFrac) {
    const s = u / stanceFrac;
    const ease = s + 0.06 * Math.sin(s * Math.PI);
    hipX = reachFwd - (reachFwd + reachBack) * ease;
    const cushion = Math.sin(Math.min(1, s * 2.4) * Math.PI) * (0.14 + sprintMix * 0.14);
    kneeX = -0.05 - cushion;
    const heelRoll = (1 - smoothstep(0, 0.16, s)) * (0.24 + sprintMix * 0.1);
    const toePush = smoothstep(0.68, 1.0, s) * (0.48 + sprintMix * 0.25);
    worldFootPitch = heelRoll - toePush;
  } else {
    const w = (u - stanceFrac) / (1 - stanceFrac);
    const swingEase = w * w * (3 - 2 * w);
    hipX = -reachBack + (reachFwd + reachBack) * swingEase + uphillLift * Math.sin(w * Math.PI) * 0.45;
    const kneeLift = Math.sin(Math.pow(w, 0.82) * Math.PI);
    kneeX = -0.08 - kneeLift * (0.76 + sprintMix * 0.52 + uphillLift * 0.35);
    const prepHeel = smoothstep(0.55, 0.98, w) * 0.22;
    const trailToe = (1 - smoothstep(0, 0.38, w)) * -0.35;
    worldFootPitch = prepHeel + trailToe;
  }

  return { hipX, kneeX, footX: worldFootPitch - (hipX + kneeX) };
}

export function applyHumanProceduralGait(
  rig: SculptedExplorerRig,
  snap: WorldSnapshot,
  idleClock: number,
  headRelYaw: number,
  headRelPitch: number,
  dt: number
): void {
  const rate = 13;
  rig.head.rotation.y = damp(rig.head.rotation.y, headRelYaw, 10, dt);
  rig.head.rotation.x = damp(rig.head.rotation.x, headRelPitch * 0.65, 10, dt);

  if (snap.mountKind === 'horse') {
    const speedRatio = Math.min(1, Math.abs(snap.horse.speedMs) / 16);
    const lean = -0.1 - speedRatio * 0.24;
    const rollLean = -snap.horse.bankTilt * 0.7;
    rig.pelvis.position.set(0, 0.0, 0);
    rig.pelvis.rotation.set(0, 0, 0);
    rig.torso.rotation.set(damp(rig.torso.rotation.x, lean, rate, dt), 0, damp(rig.torso.rotation.z, rollLean, rate, dt));
    rig.leftLeg.upper.rotation.set(damp(rig.leftLeg.upper.rotation.x, 0.62, rate, dt), 0, damp(rig.leftLeg.upper.rotation.z, -0.56, rate, dt));
    rig.rightLeg.upper.rotation.set(damp(rig.rightLeg.upper.rotation.x, 0.62, rate, dt), 0, damp(rig.rightLeg.upper.rotation.z, 0.56, rate, dt));
    rig.leftLeg.lower.rotation.x = damp(rig.leftLeg.lower.rotation.x, -1.04, rate, dt);
    rig.rightLeg.lower.rotation.x = damp(rig.rightLeg.lower.rotation.x, -1.04, rate, dt);
    rig.leftLeg.end.rotation.x = damp(rig.leftLeg.end.rotation.x, 0.14, rate, dt);
    rig.rightLeg.end.rotation.x = damp(rig.rightLeg.end.rotation.x, 0.14, rate, dt);
    rig.leftArm.upper.rotation.set(damp(rig.leftArm.upper.rotation.x, 0.28, rate, dt), 0, damp(rig.leftArm.upper.rotation.z, -0.04, rate, dt));
    rig.rightArm.upper.rotation.set(damp(rig.rightArm.upper.rotation.x, 0.28, rate, dt), 0, damp(rig.rightArm.upper.rotation.z, 0.04, rate, dt));
    rig.leftArm.lower.rotation.x = damp(rig.leftArm.lower.rotation.x, 0.92, rate, dt);
    rig.rightArm.lower.rotation.x = damp(rig.rightArm.lower.rotation.x, 0.92, rate, dt);
    return;
  }

  if (snap.mountKind === 'car' || snap.mountKind === 'heli') {
    const steer = snap.activeVehicle ? (snap.activeVehicle.wheels[0]?.steering ?? 0) * 1.4 : 0;
    rig.pelvis.position.set(0, 0, 0);
    rig.pelvis.rotation.set(0, 0, 0);
    rig.torso.rotation.set(damp(rig.torso.rotation.x, 0.14, rate, dt), damp(rig.torso.rotation.y, steer * 0.12, rate, dt), 0);
    rig.leftLeg.upper.rotation.set(damp(rig.leftLeg.upper.rotation.x, 1.38, rate, dt), 0, damp(rig.leftLeg.upper.rotation.z, -0.08, rate, dt));
    rig.rightLeg.upper.rotation.set(damp(rig.rightLeg.upper.rotation.x, 1.38, rate, dt), 0, damp(rig.rightLeg.upper.rotation.z, 0.08, rate, dt));
    rig.leftLeg.lower.rotation.x = damp(rig.leftLeg.lower.rotation.x, -1.08, rate, dt);
    rig.rightLeg.lower.rotation.x = damp(rig.rightLeg.lower.rotation.x, -1.08, rate, dt);
    rig.leftLeg.end.rotation.x = damp(rig.leftLeg.end.rotation.x, -0.15, rate, dt);
    rig.rightLeg.end.rotation.x = damp(rig.rightLeg.end.rotation.x, -0.15, rate, dt);
    rig.leftArm.upper.rotation.set(damp(rig.leftArm.upper.rotation.x, 0.88 + steer * 0.35, rate, dt), 0, damp(rig.leftArm.upper.rotation.z, -0.06, rate, dt));
    rig.rightArm.upper.rotation.set(damp(rig.rightArm.upper.rotation.x, 0.88 - steer * 0.35, rate, dt), 0, damp(rig.rightArm.upper.rotation.z, 0.06, rate, dt));
    rig.leftArm.lower.rotation.x = damp(rig.leftArm.lower.rotation.x, 0.55 - steer * 0.2, rate, dt);
    rig.rightArm.lower.rotation.x = damp(rig.rightArm.lower.rotation.x, 0.55 + steer * 0.2, rate, dt);
    return;
  }

  if (snap.explorerPosture === 'swim') {
    applyFallbackSwimPose(rig, snap.speed, snap.explorerStridePhase, snap.thirdPerson, dt);
    return;
  }
  if (snap.flying || !snap.explorerGrounded) {
    const tuck = snap.explorerDoubleJump;
    const fallMix = snap.flying ? 0 : clamp((-snap.explorerVy - 2.5) / 9, 0, 1);
    const flail = Math.sin(idleClock * 8.5) * 0.25 * fallMix;
    const legKick = Math.sin(idleClock * 7.0) * 0.24 * fallMix;
    const airX = !snap.thirdPerson && snap.mountKind === 'foot' ? 0 : snap.flying ? -0.22 : -0.1 - tuck * 0.42 - fallMix * 0.22;
    rig.pelvis.position.set(damp(rig.pelvis.position.x, 0, rate, dt), damp(rig.pelvis.position.y, 0.91 - tuck * 0.12, rate, dt), 0);
    rig.pelvis.rotation.set(0, 0, 0);
    rig.torso.rotation.set(damp(rig.torso.rotation.x, airX, rate, dt), 0, 0);
    rig.leftLeg.upper.rotation.set(damp(rig.leftLeg.upper.rotation.x, snap.flying ? -0.15 : 0.42 + tuck * 0.72 + legKick, rate, dt), 0, damp(rig.leftLeg.upper.rotation.z, -0.05 - fallMix * 0.14, rate, dt));
    rig.rightLeg.upper.rotation.set(damp(rig.rightLeg.upper.rotation.x, snap.flying ? -0.04 : -0.16 + tuck * 0.88 + fallMix * 0.52 - legKick, rate, dt), 0, damp(rig.rightLeg.upper.rotation.z, 0.05 + fallMix * 0.14, rate, dt));
    rig.leftLeg.lower.rotation.x = damp(rig.leftLeg.lower.rotation.x, snap.flying ? -0.25 : -0.78 - tuck * 0.65 - fallMix * 0.25, rate, dt);
    rig.rightLeg.lower.rotation.x = damp(rig.rightLeg.lower.rotation.x, snap.flying ? -0.15 : -0.3 - tuck * 0.95 - fallMix * 0.55, rate, dt);
    rig.leftLeg.end.rotation.x = damp(rig.leftLeg.end.rotation.x, -0.2, rate, dt);
    rig.rightLeg.end.rotation.x = damp(rig.rightLeg.end.rotation.x, -0.2, rate, dt);
    rig.leftArm.upper.rotation.set(damp(rig.leftArm.upper.rotation.x, snap.flying ? -0.3 : 0.6 + tuck * 0.55 + fallMix * 1.45 + flail, rate, dt), 0, damp(rig.leftArm.upper.rotation.z, -0.16 - fallMix * 0.75, rate, dt));
    rig.rightArm.upper.rotation.set(damp(rig.rightArm.upper.rotation.x, snap.flying ? -0.3 : -0.35 + tuck * 0.95 + fallMix * 2.25 - flail, rate, dt), 0, damp(rig.rightArm.upper.rotation.z, 0.16 + fallMix * 0.75, rate, dt));
    rig.leftArm.lower.rotation.x = damp(rig.leftArm.lower.rotation.x, 0.35 + fallMix * 0.45, rate, dt);
    rig.rightArm.lower.rotation.x = damp(rig.rightArm.lower.rotation.x, 0.35 + fallMix * 0.45, rate, dt);
    return;
  }

  if (snap.explorerSlide > 0.35) {
    rig.pelvis.position.set(0, damp(rig.pelvis.position.y, 0.44, 18, dt), 0);
    rig.pelvis.rotation.set(damp(rig.pelvis.rotation.x, 0.48, 16, dt), 0, 0);
    rig.torso.rotation.set(damp(rig.torso.rotation.x, 0.38, 16, dt), 0, 0);
    rig.leftLeg.upper.rotation.set(damp(rig.leftLeg.upper.rotation.x, 0.95, 16, dt), 0, -0.08);
    rig.leftLeg.lower.rotation.x = damp(rig.leftLeg.lower.rotation.x, -0.14, 16, dt);
    rig.rightLeg.upper.rotation.set(damp(rig.rightLeg.upper.rotation.x, 0.36, 16, dt), 0, 0.12);
    rig.rightLeg.lower.rotation.x = damp(rig.rightLeg.lower.rotation.x, -1.35, 16, dt);
    rig.leftArm.upper.rotation.set(damp(rig.leftArm.upper.rotation.x, -0.45, 14, dt), 0, -0.45);
    rig.rightArm.upper.rotation.set(damp(rig.rightArm.upper.rotation.x, 0.55, 14, dt), 0, 0.38);
    return;
  }

  const moveBlend = smoothstep(0.15, 2.2, snap.speed);
  const sprintMix = smoothstep(3.6, 9.6, snap.speed);
  const crouchW = snap.explorerCrouch;
  const p = snap.explorerStridePhase;
  const uphillLift = Math.max(0, snap.explorerSlopePitch);
  const landBend = snap.explorerLandImpact * 0.55;

  const legL = solveLegCycle(p, sprintMix, uphillLift);
  const legR = solveLegCycle(p + Math.PI, sprintMix, uphillLift);

  const armAmp = 0.34 + sprintMix * 0.52;
  const armL = -Math.sin(p) * armAmp;
  const armR = Math.sin(p) * armAmp;
  // Overlapping elbow follow-through lags behind shoulder swing.
  const elbowL = 0.24 + sprintMix * 0.58 + Math.max(0, -Math.sin(p - 0.42)) * (0.28 + sprintMix * 0.25);
  const elbowR = 0.24 + sprintMix * 0.58 + Math.max(0, Math.sin(p - 0.42)) * (0.28 + sprintMix * 0.25);

  const breath = Math.sin(idleClock * 2.1);
  const crouchDrop = crouchW * (0.31 - moveBlend * 0.06);
  const idlePelvisY = 0.895 + breath * 0.005 - landBend * 0.2 - crouchDrop;
  const walkPelvisY = 0.89 + (Math.cos(p * 2) * 0.022 + 0.012) * (1 + sprintMix * 0.45) - landBend * 0.16 - crouchDrop;

  const pelvisX = (-Math.sin(p) * 0.032) * moveBlend;
  const pelvisYaw = Math.sin(p) * (0.09 + sprintMix * 0.06) * moveBlend;
  const pelvisRoll = Math.cos(p) * (0.045 + sprintMix * 0.025) * moveBlend;
  const torsoPitch = (-0.04 - sprintMix * 0.2 - uphillLift * 0.28) * moveBlend + breath * 0.012 * (1 - moveBlend) - landBend * 0.2 - crouchW * 0.32;
  const torsoYaw = -Math.sin(p) * (0.14 + sprintMix * 0.1) * moveBlend;

  rig.pelvis.position.set(damp(rig.pelvis.position.x, pelvisX, rate, dt), damp(rig.pelvis.position.y, idlePelvisY + (walkPelvisY - idlePelvisY) * moveBlend, rate, dt), 0);
  rig.pelvis.rotation.set(damp(rig.pelvis.rotation.x, 0, rate, dt), damp(rig.pelvis.rotation.y, pelvisYaw, rate, dt), damp(rig.pelvis.rotation.z, pelvisRoll, rate, dt));
  rig.torso.rotation.set(damp(rig.torso.rotation.x, torsoPitch, rate, dt), damp(rig.torso.rotation.y, torsoYaw, rate, dt), 0);

  const crouchHip = crouchW * (0.98 - moveBlend * 0.14);
  const crouchKnee = -crouchW * (1.84 - moveBlend * 0.24);
  const baseHip = landBend * 0.48 + crouchHip;
  const baseKnee = -0.04 - landBend * 0.9 + crouchKnee;
  const hipL = baseHip + legL.hipX * (1 - crouchW * 0.3) * moveBlend;
  const hipR = baseHip + legR.hipX * (1 - crouchW * 0.3) * moveBlend;
  const kneeL = Math.min(-0.04, baseKnee + legL.kneeX * (1 - crouchW * 0.45) * moveBlend);
  const kneeR = Math.min(-0.04, baseKnee + legR.kneeX * (1 - crouchW * 0.45) * moveBlend);
  const footL = -(hipL + kneeL) * crouchW + (-(baseHip + baseKnee) + (legL.footX + (baseHip + baseKnee)) * moveBlend) * (1 - crouchW);
  const footR = -(hipR + kneeR) * crouchW + (-(baseHip + baseKnee) + (legR.footX + (baseHip + baseKnee)) * moveBlend) * (1 - crouchW);

  rig.leftLeg.upper.rotation.set(damp(rig.leftLeg.upper.rotation.x, hipL, rate, dt), 0, damp(rig.leftLeg.upper.rotation.z, -0.025 - crouchW * 0.04, rate, dt));
  rig.rightLeg.upper.rotation.set(damp(rig.rightLeg.upper.rotation.x, hipR, rate, dt), 0, damp(rig.rightLeg.upper.rotation.z, 0.025 + crouchW * 0.04, rate, dt));
  rig.leftLeg.lower.rotation.x = damp(rig.leftLeg.lower.rotation.x, kneeL, rate, dt);
  rig.rightLeg.lower.rotation.x = damp(rig.rightLeg.lower.rotation.x, kneeR, rate, dt);
  rig.leftLeg.end.rotation.x = damp(rig.leftLeg.end.rotation.x, footL, rate, dt);
  rig.rightLeg.end.rotation.x = damp(rig.rightLeg.end.rotation.x, footR, rate, dt);

  const armCrouch = crouchW * (0.32 - moveBlend * 0.14);
  rig.leftArm.upper.rotation.set(damp(rig.leftArm.upper.rotation.x, armCrouch + armL * moveBlend * (1 - crouchW * 0.35), rate, dt), 0, damp(rig.leftArm.upper.rotation.z, -0.075 - sprintMix * 0.04 - crouchW * 0.14, rate, dt));
  rig.rightArm.upper.rotation.set(damp(rig.rightArm.upper.rotation.x, armCrouch + armR * moveBlend * (1 - crouchW * 0.35), rate, dt), 0, damp(rig.rightArm.upper.rotation.z, 0.075 + sprintMix * 0.04 + crouchW * 0.14, rate, dt));
  rig.leftArm.lower.rotation.x = damp(rig.leftArm.lower.rotation.x, 0.2 + crouchW * 0.35 + (elbowL - 0.2) * moveBlend, rate, dt);
  rig.rightArm.lower.rotation.x = damp(rig.rightArm.lower.rotation.x, 0.2 + crouchW * 0.35 + (elbowR - 0.2) * moveBlend, rate, dt);
  if (snap.explorerAfkTime > 4.0) applyFallbackAfkGrooming(rig, snap.explorerAfkTime);
}