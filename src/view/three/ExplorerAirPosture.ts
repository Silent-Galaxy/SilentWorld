import type * as THREE from 'three';
import { clamp } from '../../core/MathUtils.ts';
import { aimBone, type HumanBoneSet } from './ExplorerPoseBinder.ts';

export function applyFootPostureLayer(
  bones: HumanBoneSet,
  groupRoot: THREE.Object3D,
  grounded: boolean,
  flying: boolean,
  vy: number,
  crouchW: number,
  slideW: number,
  landW: number,
  doubleJumpW: number,
  hasCrouchClip: boolean,
  hasFallClip: boolean,
  airClock: number
): void {
  if (!grounded && !flying) {
    const fallW = clamp((-vy - 2.2) / 9.5, 0, 1);
    const activeFall = hasFallClip ? fallW * 0.35 : fallW;
    const riseW = vy > 1.2 ? clamp(vy / 7.5, 0, 0.7) : 0;
    const w = Math.max(activeFall, riseW, doubleJumpW * 0.85);
    if (w <= 0.02) return;

    groupRoot.updateMatrixWorld(true);
    const flutter = Math.sin(airClock * 8.5) * 0.14 * fallW;
    const kick = Math.sin(airClock * 6.8) * 0.18 * fallW;

    aimBone(bones.spine, bones.spineChild, 0, 0.88, -0.42 * fallW + 0.15 * riseW, groupRoot, w * 0.85);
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

  const kneeCompress = Math.max(hasCrouchClip ? 0 : crouchW, landW * 0.78);
  if (kneeCompress <= 0.02 && slideW <= 0.02) return;
  groupRoot.updateMatrixWorld(true);

  if (slideW > 0.04) {
    aimBone(bones.spine, bones.spineChild, 0, 0.72, 0.68, groupRoot, slideW);
    aimBone(bones.thighL, bones.calfL, -0.1, -0.18, -0.96, groupRoot, slideW);
    aimBone(bones.calfL, bones.footL, -0.05, -0.7, -0.7, groupRoot, slideW);
    aimBone(bones.thighR, bones.calfR, 0.14, -0.75, -0.62, groupRoot, slideW);
    aimBone(bones.calfR, bones.footR, 0.1, -0.35, 0.92, groupRoot, slideW);
    aimBone(bones.upperArmL, bones.lowerArmL, -0.65, -0.55, 0.45, groupRoot, slideW);
    aimBone(bones.upperArmR, bones.lowerArmR, 0.58, -0.45, -0.65, groupRoot, slideW);
    return;
  }

  const w = Math.min(1, kneeCompress);
  aimBone(bones.spine, bones.spineChild, 0, 0.92, -0.36, groupRoot, w * 0.82);
  aimBone(bones.thighL, bones.calfL, -0.08, -0.46, -0.88, groupRoot, w * 0.85);
  aimBone(bones.thighR, bones.calfR, 0.08, -0.46, -0.88, groupRoot, w * 0.85);
  aimBone(bones.calfL, bones.footL, 0, -0.88, 0.46, groupRoot, w * 0.85);
  aimBone(bones.calfR, bones.footR, 0, -0.88, 0.46, groupRoot, w * 0.85);
}
