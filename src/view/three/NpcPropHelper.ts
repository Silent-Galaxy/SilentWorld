import * as THREE from 'three';
import { damp } from '../../core/MathUtils.ts';
import { sampleWorldGroundHeight } from '../../model/world/data/MilitaryBaseLayout.ts';
import type { NpcPersonSnapshot } from '../../model/world/TrafficAndNpcModel.ts';
import type { BroomPropSnapshot } from '../../model/world/WorldTypes.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import { aimBone, type HumanBoneSet } from './ExplorerPoseBinder.ts';
import type { MaterialPalette } from './MaterialPalette.ts';

const UP_VEC = new THREE.Vector3(0, 1, 0);

export class BroomPropView {
  public readonly group = new THREE.Group();
  private readonly res = new DisposableGroup();
  private readonly localBot = new THREE.Vector3();
  private readonly localTop = new THREE.Vector3();
  private readonly worldBot = new THREE.Vector3();
  private readonly worldTop = new THREE.Vector3();
  private readonly dirVec = new THREE.Vector3();
  private readonly npcQuat = new THREE.Quaternion();
  private readonly npcEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private sweepBlend = 0;

  constructor(onAttachCsm?: (obj: THREE.Object3D) => void, palette?: MaterialPalette) {
    const woodMat = palette?.landmarks.timber ?? this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x85552a, roughness: 0.8, metalness: 0.0 }));
    const capMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2a1a, roughness: 0.78, metalness: 0.0 }));
    const strawMat = palette?.landmarks.hay ?? this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xd1aa4e, roughness: 0.94, metalness: 0.0 }));

    const handle = new THREE.Mesh(this.res.trackGeo(new THREE.CylinderGeometry(0.015, 0.016, 1.24, 8)), woodMat);
    handle.position.y = 0.72;
    const block = new THREE.Mesh(this.res.trackGeo(new THREE.BoxGeometry(0.32, 0.06, 0.072)), capMat);
    block.position.y = 0.11;
    const bristle = new THREE.Mesh(this.res.trackGeo(new THREE.BoxGeometry(0.35, 0.11, 0.058)), strawMat);
    bristle.position.y = 0.03;

    this.group.add(handle, block, bristle);
    onAttachCsm?.(this.group);
  }

  public sync(broom: BroomPropSnapshot, humans: readonly NpcPersonSnapshot[], dt: number): void {
    const holder = broom.holderNpcId ? humans.find((h) => h.id === broom.holderNpcId) : undefined;
    if (!holder) {
      this.sweepBlend = 0;
      this.group.position.set(broom.x, sampleWorldGroundHeight(broom.x, broom.z) + 0.04, broom.z);
      this.group.rotation.set(0.09, 0.35, -0.06);
      return;
    }

    const sweeping = broom.active || holder.activity === 'sweep';
    this.sweepBlend = damp(this.sweepBlend, sweeping ? 1 : 0, 9, dt);
    const b = this.sweepBlend;
    const sw = Math.sin(holder.phaseClock * 7.5);
    const stride = holder.speed > 0.25 ? Math.sin(holder.stridePhase) * 0.08 : 0;

    // Interpolate bristles & top-grip strictly outside the torso (-Z forward, +X right).
    this.localBot.set(
      0.34 + (sw * 0.24 - 0.34) * b,
      0.24 + (0.03 + Math.abs(sw) * 0.02 - 0.24) * b,
      -0.38 - stride + (-0.78 - (-0.38 - stride)) * b
    );
    this.localTop.set(
      0.33 + (0.14 + sw * 0.1 - 0.33) * b,
      1.02 + (0.98 - 1.02) * b,
      -0.33 + (-0.42 - -0.33) * b
    );

    this.npcEuler.set(0, holder.yaw, 0);
    this.npcQuat.setFromEuler(this.npcEuler);
    this.worldBot.copy(this.localBot).applyQuaternion(this.npcQuat).add(this.dirVec.set(holder.x, holder.y, holder.z));
    this.worldTop.copy(this.localTop).applyQuaternion(this.npcQuat).add(this.dirVec);

    this.dirVec.subVectors(this.worldTop, this.worldBot).normalize();
    this.group.position.copy(this.worldBot);
    this.group.quaternion.setFromUnitVectors(UP_VEC, this.dirVec);
  }

  public dispose(): void {
    this.res.dispose();
  }
}

export function applyNpcUpperBodyPoses(
  bones: HumanBoneSet,
  rootGroup: THREE.Object3D,
  t: number,
  headYaw: number,
  waveW: number,
  chatW: number,
  watchW: number,
  petW: number,
  feedW: number,
  sweepW: number,
  carryBroomW = 0
): void {
  const hasHeadAim = Math.abs(headYaw) > 0.03 && Boolean(bones.head?.children[0]);
  const hasArm = waveW > 0.02 || chatW > 0.02 || watchW > 0.02 || petW > 0.02 || feedW > 0.02 || sweepW > 0.02 || carryBroomW > 0.02;
  if (!hasHeadAim && !hasArm) return;

  rootGroup.updateMatrixWorld(true);
  if (hasHeadAim && bones.head) {
    aimBone(bones.head, bones.head.children[0], -Math.sin(headYaw) * 0.48, 0.94, -0.38, rootGroup, 0.65);
  }
  if (waveW > 0.02) {
    aimBone(bones.upperArmR, bones.lowerArmR, 0.76, 0.36, -0.54, rootGroup, waveW);
    aimBone(bones.lowerArmR, bones.handR, 0.18 + Math.sin(t * 7.0) * 0.38, 0.92, -0.34, rootGroup, waveW);
  }
  if (chatW > 0.02) {
    aimBone(bones.upperArmR, bones.lowerArmR, 0.18, -0.58, -0.78, rootGroup, chatW);
    aimBone(bones.lowerArmR, bones.handR, -0.06, 0.28 + Math.sin(t * 3.4) * 0.22, -0.92, rootGroup, chatW);
    aimBone(bones.upperArmL, bones.lowerArmL, -0.18, -0.62, -0.74, rootGroup, chatW * 0.75);
    aimBone(bones.lowerArmL, bones.handL, 0.08, 0.24 + Math.cos(t * 2.9) * 0.18, -0.92, rootGroup, chatW * 0.75);
  }
  if (watchW > 0.02) {
    aimBone(bones.upperArmR, bones.lowerArmR, 0.34, 0.22, -0.86, rootGroup, watchW);
    aimBone(bones.lowerArmR, bones.handR, -0.22, 0.72, -0.55, rootGroup, watchW);
  }
  if (petW > 0.02) {
    const stroke = Math.sin(t * 3.8) * 0.16;
    aimBone(bones.upperArmR, bones.lowerArmR, 0.14, -0.34, -0.92, rootGroup, petW);
    aimBone(bones.lowerArmR, bones.handR, -0.06, 0.24 + stroke, -0.96, rootGroup, petW);
  }
  if (feedW > 0.02) {
    aimBone(bones.upperArmR, bones.lowerArmR, 0.06, -0.04, -0.98, rootGroup, feedW);
    aimBone(bones.lowerArmR, bones.handR, -0.06, 0.42, -0.9, rootGroup, feedW);
  }
  if (sweepW > 0.02) {
    const sw = Math.sin(t * 7.5) * 0.22;
    aimBone(bones.upperArmR, bones.lowerArmR, 0.08 + sw, -0.36, -0.92, rootGroup, sweepW);
    aimBone(bones.lowerArmR, bones.handR, 0.18 + sw * 0.9, 0.08, -0.96, rootGroup, sweepW);
    aimBone(bones.upperArmL, bones.lowerArmL, -0.14 + sw, -0.44, -0.88, rootGroup, sweepW * 0.9);
    aimBone(bones.lowerArmL, bones.handL, -0.04 + sw * 0.9, 0.14, -0.96, rootGroup, sweepW * 0.9);
  }
  if (carryBroomW > 0.02) {
    aimBone(bones.upperArmR, bones.lowerArmR, 0.36, -0.62, -0.68, rootGroup, carryBroomW);
    aimBone(bones.lowerArmR, bones.handR, 0.14, -0.06, -0.98, rootGroup, carryBroomW);
  }
}