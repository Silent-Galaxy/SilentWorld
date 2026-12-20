import * as THREE from 'three';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { aimBone, type HumanBoneSet } from './ExplorerPoseBinder.ts';
import type { MountSocketRefs } from './RigSockets.ts';

const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _tgt = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _bend = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dirU = new THREE.Vector3();
const _dirL = new THREE.Vector3();
const _hipL = new THREE.Vector3();
const _hipR = new THREE.Vector3();
const _rootQ = new THREE.Quaternion();
const _rootInvQ = new THREE.Quaternion();
const _parentQ = new THREE.Quaternion();
const _parentInvQ = new THREE.Quaternion();
const _deltaQ = new THREE.Quaternion();
const _localQ = new THREE.Quaternion();
const _xAxis = new THREE.Vector3(1, 0, 0);
const _seatPos = new THREE.Vector3();
const _localSeat = new THREE.Vector3();
const _horseEuler = new THREE.Euler(0, 0, 0, 'YXZ');

export function placeRiderOnMount(
  group: THREE.Group,
  snap: WorldSnapshot,
  sockets: MountSocketRefs | undefined,
  offset: number,
  fallbackLocal: THREE.Vector3,
  mountQ: THREE.Quaternion,
  flipYQ: THREE.Quaternion,
  baseX: number,
  baseY: number,
  baseZ: number
): void {
  if (snap.mountKind === 'horse') {
    const h = snap.horse;
    if (sockets) {
      sockets.seat.getWorldPosition(_seatPos);
      sockets.seat.getWorldQuaternion(mountQ);
      mountQ.normalize();
      _localSeat.set(0, -offset, 0).applyQuaternion(mountQ);
      group.position.set(_seatPos.x + _localSeat.x, _seatPos.y + _localSeat.y, _seatPos.z + _localSeat.z);
    } else {
      _horseEuler.set(h.pitchTilt * 0.4, h.yaw, h.bankTilt * 0.45, 'YXZ');
      mountQ.setFromEuler(_horseEuler);
      _localSeat.set(0, 1.5 - offset, 0.02).applyQuaternion(mountQ);
      group.position.set(h.x + _localSeat.x, h.y + _localSeat.y, h.z + _localSeat.z);
    }
    group.quaternion.copy(mountQ).multiply(flipYQ);
    return;
  }
  if (sockets) {
    sockets.seat.getWorldPosition(_seatPos);
    _localSeat.set(0, -offset, 0).applyQuaternion(mountQ);
    group.position.set(_seatPos.x + _localSeat.x, _seatPos.y + _localSeat.y, _seatPos.z + _localSeat.z);
  } else {
    fallbackLocal.applyQuaternion(mountQ);
    group.position.set(baseX + fallbackLocal.x, baseY + fallbackLocal.y, baseZ + fallbackLocal.z);
  }
  group.quaternion.copy(mountQ).multiply(flipYQ);
}

function squarePelvisToSaddle(bones: HumanBoneSet, groupRoot: THREE.Object3D): void {
  const { pelvis, thighL, thighR } = bones;
  if (!pelvis || !pelvis.parent || !thighL || !thighR) return;
  thighL.getWorldPosition(_hipL);
  thighR.getWorldPosition(_hipR);
  groupRoot.getWorldQuaternion(_rootQ);
  _rootInvQ.copy(_rootQ).invert();
  _dirU.subVectors(_hipR, _hipL).applyQuaternion(_rootInvQ);
  _dirU.y = 0;
  if (_dirU.lengthSq() < 1e-6) return;
  _dirU.normalize();
  _deltaQ.setFromUnitVectors(_dirU, _xAxis).premultiply(_rootQ).multiply(_rootInvQ);
  pelvis.parent.getWorldQuaternion(_parentQ);
  _parentInvQ.copy(_parentQ).invert();
  _localQ.copy(_parentInvQ).multiply(_deltaQ).multiply(_parentQ);
  pelvis.quaternion.premultiply(_localQ);
  pelvis.updateMatrixWorld(true);
}

export function solveTwoBoneIk(
  rootBone: THREE.Object3D | undefined,
  midBone: THREE.Object3D | undefined,
  endBone: THREE.Object3D | undefined,
  targetLocal: THREE.Vector3,
  poleX: number,
  poleY: number,
  poleZ: number,
  groupRoot: THREE.Object3D,
  minOutwardX = 0
): void {
  if (!rootBone || !midBone || !endBone) return;
  rootBone.getWorldPosition(_p0);
  midBone.getWorldPosition(_p1);
  endBone.getWorldPosition(_p2);
  groupRoot.worldToLocal(_p0);
  groupRoot.worldToLocal(_p1);
  groupRoot.worldToLocal(_p2);

  const l1 = _p0.distanceTo(_p1);
  const l2 = _p1.distanceTo(_p2);
  if (l1 < 0.04 || l2 < 0.04) return;

  _tgt.copy(targetLocal);
  _axis.subVectors(_tgt, _p0);
  const rawDist = _axis.length();
  const dist = Math.max(Math.abs(l1 - l2) + 0.025, Math.min((l1 + l2) * 0.985, rawDist));
  if (rawDist < 1e-5) return;
  _axis.multiplyScalar(1 / rawDist);
  _tgt.copy(_p0).addScaledVector(_axis, dist);

  _pole.set(poleX, poleY, poleZ).normalize();
  _bend.copy(_pole).addScaledVector(_axis, -_pole.dot(_axis));
  if (_bend.lengthSq() < 1e-5) _bend.set(Math.sign(poleX) || 1, 0, -1);
  _bend.normalize();

  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _mid.copy(_p0).addScaledVector(_axis, cosA * l1).addScaledVector(_bend, sinA * l1);

  if (minOutwardX > 0) {
    const sign = Math.sign(poleX) || 1;
    if (sign < 0 && _mid.x > -minOutwardX) _mid.x = -minOutwardX;
    else if (sign > 0 && _mid.x < minOutwardX) _mid.x = minOutwardX;
  }

  _dirU.subVectors(_mid, _p0).normalize();
  aimBone(rootBone, midBone, _dirU.x, _dirU.y, _dirU.z, groupRoot, 1, false);
  midBone.getWorldPosition(_p1);
  groupRoot.worldToLocal(_p1);
  _dirL.subVectors(_tgt, _p1).normalize();
  aimBone(midBone, endBone, _dirL.x, _dirL.y, _dirL.z, groupRoot, 1, false);
}

const _legTgt = new THREE.Vector3();
const _armTgt = new THREE.Vector3();
const _balTgt = new THREE.Vector3();

export function applyHorseMountedPose(
  bones: HumanBoneSet,
  groupRoot: THREE.Object3D,
  steerRad: number,
  gaitPhase: number,
  speedMs: number,
  grounded: boolean,
  isGallop: boolean,
  rearTimer: number,
  headRelYaw: number,
  headRelPitch: number,
  sockets?: MountSocketRefs,
  firstPerson = false
): void {
  groupRoot.updateMatrixWorld(true);
  squarePelvisToSaddle(bones, groupRoot);

  const absSpd = Math.abs(speedMs);
  const speedRatio = Math.min(1, absSpd / 16);
  const rearMix = rearTimer > 0 ? Math.sin(Math.PI * Math.max(0, 1 - rearTimer / 1.85)) : 0;
  const jumpMix = grounded ? 0 : 1;
  const highJump = jumpMix * Math.max(0, Math.min(1, (absSpd - 6.0) / 8.0));
  const rhythm = grounded && absSpd > 0.6 && rearMix < 0.1
    ? Math.sin(gaitPhase * (isGallop ? 1 : 2)) * (isGallop ? 0.08 : 0.045)
    : 0;
  const turnIntensity = grounded && rearMix < 0.1
    ? Math.min(1, Math.abs(steerRad) * 4.5) * Math.max(0, Math.min(1, (absSpd - 3.2) / 7.5))
    : 0;
  const turnLean = Math.max(-0.34, Math.min(0.34, steerRad * (0.65 + 0.9 * speedRatio))) * (1 - rearMix);
  const fwdLean = -0.1 - speedRatio * 0.24 - rhythm - jumpMix * (0.28 + highJump * 0.22) - rearMix * 0.45;
  const torsoTwist = -turnLean * 0.22;

  aimBone(bones.spine, bones.spineChild, turnLean + torsoTwist, 0.94, fwdLean, groupRoot);
  bones.spine?.updateMatrixWorld(true);

  if (bones.head) {
    const lookX = Math.max(-0.48, Math.min(0.48, turnLean * 0.75 - Math.sin(headRelYaw) * 0.44));
    const lookY = 0.94 + Math.max(-0.2, Math.min(0.2, headRelPitch * 0.35)) + rearMix * 0.12;
    aimBone(bones.head, bones.head.children[0], lookX, lookY, -0.36, groupRoot, 0.6);
  }

  const barrelW = sockets?.barrelHalfWidth ?? 0.31;
  const minFootX = barrelW + 0.045 - rearMix * 0.015;
  const minKneeX = barrelW + 0.055 - rearMix * 0.015;
  const kneeFwd = -0.58 - jumpMix * (0.14 + highJump * 0.12) - rearMix * 0.16;

  if (sockets?.leftFootPeg) {
    sockets.leftFootPeg.getWorldPosition(_legTgt);
    groupRoot.worldToLocal(_legTgt);
    _legTgt.x = Math.min(_legTgt.x, -minFootX);
  } else {
    _legTgt.set(-minFootX, 0.24 + jumpMix * 0.12, -0.02 - jumpMix * 0.12);
  }
  solveTwoBoneIk(bones.thighL, bones.calfL, bones.footL, _legTgt, -0.78, 0.24 + jumpMix * 0.15, kneeFwd, groupRoot, minKneeX);

  if (sockets?.rightFootPeg) {
    sockets.rightFootPeg.getWorldPosition(_legTgt);
    groupRoot.worldToLocal(_legTgt);
    _legTgt.x = Math.max(_legTgt.x, minFootX);
  } else {
    _legTgt.set(minFootX, 0.24 + jumpMix * 0.12, -0.02 - jumpMix * 0.12);
  }
  solveTwoBoneIk(bones.thighR, bones.calfR, bones.footR, _legTgt, 0.78, 0.24 + jumpMix * 0.15, kneeFwd, groupRoot, minKneeX);

  const outerSide = steerRad < 0 ? 1 : -1;
  const solveArm = (side: -1 | 1, grip: THREE.Object3D | undefined, u: THREE.Object3D | undefined, l: THREE.Object3D | undefined, h: THREE.Object3D | undefined): void => {
    if (grip) {
      grip.getWorldPosition(_armTgt);
      groupRoot.worldToLocal(_armTgt);
      if (firstPerson) { _armTgt.y += 0.08; _armTgt.z -= 0.08; }
    } else {
      _armTgt.set(side * 0.11, firstPerson ? 1.06 : 0.98, firstPerson ? -0.48 : -0.38);
    }
    if (turnIntensity > 0.05 && side === outerSide) {
      _balTgt.set(side * 0.36, firstPerson ? 1.12 + rhythm * 0.15 : 0.98 + rhythm * 0.15, firstPerson ? -0.32 : -0.06);
      _armTgt.lerp(_balTgt, turnIntensity * 0.88);
    }
    const elbowPoleZ = side === outerSide ? 0.62 - turnIntensity * 0.25 : 0.62;
    solveTwoBoneIk(u, l, h, _armTgt, side * (0.45 + (side === outerSide ? turnIntensity * 0.2 : 0)), -0.64, elbowPoleZ, groupRoot);
  };

  solveArm(-1, sockets?.leftGrip, bones.upperArmL, bones.lowerArmL, bones.handL);
  solveArm(1, sockets?.rightGrip, bones.upperArmR, bones.lowerArmR, bones.handR);
}