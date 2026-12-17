import * as THREE from 'three';
import { WARDROBE_SITE, WARDROBE_WALLS } from '../../model/world/data/WardrobeConfig.ts';
import { DisposableGroup } from './DisposableGroup.ts';

export class WardrobeShopView {
  public readonly group = new THREE.Group();
  private readonly res = new DisposableGroup();
  private readonly padRing: THREE.Mesh;

  constructor() {
    this.group.name = 'wardrobe_boutique_view';
    this.group.position.set(WARDROBE_SITE.x, WARDROBE_SITE.y, WARDROBE_SITE.z);

    const wallMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xebe6dc, roughness: 0.88, metalness: 0.0 }));
    const timberMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3423, roughness: 0.82, metalness: 0.0 }));
    const deckMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x6f533c, roughness: 0.78, metalness: 0.0 }));
    const roofMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.0 }));
    const awningMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.65, metalness: 0.0 }));
    const steelMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 }));
    const mirrorMat = this.res.trackMat(new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, roughness: 0.06, metalness: 0.92, clearcoat: 1.0 }));
    const signMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 1.6 }));

    // Raised boutique floor & east entrance step
    this.res.addBox(this.group, 8.4, 0.08, 7.6, 0, 0.02, 0, deckMat, false);
    this.res.addBox(this.group, 0.9, 0.05, 3.8, 4.5, 0.01, 0, wallMat, false);

    for (const w of WARDROBE_WALLS) {
      this.res.addBox(this.group, w.width, w.height, w.depth, w.x - WARDROBE_SITE.x, w.height * 0.5, w.z - WARDROBE_SITE.z, wallMat);
    }

    // Overhanging roof, entrance sign bar & blue awning
    this.res.addBox(this.group, 9.2, 0.26, 8.4, 0, 3.53, 0, roofMat);
    this.res.addBox(this.group, 1.15, 0.14, 4.4, 4.55, 3.12, 0, awningMat);
    this.res.addBox(this.group, 0.14, 0.36, 3.6, 4.28, 3.68, 0, signMat, false);
    this.res.addBox(this.group, 0.08, 0.08, 6.2, 0, 3.35, 0, signMat, false);

    // Fitting pedestal & glowing cyan ring at exact center
    const rug = new THREE.Mesh(this.res.trackGeo(new THREE.CylinderGeometry(1.35, 1.38, 0.04, 28)), awningMat);
    rug.position.set(0, 0.07, 0);
    rug.receiveShadow = true;
    const ringGeo = this.res.trackGeo(new THREE.RingGeometry(1.42, 1.62, 32));
    ringGeo.rotateX(-Math.PI / 2);
    this.padRing = new THREE.Mesh(ringGeo, signMat);
    this.padRing.position.set(0, 0.075, 0);
    this.group.add(rug, this.padRing);

    // Full-length dressing mirror on West wall
    this.res.addBox(this.group, 0.12, 2.3, 1.85, -3.9, 1.35, 0, timberMat);
    this.res.addBox(this.group, 0.05, 2.1, 1.62, -3.82, 1.35, 0, mirrorMat, false);

    // Two clothes racks along North and South walls with colorful hanging garments
    const shirtColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xa855f7, 0xf43f5e];
    for (const sz of [-2.9, 2.9]) {
      this.res.addBox(this.group, 3.6, 0.05, 0.05, -0.3, 1.65, sz, steelMat);
      for (const px of [-2.0, 1.4]) this.res.addBox(this.group, 0.06, 1.65, 0.06, px, 0.85, sz, steelMat);
      for (let i = 0; i < 6; i++) {
        const clothMat = this.res.trackMat(new THREE.MeshPhysicalMaterial({
          color: shirtColors[(i + (sz > 0 ? 2 : 0)) % shirtColors.length],
          roughness: 0.86,
          metalness: 0.0,
          sheen: 0.35
        }));
        this.res.addBox(this.group, 0.16, 0.72, 0.36, -1.65 + i * 0.54, 1.24, sz, clothMat);
      }
    }

    // Checkout counter near back corner
    this.res.addBox(this.group, 1.1, 0.96, 1.7, -2.7, 0.5, 2.2, timberMat);
  }

  public update(timeSec: number): void {
    this.padRing.scale.setScalar(1 + Math.sin(timeSec * 2.6) * 0.035);
  }

  public dispose(): void {
    this.res.dispose();
  }
}