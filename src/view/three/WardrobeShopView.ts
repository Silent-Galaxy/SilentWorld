import * as THREE from 'three';
import { WARDROBE_SITE, WARDROBE_WALLS } from '../../model/world/data/WardrobeConfig.ts';
import { DisposableGroup, flushMergedGroup, pushTiledBox } from './DisposableGroup.ts';

import type { TexturePack } from './TextureLibrary.ts';

export class WardrobeShopView {
  public readonly group = new THREE.Group();
  private readonly res = new DisposableGroup();
  private readonly padRing: THREE.Mesh;
  private readonly shirtInst: THREE.InstancedMesh;

  constructor(textures?: TexturePack) {
    this.group.name = 'wardrobe_boutique_view';
    this.group.position.set(WARDROBE_SITE.x, WARDROBE_SITE.y, WARDROBE_SITE.z);

    const wallMat = this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0xe2ddd4, map: textures?.facade.diff, normalMap: textures?.facade.nor,
      normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.85, metalness: 0.0
    }));
    const timberMat = this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0x9b7352, map: textures?.bark.diff, normalMap: textures?.bark.nor,
      roughness: 0.82, metalness: 0.0
    }));
    const deckMat = this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0xc2c8d0, map: textures?.granite.diff, normalMap: textures?.granite.nor,
      roughnessMap: textures?.granite.arm, roughness: 0.72, metalness: 0.0
    }));
    const roofMat = this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0x3b4858, map: textures?.metal.diff, normalMap: textures?.metal.nor,
      roughnessMap: textures?.metal.arm, roughness: 0.45, metalness: 0.85
    }));
    const awningMat = this.res.trackMat(new THREE.MeshPhysicalMaterial({ color: 0x0284c7, map: textures?.denim.diff ?? textures?.clothWeave.diff, normalMap: textures?.denim.nor ?? textures?.clothWeave.nor, normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.82, metalness: 0.0, sheen: 0.35 }));
    const steelMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, map: textures?.metal.diff, normalMap: textures?.metal.nor, roughnessMap: textures?.metal.arm, roughness: 0.28, metalness: 0.88 }));
    const mirrorMat = this.res.trackMat(new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, roughness: 0.06, metalness: 0.92, clearcoat: 1.0 }));
    const signMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 1.6 }));

    const deckParts: THREE.BufferGeometry[] = [];
    const wallParts: THREE.BufferGeometry[] = [];
    const roofParts: THREE.BufferGeometry[] = [];
    const timberParts: THREE.BufferGeometry[] = [];
    const steelParts: THREE.BufferGeometry[] = [];
    const signParts: THREE.BufferGeometry[] = [];

    pushTiledBox(deckParts, 8.4, 0.08, 7.6, 0, 0.02, 0, 2.0);
    pushTiledBox(deckParts, 0.9, 0.05, 3.8, 4.5, 0.01, 0, 1.8);
    for (const w of WARDROBE_WALLS) pushTiledBox(wallParts, w.width, w.height, w.depth, w.x - WARDROBE_SITE.x, w.height * 0.5, w.z - WARDROBE_SITE.z, 2.4);
    pushTiledBox(roofParts, 9.2, 0.26, 8.4, 0, 3.53, 0, 2.6);
    pushTiledBox(signParts, 0.14, 0.36, 3.6, 4.28, 3.68, 0, 1.0);
    pushTiledBox(signParts, 0.08, 0.08, 6.2, 0, 3.35, 0, 1.0);

    this.res.addBox(this.group, 1.15, 0.14, 4.4, 4.55, 3.12, 0, awningMat);
    const rug = new THREE.Mesh(this.res.trackGeo(new THREE.CylinderGeometry(1.35, 1.38, 0.04, 24)), awningMat);
    rug.position.set(0, 0.07, 0);
    rug.receiveShadow = true;
    const ringGeo = this.res.trackGeo(new THREE.RingGeometry(1.42, 1.62, 28));
    ringGeo.rotateX(-Math.PI / 2);
    this.padRing = new THREE.Mesh(ringGeo, signMat);
    this.padRing.position.set(0, 0.075, 0);
    this.group.add(rug, this.padRing);

    pushTiledBox(timberParts, 0.12, 2.3, 1.85, -3.9, 1.35, 0, 1.5);
    pushTiledBox(timberParts, 1.1, 0.96, 1.7, -2.7, 0.5, 2.2, 1.5);
    this.res.addBox(this.group, 0.05, 2.1, 1.62, -3.82, 1.35, 0, mirrorMat, false);

    const shirtColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xa855f7, 0xf43f5e];
    const shirtGeo = this.res.trackGeo(new THREE.BoxGeometry(0.16, 0.72, 0.36));
    const shirtMat = this.res.trackMat(new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: textures?.fleece.diff ?? textures?.clothWeave.diff, normalMap: textures?.fleece.nor ?? textures?.clothWeave.nor, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.86, metalness: 0.0, sheen: 0.4 }));
    this.shirtInst = new THREE.InstancedMesh(shirtGeo, shirtMat, 12);
    this.shirtInst.receiveShadow = true;
    const cTmp = new THREE.Color();
    const dummy = new THREE.Object3D();
    let si = 0;
    for (const sz of [-2.9, 2.9]) {
      pushTiledBox(steelParts, 3.6, 0.05, 0.05, -0.3, 1.65, sz, 1.0);
      for (const px of [-2.0, 1.4]) pushTiledBox(steelParts, 0.06, 1.65, 0.06, px, 0.85, sz, 1.0);
      for (let i = 0; i < 6; i++) {
        cTmp.setHex(shirtColors[(i + (sz > 0 ? 2 : 0)) % shirtColors.length]);
        dummy.position.set(-1.65 + i * 0.54, 1.24, sz);
        dummy.updateMatrix();
        this.shirtInst.setMatrixAt(si, dummy.matrix);
        this.shirtInst.setColorAt(si++, cTmp);
      }
    }
    this.shirtInst.instanceMatrix.needsUpdate = true;
    if (this.shirtInst.instanceColor) this.shirtInst.instanceColor.needsUpdate = true;
    this.group.add(this.shirtInst);
    flushMergedGroup(this.group, this.res, deckParts, deckMat, false, true);
    flushMergedGroup(this.group, this.res, wallParts, wallMat, true, true);
    flushMergedGroup(this.group, this.res, roofParts, roofMat, true, true);
    flushMergedGroup(this.group, this.res, timberParts, timberMat, true, true);
    flushMergedGroup(this.group, this.res, steelParts, steelMat, false, true);
    flushMergedGroup(this.group, this.res, signParts, signMat, false, false);
  }

  public update(timeSec: number): void {
    this.padRing.scale.setScalar(1 + Math.sin(timeSec * 2.6) * 0.035);
  }

  public dispose(): void {
    this.shirtInst.dispose();
    this.res.dispose();
  }
}