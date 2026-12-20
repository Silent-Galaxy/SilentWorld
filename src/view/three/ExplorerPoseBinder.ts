import * as THREE from 'three';

export interface HumanBoneSet {
  readonly pelvis?: THREE.Object3D;
  readonly spine?: THREE.Object3D;
  readonly spineChild?: THREE.Object3D;
  readonly neck?: THREE.Object3D;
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

const IGNORE_BONE_RE = /(?:^|_)(?:ik|fk|ctrl|pole|target|helper|twist)(?:$|_|\d)/;

function firstBoneChild(bone: THREE.Object3D | undefined): THREE.Object3D | undefined {
  if (!bone) return undefined;
  return bone.children.find((c) => (c as THREE.Bone).isBone && !IGNORE_BONE_RE.test(c.name.toLowerCase()))
    ?? bone.children.find((c) => (c as THREE.Bone).isBone)
    ?? bone.children[0];
}

function findBone(root: THREE.Object3D, candidates: readonly string[]): THREE.Object3D | undefined {
  const bones: { obj: THREE.Object3D; norm: string }[] = [];
  root.traverse((o) => {
    if (o === root) return;
    const norm = o.name.toLowerCase().replace(/^mixamorig[:_]?|^armature\|/, '');
    if (!IGNORE_BONE_RE.test(norm)) bones.push({ obj: o, norm });
  });
  for (const c of candidates) {
    for (const b of bones) if (b.norm === c) return b.obj;
  }
  for (const c of candidates) {
    for (const b of bones) if (b.norm.endsWith(c)) return b.obj;
  }
  return undefined;
}

export function extractHumanBones(root: THREE.Object3D): HumanBoneSet {
  const pelvis = findBone(root, ['pelvis', 'hips', 'hip']);
  const spine = findBone(pelvis ?? root, ['spine_01', 'spine1', 'spine_1', 'spine', 'torso', 'abdomen']);
  const thighL = findBone(pelvis ?? root, ['thigh_l', 'leftupleg', 'upperleg.l', 'upperleg_l', 'thigh.l', 'l_thigh', 'l_upleg']);
  const calfL = findBone(thighL ?? root, ['calf_l', 'leftleg', 'lowerleg.l', 'lowerleg_l', 'l_calf', 'l_leg', 'shin.l', 'shin_l']);
  const thighR = findBone(pelvis ?? root, ['thigh_r', 'rightupleg', 'upperleg.r', 'upperleg_r', 'thigh.r', 'r_thigh', 'r_upleg']);
  const calfR = findBone(thighR ?? root, ['calf_r', 'rightleg', 'lowerleg.r', 'lowerleg_r', 'r_calf', 'r_leg', 'shin.r', 'shin_r']);
  const upperArmL = findBone(spine ?? root, ['upperarm_l', 'leftarm', 'upperarm.l', 'l_upperarm', 'l_arm']);
  const lowerArmL = findBone(upperArmL ?? root, ['lowerarm_l', 'leftforearm', 'lowerarm.l', 'forearm_l', 'l_forearm', 'l_lowerarm']);
  const upperArmR = findBone(spine ?? root, ['upperarm_r', 'rightarm', 'upperarm.r', 'r_upperarm', 'r_arm']);
  const lowerArmR = findBone(upperArmR ?? root, ['lowerarm_r', 'rightforearm', 'lowerarm.r', 'forearm_r', 'r_forearm', 'r_lowerarm']);
  return {
    pelvis,
    spine,
    spineChild: findBone(spine ?? root, ['spine_02', 'spine_03', 'spine2', 'chest', 'upperchest', 'neck_01', 'neck']) ?? firstBoneChild(spine),
    neck: findBone(spine ?? root, ['neck_01', 'neck_02', 'neck']),
    head: findBone(spine ?? root, ['head', 'neck_01']),
    thighL,
    calfL,
    footL: findBone(calfL ?? root, ['foot_l', 'leftfoot', 'ankle.l', 'foot.l', 'l_foot']) ?? firstBoneChild(calfL),
    thighR,
    calfR,
    footR: findBone(calfR ?? root, ['foot_r', 'rightfoot', 'ankle.r', 'foot.r', 'r_foot']) ?? firstBoneChild(calfR),
    upperArmL,
    lowerArmL,
    handL: findBone(lowerArmL ?? root, ['hand_l', 'lefthand', 'wrist.l', 'hand.l', 'palm.l', 'l_hand', 'l_wrist']) ?? firstBoneChild(lowerArmL),
    upperArmR,
    lowerArmR,
    handR: findBone(lowerArmR ?? root, ['hand_r', 'righthand', 'wrist.r', 'hand.r', 'palm.r', 'r_hand', 'r_wrist']) ?? firstBoneChild(lowerArmR)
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
  mode: 'car' | 'heli',
  steerRad: number
): void {
  groupRoot.updateMatrixWorld(true);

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

type TwoBoneIkFn = (
  r: THREE.Object3D | undefined, m: THREE.Object3D | undefined, e: THREE.Object3D | undefined,
  tgt: THREE.Vector3, px: number, py: number, pz: number, root: THREE.Object3D
) => void;

export function stabilizeStandingIdle(
  bones: HumanBoneSet,
  groupRoot: THREE.Object3D,
  pelvisRestPos: THREE.Vector3,
  footRestL: THREE.Vector3,
  footRestR: THREE.Vector3,
  solveIk: TwoBoneIkFn
): void {
  const { pelvis, thighL, thighR, calfL, calfR, footL, footR } = bones;
  if (!pelvis || !pelvis.parent || !thighL || !thighR) return;
  groupRoot.updateMatrixWorld(true);

  pelvis.getWorldPosition(pWorld);
  groupRoot.worldToLocal(pWorld);
  pWorld.x = pelvisRestPos.x;
  pWorld.y = Math.min(pWorld.y, pelvisRestPos.y - 0.012);
  pWorld.z = pelvisRestPos.z;
  groupRoot.localToWorld(pWorld);
  pelvis.parent.worldToLocal(pWorld);
  pelvis.position.copy(pWorld);
  pelvis.updateMatrixWorld(true);

  thighL.getWorldPosition(pWorld);
  thighR.getWorldPosition(cWorld);
  groupRoot.getWorldQuaternion(rootInvQ).invert();
  curDir.subVectors(cWorld, pWorld).applyQuaternion(rootInvQ);
  if (curDir.lengthSq() > 1e-6) {
    curDir.normalize();
    tgtDir.set(1, 0, 0);
    groupRoot.getWorldQuaternion(parentWorldQ);
    deltaQ.setFromUnitVectors(curDir, tgtDir);
    deltaQ.premultiply(parentWorldQ).multiply(rootInvQ);
    pelvis.parent.getWorldQuaternion(parentWorldQ);
    parentInvQ.copy(parentWorldQ).invert();
    localQ.copy(parentInvQ).multiply(deltaQ).multiply(parentWorldQ);
    pelvis.quaternion.premultiply(localQ);
    pelvis.updateMatrixWorld(true);
  }

  solveIk(thighL, calfL, footL, footRestL, -0.1, 0.05, -1.0, groupRoot);
  solveIk(thighR, calfR, footR, footRestR, 0.1, 0.05, -1.0, groupRoot);
}

export function groundActiveSkinFeet(bones: HumanBoneSet, groupRoot: THREE.Object3D, targetFootY: number): void {
  const { footL, footR } = bones;
  if (!footL || !footR) return;
  groupRoot.updateMatrixWorld(true);
  footL.getWorldPosition(pWorld);
  footR.getWorldPosition(cWorld);
  groupRoot.worldToLocal(pWorld);
  groupRoot.worldToLocal(cWorld);
  const deltaY = targetFootY - Math.min(pWorld.y, cWorld.y);
  if (Math.abs(deltaY) > 0.002) groupRoot.position.y += Math.max(-0.42, Math.min(0.35, deltaY));
}

