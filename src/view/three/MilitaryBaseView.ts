import * as THREE from 'three';
import { MILITARY_BASE, MILITARY_COLLIDER_BOXES } from '../../model/world/data/MilitaryBaseLayout.ts';
import { DisposableGroup, flushMergedGroup, pushTiledBox } from './DisposableGroup.ts';

import type { TexturePack } from './TextureLibrary.ts';

export class MilitaryBaseView {
  public readonly group = new THREE.Group();
  private readonly res = new DisposableGroup();
  private readonly radarDish: THREE.Group;

  constructor(textures?: TexturePack) {
    this.group.name = 'military_airbase_view';

    const concreteMat = this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0xa4acb5, map: textures?.concrete.diff, normalMap: textures?.concrete.nor,
      roughnessMap: textures?.concrete.arm, roughness: 0.88, metalness: 0.0
    }));
    const bunkerMat = this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0xb6baa8, map: textures?.facade.diff, normalMap: textures?.facade.nor,
      normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.86, metalness: 0.0
    }));
    const darkSteelMat = this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0x45515e, map: textures?.metal.diff, normalMap: textures?.metal.nor,
      roughnessMap: textures?.metal.arm, roughness: 0.45, metalness: 0.8
    }));
    const hangarMat = this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0x62735e, map: textures?.metal.diff, normalMap: textures?.metal.nor,
      roughnessMap: textures?.metal.arm, roughness: 0.65, metalness: 0.55
    }));
    const paintYellow = this.res.trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    const paintWhite = this.res.trackMat(new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
    const beaconMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x22c55e, emissiveIntensity: 2.0 }));
    const glassMat = this.res.trackMat(new THREE.MeshPhysicalMaterial({ color: 0x1e3a5f, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.45 }));

    const concreteParts: THREE.BufferGeometry[] = [];
    const bunkerParts: THREE.BufferGeometry[] = [];
    const hangarParts: THREE.BufferGeometry[] = [];
    const steelParts: THREE.BufferGeometry[] = [];
    const yellowParts: THREE.BufferGeometry[] = [];
    const whiteParts: THREE.BufferGeometry[] = [];
    const beaconParts: THREE.BufferGeometry[] = [];

    for (const b of MILITARY_COLLIDER_BOXES) {
      if (b.id === 'ramp') {
        pushTiledBox(concreteParts, b.w, b.h, b.d, b.x, b.y, b.z, 3.0, b.rx ?? 0);
        for (const sx of [-3.25, 3.25]) pushTiledBox(yellowParts, 0.28, 0.06, b.d, b.x + sx, b.y + 0.18, b.z, 2.0, b.rx ?? 0);
        continue;
      }
      const arr = b.id === 'hq' || b.id === 'tower' ? bunkerParts : b.id.startsWith('hangar') ? hangarParts : concreteParts;
      pushTiledBox(arr, b.w, b.h, b.d, b.x, b.y, b.z, 3.5);
    }

    const cx = MILITARY_BASE.x;
    const cz = MILITARY_BASE.z;
    const ry = MILITARY_BASE.roofY + 0.025;
    const ringGeo = new THREE.RingGeometry(5.6, 6.25, 32);
    ringGeo.rotateX(-Math.PI / 2);
    ringGeo.translate(cx, ry, cz);
    yellowParts.push(ringGeo);

    pushTiledBox(yellowParts, 0.75, 0.03, 5.2, cx - 1.65, ry, cz, 2.0);
    pushTiledBox(yellowParts, 0.75, 0.03, 5.2, cx + 1.65, ry, cz, 2.0);
    pushTiledBox(yellowParts, 3.3, 0.03, 0.75, cx, ry, cz, 2.0);
    pushTiledBox(concreteParts, 20, 0.45, 0.4, cx, MILITARY_BASE.roofY + 0.22, cz - 9.8, 3.0);
    pushTiledBox(concreteParts, 0.4, 0.45, 20, cx - 9.8, MILITARY_BASE.roofY + 0.22, cz, 3.0);
    pushTiledBox(concreteParts, 0.4, 0.45, 20, cx + 9.8, MILITARY_BASE.roofY + 0.22, cz, 3.0);
    pushTiledBox(concreteParts, 6.5, 0.45, 0.4, cx - 6.75, MILITARY_BASE.roofY + 0.22, cz + 9.8, 3.0);
    pushTiledBox(concreteParts, 6.5, 0.45, 0.4, cx + 6.75, MILITARY_BASE.roofY + 0.22, cz + 9.8, 3.0);
    for (const [lx, lz] of [[-8.6, -8.6], [8.6, -8.6], [-8.6, 8.6], [8.6, 8.6]] as const) {
      pushTiledBox(beaconParts, 0.28, 0.22, 0.28, cx + lx, MILITARY_BASE.roofY + 0.12, cz + lz, 1.0);
    }

    this.res.addBox(this.group, 5.0, 1.8, 5.0, 158, 9.94, -204, glassMat, false);
    pushTiledBox(steelParts, 5.6, 0.35, 5.6, 158, 11.0, -204, 2.5);
    pushTiledBox(steelParts, 10.5, 0.03, 44, 161, 0.055, -180, 3.0);
    for (let rz = -198; rz <= -162; rz += 6) pushTiledBox(whiteParts, 0.45, 0.035, 2.8, 161, 0.065, rz, 1.5);
    for (const gx of [176, 190]) {
      pushTiledBox(steelParts, 0.9, 2.6, 0.9, gx, 1.34, -157, 2.0);
      pushTiledBox(beaconParts, 0.5, 0.3, 0.5, gx, 2.75, -157, 1.0);
    }

    flushMergedGroup(this.group, this.res, concreteParts, concreteMat, true, true);
    flushMergedGroup(this.group, this.res, bunkerParts, bunkerMat, true, true);
    flushMergedGroup(this.group, this.res, hangarParts, hangarMat, true, true);
    flushMergedGroup(this.group, this.res, steelParts, darkSteelMat, true, true);
    flushMergedGroup(this.group, this.res, yellowParts, paintYellow, false, false);
    flushMergedGroup(this.group, this.res, whiteParts, paintWhite, false, false);
    flushMergedGroup(this.group, this.res, beaconParts, beaconMat, false, false);

    this.radarDish = new THREE.Group();
    this.radarDish.position.set(158, 12.1, -204);
    this.res.addBox(this.radarDish, 0.22, 1.5, 0.22, 0, -0.45, 0, darkSteelMat, false);
    this.res.addBox(this.radarDish, 2.4, 0.9, 0.24, 0, 0.35, 0, darkSteelMat, false);
    this.group.add(this.radarDish);
  }

  public update(timeSec: number): void {
    this.radarDish.rotation.y = timeSec * 0.95;
  }

  public dispose(): void {
    this.res.dispose();
  }
}