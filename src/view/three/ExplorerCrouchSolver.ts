import * as THREE from 'three';
import { clamp, smoothstep } from '../../core/MathUtils.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { solveTwoBoneIk } from './ExplorerLimbIk.ts';
import { aimBone, type HumanBoneSet } from './ExplorerPoseBinder.ts';

export interface HumanCrouchMetrics {
  readonly legLength: number;
  readonly hipOffsetY: number;
  readonly footFlatL: THREE.Quaternion;
  readonly footFlatR: THREE.Quaternion;
}

export interface BindFootMetrics {
  readonly bindFootY: number;
  readonly bindFlatL: THREE.Quaternion;
  readonly bindFlatR: THREE.Quaternion;
}

export interface CrouchActorLike {
  readonly bones: HumanBoneSet;
  readonly pelvisRestPos: THREE.Vector3;
  readonly footRestL: THREE.Vector3;
  readonly footRestR: THREE.Vector3;
  readonly crouch: HumanCrouchMetrics;
}

const _gPos = new THREE.Vector3();
const _pL = new THREE.Vector3();
const _pR = new THREE.Vector3();
const _cL = new THREE.Vector3();
const _cR = new THREE.Vector3();
const _fL = new THREE.Vector3();
const _fR = new THREE.Vector3();
const _qL = new THREE.Quaternion();
const _qR = new THREE.Quaternion();

const _rootQ = new THREE.Quaternion();
const _rootInvQ = new THREE.Quaternion();
const _parentQ = new THREE.Quaternion();
const _parentInvQ = new THREE.Quaternion();
const _qTmp = new THREE.Quaternion();
const _swingPitchQ = new THREE.Quaternion();
const _targetFootQ = new THREE.Quaternion();
const _desiredRootQ = new THREE.Quaternion();
const _worldFootQ = new THREE.Quaternion();
const _xAxis = new THREE.Vector3(1, 0, 0);

const _animPelvis = new THREE.Vector3();
const _animFootL = new THREE.Vector3();
const _animFootR = new THREE.Vector3();
const _animFootRootQL = new THREE.Quaternion();
const _animFootRootQR = new THREE.Quaternion();
const _animHandL = new THREE.Vector3();
const _animHandR = new THREE.Vector3();

const _tgtPelvis = new THREE.Vector3();
const _crouchFootL = new THREE.Vector3();
const _crouchFootR = new THREE.Vector3();
const _tgtFootL = new THREE.Vector3();
const _tgtFootR = new THREE.Vector3();
const _crouchHandL = new THREE.Vector3();
const _crouchHandR = new THREE.Vector3();
const _tgtHandL = new THREE.Vector3();
const _tgtHandR = new THREE.Vector3();

export function sampleBindFootMetrics(root: THREE.Object3D, bones: HumanBoneSet, height: number): BindFootMetrics {
  root.updateMatrixWorld(true);
  root.getWorldPosition(_gPos);
  const bindFlatL = new THREE.Quaternion();
  const bindFlatR = new THREE.Quaternion();
  let bindFootY = 0.09 * (height / 1.76);
  if (bones.footL && bones.footR) {
    bones.footL.getWorldPosition(_pL);
    bones.footR.getWorldPosition(_pR);
    bindFootY = clamp((_pL.y + _pR.y) * 0.5 - _gPos.y, 0.04, 0.16);
    bones.footL.getWorldQuaternion(_qL);
    bones.footR.getWorldQuaternion(_qR);
    bindFlatL.copy(_qL);
    bindFlatR.copy(_qR);
  }
  return { bindFootY, bindFlatL, bindFlatR };
}

export function groundActorIdleRoot(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  root.getWorldPosition(_gPos);
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).computeBoundingBox();
  });
  const idleBox = new THREE.Box3().setFromObject(root);
  if (idleBox.isEmpty()) return;
  const minY = idleBox.min.y - _gPos.y;
  if (Math.abs(minY) > 0.004 && Math.abs(minY) < 0.14 && root.children[0]) {
    root.children[0].position.y -= minY;
    root.updateMatrixWorld(true);
  }
}

export function measureHumanCrouchMetrics(
  root: THREE.Object3D,
  bones: HumanBoneSet,
  pelvisRestPos: THREE.Vector3,
  height: number,
  bind: BindFootMetrics
): HumanCrouchMetrics {
  root.updateMatrixWorld(true);
  root.getWorldPosition(_gPos);
  const scale = height / 1.76;
  let legLength = 0.82 * scale;
  let hipOffsetY = 0.04 * scale;

  if (bones.thighL && bones.calfL && bones.footL && bones.thighR && bones.calfR && bones.footR) {
    bones.thighL.getWorldPosition(_pL);
    bones.calfL.getWorldPosition(_cL);
    bones.footL.getWorldPosition(_fL);
    const lLeg = _pL.distanceTo(_cL) + _cL.distanceTo(_fL);
    bones.thighR.getWorldPosition(_pR);
    bones.calfR.getWorldPosition(_cR);
    bones.footR.getWorldPosition(_fR);
    const rLeg = _pR.distanceTo(_cR) + _cR.distanceTo(_fR);
    legLength = clamp((lLeg + rLeg) * 0.5, 0.55 * scale, 1.05 * scale);
    hipOffsetY = clamp(pelvisRestPos.y - ((_pL.y + _pR.y) * 0.5 - _gPos.y), -0.1, 0.16);
  }

  const footFlatL = bind.bindFlatL.clone();
  const footFlatR = bind.bindFlatR.clone();
  if (bones.footL && bones.footR) {
    bones.footL.getWorldPosition(_fL);
    bones.footR.getWorldPosition(_fR);
    if (Math.abs(_fL.y - _fR.y) < 0.025) {
      bones.footL.getWorldQuaternion(_qL);
      bones.footR.getWorldQuaternion(_qR);
      footFlatL.copy(_qL);
      footFlatR.copy(_qR);
    }
  }
  return { legLength, hipOffsetY, footFlatL, footFlatR };
}

function lockFootFlat(
  footBone: THREE.Object3D,
  animRootQ: THREE.Quaternion,
  flatRootQ: THREE.Quaternion,
  weight: number,
  swingRatio: number
): void {
  if (!footBone.parent) return;
  _swingPitchQ.setFromAxisAngle(_xAxis, swingRatio * 0.12);
  _targetFootQ.copy(_swingPitchQ).multiply(flatRootQ);
  _desiredRootQ.copy(animRootQ).slerp(_targetFootQ, weight);
  _worldFootQ.copy(_rootQ).multiply(_desiredRootQ);
  footBone.parent.getWorldQuaternion(_parentQ);
  _parentInvQ.copy(_parentQ).invert();
  footBone.quaternion.copy(_parentInvQ).multiply(_worldFootQ);
  footBone.updateMatrixWorld(true);
}

export function applyGroundedCrouchPose(
  actor: CrouchActorLike,
  groupRoot: THREE.Object3D,
  snap: WorldSnapshot,
  clock: number,
  firstPerson: boolean,
  skipRightArm: boolean
): void {
  const crouchW = clamp(snap.explorerCrouch, 0, 1);
  const landW = clamp(snap.explorerLandImpact, 0, 1) * (1 - crouchW);
  const poseW = Math.max(crouchW, landW * 0.65);
  if (poseW <= 0.02) return;

  const b = actor.bones;
  if (!b.pelvis || !b.pelvis.parent || !b.thighL || !b.thighR || !b.calfL || !b.calfR || !b.footL || !b.footR) return;

  groupRoot.updateMatrixWorld(true);
  groupRoot.getWorldQuaternion(_rootQ);
  _rootInvQ.copy(_rootQ).invert();

  b.pelvis.getWorldPosition(_animPelvis);
  groupRoot.worldToLocal(_animPelvis);
  b.footL.getWorldPosition(_animFootL);
  groupRoot.worldToLocal(_animFootL);
  b.footR.getWorldPosition(_animFootR);
  groupRoot.worldToLocal(_animFootR);
  b.footL.getWorldQuaternion(_qTmp);
  _animFootRootQL.copy(_rootInvQ).multiply(_qTmp);
  b.footR.getWorldQuaternion(_qTmp);
  _animFootRootQR.copy(_rootInvQ).multiply(_qTmp);
  if (b.handL && b.handR) {
    b.handL.getWorldPosition(_animHandL);
    groupRoot.worldToLocal(_animHandL);
    b.handR.getWorldPosition(_animHandR);
    groupRoot.worldToLocal(_animHandR);
  }

  const moveW = crouchW > 0.02 ? smoothstep(0.12, 0.9, snap.speed) : 0;
  const { legLength, hipOffsetY, footFlatL, footFlatR } = actor.crouch;
  const scale = legLength / 0.82;
  const footY = Math.min(actor.footRestL.y, actor.footRestR.y);

  if (crouchW > 0.02) {
    const hipH = footY + legLength * (0.43 + 0.1 * moveW);
    const breath = Math.sin(clock * 2.1) * 0.005 * (1 - moveW);
    const bob = Math.cos(snap.explorerStridePhase * 2) * 0.016 * moveW;
    const targetY = hipH + hipOffsetY + breath + bob - landW * 0.06;
    const targetZ = actor.pelvisRestPos.z + (0.065 - 0.025 * moveW) * scale;
    const targetX = actor.pelvisRestPos.x - Math.sin(snap.explorerStridePhase) * 0.018 * moveW;
    _tgtPelvis.set(targetX, targetY, targetZ).lerpVectors(_animPelvis, _tgtPelvis, crouchW);
  } else {
    _tgtPelvis.copy(_animPelvis);
    _tgtPelvis.y -= landW * legLength * 0.18;
  }
  groupRoot.localToWorld(_tgtPelvis);
  b.pelvis.parent.worldToLocal(_tgtPelvis);
  b.pelvis.position.copy(_tgtPelvis);
  b.pelvis.updateMatrixWorld(true);

  if (crouchW > 0.02) {
    const leanZ = firstPerson ? -0.14 : -0.34 + 0.08 * moveW;
    aimBone(b.spine, b.spineChild, 0, 0.93, leanZ, groupRoot, crouchW * 0.85);
    if (b.neck && b.head && b.neck !== b.head) aimBone(b.neck, b.head, 0, 0.96, -0.22, groupRoot, crouchW * 0.55);
  } else {
    aimBone(b.spine, b.spineChild, 0, 0.95, -0.2, groupRoot, landW * 0.65);
  }

  _animFootL.y = Math.max(_animFootL.y, actor.footRestL.y);
  _animFootR.y = Math.max(_animFootR.y, actor.footRestR.y);
  let swingL = 0;
  let swingR = 0;
  if (crouchW > 0.02) {
    const p = snap.explorerStridePhase;
    const reach = 0.22 * scale * moveW;
    const maxLift = 0.08 * scale * moveW;
    const liftL = Math.max(0, Math.cos(p)) * maxLift;
    const liftR = Math.max(0, Math.cos(p + Math.PI)) * maxLift;
    swingL = maxLift > 0.001 ? liftL / maxLift : 0;
    swingR = maxLift > 0.001 ? liftR / maxLift : 0;
    const walkZL = actor.footRestL.z - Math.sin(p) * reach;
    const walkZR = actor.footRestR.z - Math.sin(p + Math.PI) * reach;
    const standZL = actor.footRestL.z - 0.055 * scale;
    const standZR = actor.footRestR.z + 0.05 * scale;
    const lat = 0.025 * scale * (1 - moveW);
    _crouchFootL.set(actor.footRestL.x - lat, actor.footRestL.y + liftL, standZL + (walkZL - standZL) * moveW);
    _crouchFootR.set(actor.footRestR.x + lat, actor.footRestR.y + liftR, standZR + (walkZR - standZR) * moveW);
    _tgtFootL.lerpVectors(_animFootL, _crouchFootL, crouchW);
    _tgtFootR.lerpVectors(_animFootR, _crouchFootR, crouchW);
  } else {
    _tgtFootL.copy(_animFootL);
    _tgtFootR.copy(_animFootR);
  }

  solveTwoBoneIk(b.thighL, b.calfL, b.footL, _tgtFootL, -0.34, 0.24, -1.0, groupRoot, 0.1 * scale);
  solveTwoBoneIk(b.thighR, b.calfR, b.footR, _tgtFootR, 0.34, 0.24, -1.0, groupRoot, 0.1 * scale);
  const footLockW = Math.max(crouchW, landW * 0.85);
  lockFootFlat(b.footL, _animFootRootQL, footFlatL, footLockW, swingL);
  lockFootFlat(b.footR, _animFootRootQR, footFlatR, footLockW, swingR);

  if (crouchW > 0.02 && b.upperArmL && b.lowerArmL && b.handL && b.upperArmR && b.lowerArmR && b.handR) {
    const halfStance = Math.max(0.11, Math.abs(actor.footRestL.x - actor.pelvisRestPos.x));
    const handOutX = (halfStance + 0.13 + 0.03 * moveW) * scale;
    const liftSwing = Math.abs(Math.sin(snap.explorerStridePhase)) * 0.025 * scale * moveW;
    const handY = footY + legLength * (0.52 + 0.19 * moveW) + liftSwing;
    const armSwing = Math.sin(snap.explorerStridePhase) * 0.14 * scale * moveW;
    const baseZ = (-0.21 + 0.13 * moveW) * scale;
    _crouchHandL.set(actor.pelvisRestPos.x - handOutX, handY, baseZ + armSwing);
    _crouchHandR.set(actor.pelvisRestPos.x + handOutX, handY, baseZ - armSwing);
    _tgtHandL.lerpVectors(_animHandL, _crouchHandL, crouchW);
    _tgtHandR.lerpVectors(_animHandR, _crouchHandR, crouchW);
    solveTwoBoneIk(b.upperArmL, b.lowerArmL, b.handL, _tgtHandL, -0.88, -0.18, 0.58, groupRoot);
    if (!skipRightArm) {
      solveTwoBoneIk(b.upperArmR, b.lowerArmR, b.handR, _tgtHandR, 0.88, -0.18, 0.58, groupRoot);
    }
  }
}