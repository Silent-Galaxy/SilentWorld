import * as THREE from 'three';
import { clamp } from '../../core/MathUtils.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { aimBone, type HumanBoneSet } from './ExplorerPoseBinder.ts';
import type { SculptedExplorerRig } from './ExplorerSculptBuilder.ts';

const FLY_COUNT = 3;

export class ExplorerAfkEffects {
  public readonly group = new THREE.Group();
  private readonly flyGeo: THREE.BufferGeometry;
  private readonly flyMat: THREE.MeshBasicMaterial;
  private readonly flyMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();

  constructor() {
    this.flyGeo = new THREE.SphereGeometry(0.011, 5, 4);
    this.flyMat = new THREE.MeshBasicMaterial({ color: 0x16161a });
    this.flyMesh = new THREE.InstancedMesh(this.flyGeo, this.flyMat, FLY_COUNT);
    this.flyMesh.frustumCulled = false;
    this.flyMesh.visible = false;
    this.group.add(this.flyMesh);
  }

  public updateFlies(snap: WorldSnapshot, clock: number): void {
    const feeding = Boolean(snap.carrot && !snap.carrot.feederNpcId && snap.carrot.offerWeight > 0.02);
    const active = snap.mountKind === 'foot' && snap.thirdPerson && snap.explorerAfkTime > 3.8 && !feeding;
    this.flyMesh.visible = active;
    if (!active) return;

    const cycle = (snap.explorerAfkTime - 3.8) % 12.0;
    const swatBurst = cycle < 2.6 ? Math.max(0, Math.sin(cycle * 5.2)) * 0.45 : 0;
    const fade = clamp((snap.explorerAfkTime - 3.8) / 0.8, 0, 1);

    for (let i = 0; i < FLY_COUNT; i++) {
      const t = clock * (4.4 + i * 1.1) + i * 2.1;
      const baseH = i === 0 ? 1.65 : i === 1 ? 1.44 : 1.24;
      const rad = 0.24 + i * 0.06 + swatBurst * (i === 0 ? 0.48 : 0.15);
      const ox = Math.sin(t * 1.3) * rad + Math.cos(t * 2.9) * 0.06;
      const oy = baseH + Math.sin(t * 2.7) * 0.09 + swatBurst * 0.16;
      const oz = Math.cos(t * 1.1) * rad + Math.sin(t * 2.3) * 0.06;
      this.dummy.position.set(snap.x + ox, snap.y + oy, snap.z + oz);
      this.dummy.scale.set(fade * 1.3, fade * 0.85, fade * 1.3);
      this.dummy.updateMatrix();
      this.flyMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.flyMesh.instanceMatrix.needsUpdate = true;
  }

  public applyGlbPose(bones: HumanBoneSet, groupRoot: THREE.Object3D, afkTime: number): void {
    if (afkTime <= 4.0) return;
    const wIn = clamp((afkTime - 4.0) / 0.5, 0, 1);
    const c = (afkTime - 4.0) % 12.0;
    if (c >= 10.6) return;

    const segFade = (start: number, end: number): number => {
      if (c < start || c > end) return 0;
      return wIn * Math.min(1, (c - start) / 0.28) * Math.min(1, (end - c) / 0.28);
    };

    groupRoot.updateMatrixWorld(true);

    const swatW = segFade(0, 2.7);
    if (swatW > 0.02) {
      const wave = Math.sin(c * 9.5);
      aimBone(bones.head, bones.head?.children[0], 0.14 * wave, 0.96, -0.25, groupRoot, swatW * 0.65);
      aimBone(bones.upperArmR, bones.lowerArmR, 0.42 + wave * 0.14, 0.22, -0.88, groupRoot, swatW);
      aimBone(bones.lowerArmR, bones.handR, -0.32 + wave * 0.28, 0.86, -0.36, groupRoot, swatW);
      return;
    }

    const chestBrushW = segFade(2.7, 5.4);
    if (chestBrushW > 0.02) {
      const rub = Math.sin((c - 2.7) * 6.8);
      aimBone(bones.head, bones.head?.children[0], -0.24, 0.82, -0.52, groupRoot, chestBrushW * 0.55);
      aimBone(bones.upperArmR, bones.lowerArmR, -0.22, -0.42 + rub * 0.14, -0.88, groupRoot, chestBrushW);
      aimBone(bones.lowerArmR, bones.handR, -0.68, 0.34 + rub * 0.32, -0.65, groupRoot, chestBrushW);
      return;
    }

    const armBrushW = segFade(5.4, 8.0);
    if (armBrushW > 0.02) {
      const wipe = Math.sin((c - 5.4) * 6.4);
      aimBone(bones.head, bones.head?.children[0], 0.25, 0.84, -0.48, groupRoot, armBrushW * 0.55);
      aimBone(bones.upperArmL, bones.lowerArmL, 0.26, -0.46 + wipe * 0.12, -0.84, groupRoot, armBrushW);
      aimBone(bones.lowerArmL, bones.handL, 0.62, 0.22 + wipe * 0.3, -0.74, groupRoot, armBrushW);
      aimBone(bones.upperArmR, bones.lowerArmR, 0.16, -0.78, -0.6, groupRoot, armBrushW * 0.75);
      return;
    }

    const browW = segFade(8.0, 10.6);
    if (browW > 0.02) {
      const sweep = Math.sin((c - 8.0) * 4.5);
      aimBone(bones.upperArmR, bones.lowerArmR, 0.22 + sweep * 0.16, 0.14, -0.96, groupRoot, browW);
      aimBone(bones.lowerArmR, bones.handR, -0.18 + sweep * 0.26, 0.92, -0.32, groupRoot, browW);
    }
  }

  public dispose(): void {
    this.flyGeo.dispose();
    this.flyMat.dispose();
  }
}

export function applyFallbackAfkGrooming(rig: SculptedExplorerRig, afkTime: number): void {
  if (afkTime <= 4.0) return;
  const c = (afkTime - 4.0) % 12.0;
  if (c < 2.7) {
    const w = Math.sin(c * 9.5);
    rig.rightArm.upper.rotation.x = 2.0 + w * 0.35;
    rig.rightArm.lower.rotation.x = 0.85 + w * 0.3;
    rig.head.rotation.y = -0.18 * w;
  } else if (c < 5.4) {
    const w = Math.sin((c - 2.7) * 6.8);
    rig.rightArm.upper.rotation.x = 1.05 + w * 0.22;
    rig.rightArm.upper.rotation.z = -0.45;
    rig.rightArm.lower.rotation.x = 1.15;
    rig.head.rotation.x = 0.24;
  } else if (c < 8.0) {
    const w = Math.sin((c - 5.4) * 6.4);
    rig.leftArm.upper.rotation.x = 1.0 + w * 0.24;
    rig.leftArm.upper.rotation.z = 0.45;
    rig.leftArm.lower.rotation.x = 1.05;
    rig.head.rotation.y = -0.22;
  }
}