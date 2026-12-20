import * as THREE from 'three';
import type { WorldSnapshot } from '../../model/world/WorldTypes.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import type { ExplorerVisual } from './ExplorerMeshFactory.ts';
import type { HorseVisual } from './HorseMeshFactory.ts';
import type { NpcHumanViews } from './NpcHumanViews.ts';

export class CarrotPropView {
  public readonly group = new THREE.Group();
  private readonly res = new DisposableGroup();
  private readonly stemPivot = new THREE.Group();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly fwd = new THREE.Vector3();
  private clock = 0;

  constructor(onAttachCsm?: (obj: THREE.Object3D) => void) {
    const bodyMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.58, metalness: 0.0 }));
    const leafMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72, metalness: 0.0 }));

    const bodyGeo = this.res.trackGeo(new THREE.ConeGeometry(0.042, 0.27, 10));
    bodyGeo.rotateX(Math.PI * 0.5);
    bodyGeo.translate(0, 0, 0.135);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = false;

    const leafGeo = this.res.trackGeo(new THREE.ConeGeometry(0.024, 0.1, 6));
    leafGeo.rotateX(-Math.PI * 0.45);
    for (const ang of [-0.35, 0, 0.35]) {
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(Math.sin(ang) * 0.02, 0.012, -0.03);
      leaf.rotation.y = ang;
      this.stemPivot.add(leaf);
    }
    this.stemPivot.add(body);
    this.group.add(this.stemPivot);
    this.group.visible = false;
    onAttachCsm?.(this.group);
  }

  public sync(
    carrot: WorldSnapshot['carrot'],
    explorer: ExplorerVisual | null,
    npcHumans: NpcHumanViews | null,
    horse: HorseVisual | undefined,
    dt: number
  ): void {
    this.clock += dt;
    if (!carrot) {
      this.group.visible = false;
      return;
    }

    const biteSteps = Math.floor(carrot.biteProgress * 4.5) / 4.5;
    const lenScale = Math.max(0.14, 1 - biteSteps * 0.85);
    this.stemPivot.scale.set(1, 1, lenScale);

    if (carrot.stage === 'chewing' && horse?.getMouthPose(this.pos, this.quat)) {
      this.group.visible = true;
      const chomp = Math.abs(Math.sin(this.clock * 15)) * 0.022;
      this.fwd.set(0, -0.02 + chomp, 0.03).applyQuaternion(this.quat);
      this.group.position.copy(this.pos).add(this.fwd);
      this.group.quaternion.copy(this.quat);
      this.stemPivot.rotation.set(0.2 + chomp * 4, 0.12, 0);
      return;
    }

    const hasHand = carrot.feederNpcId
      ? npcHumans?.getRightHandPose(carrot.feederNpcId, this.pos, this.quat)
      : explorer?.getRightHandPose(this.pos, this.quat);
    this.group.visible = true;
    if (hasHand) {
      this.fwd.set(carrot.handX - this.pos.x, 0, carrot.handZ - this.pos.z);
      if (this.fwd.lengthSq() > 1e-5) this.fwd.normalize();
      else this.fwd.set(0, 0, 1);
      this.group.position.copy(this.pos).addScaledVector(this.fwd, 0.045);
      this.group.position.y += 0.045;
      this.group.lookAt(
        this.group.position.x + this.fwd.x,
        this.group.position.y + 0.42,
        this.group.position.z + this.fwd.z
      );
    } else {
      this.group.position.set(carrot.handX, carrot.handY, carrot.handZ);
      this.group.rotation.set(0.35, 0, 0);
    }
    this.stemPivot.rotation.set(0, 0, 0);
  }

  public dispose(): void {
    this.res.dispose();
  }
}