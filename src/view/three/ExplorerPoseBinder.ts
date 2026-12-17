import * as THREE from 'three';

export interface HumanBoneSet {
  readonly pelvis?: THREE.Object3D;
  readonly spine?: THREE.Object3D;
  readonly spineChild?: THREE.Object3D;
  readonly head?: THREE.Object3D;
  readonly thighL?: THREE.Object3D;
  readonly calfL?: THREE.Object3D;
  readonly footL?: THREE.Object3D;
  readonly thighR?: THREE.Object3D;
  readonly calfR?: THREE.Object3D;
  readonly footR?: THREE.Object3D;
  readonly upperArmL?: THREE.Object3D;
  readonly lowerArmL?: THREE.Object3D;
  readonly handL?: THREE.Object3D;
  readonly upperArmR?: THREE.Object3D;
  readonly lowerArmR?: THREE.Object3D;
  readonly handR?: THREE.Object3D;
}

const pWorld = new THREE.Vector3();
const cWorld = new THREE.Vector3();
const curDir = new THREE.Vector3();
const tgtDir = new THREE.Vector3();
const rootInvQ = new THREE.Quaternion();
const parentWorldQ = new THREE.Quaternion();
const parentInvQ = new THREE.Quaternion();
const deltaQ = new THREE.Quaternion();
const localQ = new THREE.Quaternion();
const blendTargetQ = new THREE.Quaternion();

function findBone(root: THREE.Object3D, candidates: readonly string[]): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined;
  root.traverse((o) => {
    if (found) return;
    const n = o.name.toLowerCase();
    for (const c of candidates) {
      if (n === c || n.endsWith(c)) {
        found = o;
        return;
      }
    }
  });
  return found;
}

export function extractHumanBones(root: THREE.Object3D): HumanBoneSet {
  const spine = findBone(root, ['spine_01', 'spine1', 'spine', 'torso', 'abdomen']);
  const calfL = findBone(root, ['calf_l', 'leftleg', 'lowerleg.l', 'shin.l']);
  const calfR = findBone(root, ['calf_r', 'rightleg', 'lowerleg.r', 'shin.r']);
  return {
    pelvis: findBone(root, ['pelvis', 'hips']),
    spine,
    spineChild: findBone(root, ['spine_02', 'spine_03', 'spine2', 'chest', 'neck_01', 'neck']) ?? spine?.children[0],
    head: findBone(root, ['head', 'neck_01']),
    thighL: findBone(root, ['thigh_l', 'leftupleg', 'upperleg.l', 'thigh.l']),
    calfL,
    footL: findBone(root, ['foot_l', 'leftfoot', 'ankle.l', 'foot.l']) ?? calfL?.children[0],
    thighR: findBone(root, ['thigh_r', 'rightupleg', 'upperleg.r', 'thigh.r']),
    calfR,
    footR: findBone(root, ['foot_r', 'rightfoot', 'ankle.r', 'foot.r']) ?? calfR?.children[0],
    upperArmL: findBone(root, ['upperarm_l', 'leftarm', 'upperarm.l']),
    lowerArmL: findBone(root, ['lowerarm_l', 'leftforearm', 'lowerarm.l']),
    handL: findBone(root, ['hand_l', 'lefthand', 'wrist.l', 'palm.l']),
    upperArmR: findBone(root, ['upperarm_r', 'rightarm', 'upperarm.r']),
    lowerArmR: findBone(root, ['lowerarm_r', 'rightforearm', 'lowerarm.r']),
    handR: findBone(root, ['hand_r', 'righthand', 'wrist.r', 'palm.r'])
  };
}

export function aimBone(
  bone: THREE.Object3D | undefined,
  child: THREE.Object3D | undefined,
  tx: number,
  ty: number,
  tz: number,
  groupRoot: THREE.Object3D,
  weight = 1,
  skipSubtree = false
): void {
  if (!bone || !child || !bone.parent || weight <= 0.005) return;
  bone.getWorldPosition(pWorld);
  child.getWorldPosition(cWorld);
  groupRoot.getWorldQuaternion(rootInvQ).invert();
  curDir.subVectors(cWorld, pWorld).applyQuaternion(rootInvQ);
  if (curDir.lengthSq() < 1e-6) return;
  curDir.normalize();

  tgtDir.set(tx, ty, tz).normalize();
  groupRoot.getWorldQuaternion(parentWorldQ);
  deltaQ.setFromUnitVectors(curDir, tgtDir);
  deltaQ.premultiply(parentWorldQ).multiply(rootInvQ);

  bone.parent.getWorldQuaternion(parentWorldQ);
  parentInvQ.copy(parentWorldQ).invert();
  localQ.copy(parentInvQ).multiply(deltaQ).multiply(parentWorldQ);

  if (weight >= 0.995) {
    bone.quaternion.premultiply(localQ);
  } else {
    blendTargetQ.copy(bone.quaternion).premultiply(localQ);
    bone.quaternion.slerp(blendTargetQ, Math.min(1, weight));
  }
  if (skipSubtree) {
    bone.updateMatrix();
    bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
  } else {
    bone.updateMatrixWorld(true);
  }
}

export function applyMountedSkinnedPose(
  bones: HumanBoneSet,
  groupRoot: THREE.Object3D,
  mode: 'horse' | 'car' | 'heli',
  steerRad: number,
  gaitPhase: number,
  isGallop: boolean
): void {
  groupRoot.updateMatrixWorld(true);
  if (mode === 'horse') {
    const sway = isGallop ? Math.cos(gaitPhase) * 0.08 : 0;
    aimBone(bones.spine, bones.spineChild, 0, 0.96, -0.22 - sway, groupRoot);
    aimBone(bones.thighL, bones.calfL, -0.62, -0.52, -0.58, groupRoot);
    aimBone(bones.thighR, bones.calfR, 0.62, -0.52, -0.58, groupRoot);
    aimBone(bones.calfL, bones.footL, -0.08, -0.96, 0.24, groupRoot, 1, true);
    aimBone(bones.calfR, bones.footR, 0.08, -0.96, 0.24, groupRoot, 1, true);
    const pull = Math.max(-0.22, Math.min(0.22, steerRad));
    aimBone(bones.upperArmL, bones.lowerArmL, -0.14, -0.64, -0.72 + pull * 0.35, groupRoot);
    aimBone(bones.upperArmR, bones.lowerArmR, 0.14, -0.64, -0.72 - pull * 0.35, groupRoot);
    aimBone(bones.lowerArmL, bones.handL, 0.14, -0.16, -0.97 + pull * 0.4, groupRoot, 1, true);
    aimBone(bones.lowerArmR, bones.handR, -0.14, -0.16, -0.97 - pull * 0.4, groupRoot, 1, true);
    return;
  }

  aimBone(bones.spine, bones.spineChild, 0, 0.95, 0.3, groupRoot, 0.85);
  aimBone(bones.thighL, bones.calfL, -0.04, 0.14, -0.98, groupRoot);
  aimBone(bones.thighR, bones.calfR, 0.04, 0.14, -0.98, groupRoot);
  aimBone(bones.calfL, bones.footL, 0, -0.92, 0.38, groupRoot, 1, true);
  aimBone(bones.calfR, bones.footR, 0, -0.92, 0.38, groupRoot, 1, true);

  const wheelTurn = mode === 'car' ? Math.max(-0.7, Math.min(0.7, steerRad * 1.6)) : 0;
  const lLift = wheelTurn * 0.24;
  const rLift = -wheelTurn * 0.24;
  aimBone(bones.upperArmL, bones.lowerArmL, -0.04 + wheelTurn * 0.1, -0.52 + lLift * 0.4, -0.85, groupRoot);
  aimBone(bones.upperArmR, bones.lowerArmR, 0.04 + wheelTurn * 0.1, -0.52 + rLift * 0.4, -0.85, groupRoot);
  aimBone(bones.lowerArmL, bones.handL, 0.1 + wheelTurn * 0.18, 0.14 + lLift, -0.97, groupRoot, 1, true);
  aimBone(bones.lowerArmR, bones.handR, -0.1 + wheelTurn * 0.18, 0.14 + rLift, -0.97, groupRoot, 1, true);
}

