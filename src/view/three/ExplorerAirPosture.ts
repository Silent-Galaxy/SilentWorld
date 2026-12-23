import type * as THREE from 'three';
import { clamp, damp } from '../../core/MathUtils.ts';
import { aimBone, type HumanBoneSet } from './ExplorerPoseBinder.ts';
import type { SculptedExplorerRig } from './ExplorerSculptBuilder.ts';

export function applyFootPostureLayer(
  bones: HumanBoneSet,
  groupRoot: THREE.Object3D,
  grounded: boolean,
  flying: boolean,
  vy: number,
  slideW: number,
  doubleJumpW: number,
  hasFallClip: boolean,
  airClock: number,
  firstPerson = false,
  isSwimming = false,
  stridePhase = 0,
  speed = 0
): void {
  if (isSwimming) {
    groupRoot.updateMatrixWorld(true);
    const moveMix = clamp(speed / 2.6, 0, 1);
    const stroke = stridePhase;
    const sweepL = Math.sin(stroke);
    const sweepR = Math.sin(stroke + Math.PI);
    const kick = Math.sin(stroke * 1.4);
    const armY = -0.36 + moveMix * 0.22 + Math.cos(stroke) * (0.14 + moveMix * 0.24);
    const armZ = -0.44 - moveMix * 0.46;
    if (!firstPerson) {
      aimBone(bones.spine, bones.spineChild, 0, 0.92 - moveMix * 0.38, -0.16 - moveMix * 0.48, groupRoot, 0.82);
    }
    aimBone(bones.upperArmL, bones.lowerArmL, -0.46 - sweepL * (0.18 + moveMix * 0.24), armY, armZ, groupRoot, firstPerson ? 0.65 : 0.92);
    aimBone(bones.upperArmR, bones.lowerArmR, 0.46 + sweepR * (0.18 + moveMix * 0.24), -0.36 + moveMix * 0.22 + Math.cos(stroke + Math.PI) * (0.14 + moveMix * 0.24), armZ, groupRoot, firstPerson ? 0.65 : 0.92);
    aimBone(bones.lowerArmL, bones.handL, -0.24, 0.18 + Math.max(0, sweepL) * 0.34, -0.86, groupRoot, firstPerson ? 0.6 : 0.88);
    aimBone(bones.lowerArmR, bones.handR, 0.24, 0.18 + Math.max(0, sweepR) * 0.34, -0.86, groupRoot, firstPerson ? 0.6 : 0.88);
    aimBone(bones.thighL, bones.calfL, -0.14, -0.88 + kick * (0.18 + moveMix * 0.22), 0.22 + moveMix * 0.42, groupRoot, 0.9);
    aimBone(bones.thighR, bones.calfR, 0.14, -0.88 - kick * (0.18 + moveMix * 0.22), 0.22 + moveMix * 0.42, groupRoot, 0.9);
    aimBone(bones.calfL, bones.footL, -0.05, -0.84, 0.42 + kick * 0.22, groupRoot, 0.85);
    aimBone(bones.calfR, bones.footR, 0.05, -0.84, 0.42 - kick * 0.22, groupRoot, 0.85);
    return;
  }
  if (!grounded && !flying) {
    const fallW = clamp((-vy - 2.2) / 9.5, 0, 1);
    const activeFall = hasFallClip ? fallW * 0.35 : fallW;
    const riseW = vy > 1.2 ? clamp(vy / 7.5, 0, 0.7) : 0;
    const w = Math.max(activeFall, riseW, doubleJumpW * 0.85);
    if (w <= 0.02) return;

    groupRoot.updateMatrixWorld(true);
    const flutter = Math.sin(airClock * 8.5) * 0.14 * fallW;
    const kick = Math.sin(airClock * 6.8) * 0.18 * fallW;

    if (!firstPerson) {
      aimBone(bones.spine, bones.spineChild, 0, 0.88, -0.42 * fallW + 0.15 * riseW, groupRoot, w * 0.85);
    }
    // Spread and raise arms in mid-air fall balance instead of hanging stiffly at sides.
    aimBone(bones.upperArmL, bones.lowerArmL, -0.78, 0.42 + flutter, -0.35, groupRoot, w);
    aimBone(bones.upperArmR, bones.lowerArmR, 0.78, 0.42 - flutter, -0.35, groupRoot, w);
    aimBone(bones.lowerArmL, bones.handL, -0.42, 0.76, -0.45, groupRoot, w * 0.9);
    aimBone(bones.lowerArmR, bones.handR, 0.42, 0.76, -0.45, groupRoot, w * 0.9);

    aimBone(bones.thighL, bones.calfL, -0.16, -0.58 + kick, -0.78, groupRoot, w);
    aimBone(bones.thighR, bones.calfR, 0.16, -0.72 - kick, -0.66, groupRoot, w);
    aimBone(bones.calfL, bones.footL, -0.06, -0.62, 0.78, groupRoot, w);
    aimBone(bones.calfR, bones.footR, 0.06, -0.78, 0.62, groupRoot, w);
    return;
  }

  if (slideW <= 0.04) return;
  groupRoot.updateMatrixWorld(true);
  aimBone(bones.spine, bones.spineChild, 0, 0.72, 0.68, groupRoot, slideW);
  aimBone(bones.thighL, bones.calfL, -0.1, -0.18, -0.96, groupRoot, slideW);
  aimBone(bones.calfL, bones.footL, -0.05, -0.7, -0.7, groupRoot, slideW);
  aimBone(bones.thighR, bones.calfR, 0.14, -0.56, -0.82, groupRoot, slideW);
  aimBone(bones.calfR, bones.footR, 0.1, -0.16, 0.98, groupRoot, slideW);
  aimBone(bones.upperArmL, bones.lowerArmL, -0.65, -0.55, 0.45, groupRoot, slideW);
  aimBone(bones.upperArmR, bones.lowerArmR, 0.58, -0.45, -0.65, groupRoot, slideW);
}

export function applyFallbackSwimPose(
  rig: SculptedExplorerRig,
  speed: number,
  stridePhase: number,
  thirdPerson: boolean,
  dt: number
): void {
  const rate = 11;
  const moveMix = clamp(speed / 2.6, 0, 1);
  const stroke = stridePhase;
  const kick = Math.sin(stroke * 1.45) * (0.28 + moveMix * 0.28);
  const torsoPitch = thirdPerson ? -0.16 - moveMix * 0.48 : 0;
  rig.pelvis.position.set(0, damp(rig.pelvis.position.y, 0.88, rate, dt), 0);
  rig.pelvis.rotation.set(0, 0, 0);
  rig.torso.rotation.set(damp(rig.torso.rotation.x, torsoPitch, rate, dt), 0, 0);
  rig.leftLeg.upper.rotation.set(damp(rig.leftLeg.upper.rotation.x, -0.15 + kick, rate, dt), 0, damp(rig.leftLeg.upper.rotation.z, -0.12, rate, dt));
  rig.rightLeg.upper.rotation.set(damp(rig.rightLeg.upper.rotation.x, -0.15 - kick, rate, dt), 0, damp(rig.rightLeg.upper.rotation.z, 0.12, rate, dt));
  rig.leftLeg.lower.rotation.x = damp(rig.leftLeg.lower.rotation.x, -0.35 - Math.max(0, -kick) * 0.5, rate, dt);
  rig.rightLeg.lower.rotation.x = damp(rig.rightLeg.lower.rotation.x, -0.35 - Math.max(0, kick) * 0.5, rate, dt);
  const reachX = 0.25 + moveMix * 0.55;
  rig.leftArm.upper.rotation.set(damp(rig.leftArm.upper.rotation.x, reachX + Math.sin(stroke) * (0.32 + moveMix * 0.45), rate, dt), 0, damp(rig.leftArm.upper.rotation.z, -0.48 - Math.cos(stroke) * 0.24, rate, dt));
  rig.rightArm.upper.rotation.set(damp(rig.rightArm.upper.rotation.x, reachX + Math.sin(stroke + Math.PI) * (0.32 + moveMix * 0.45), rate, dt), 0, damp(rig.rightArm.upper.rotation.z, 0.48 + Math.cos(stroke + Math.PI) * 0.24, rate, dt));
  rig.leftArm.lower.rotation.x = damp(rig.leftArm.lower.rotation.x, 0.42 + Math.max(0, Math.sin(stroke)) * 0.42, rate, dt);
  rig.rightArm.lower.rotation.x = damp(rig.rightArm.lower.rotation.x, 0.42 + Math.max(0, Math.sin(stroke + Math.PI)) * 0.42, rate, dt);
}
