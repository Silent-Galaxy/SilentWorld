import * as THREE from 'three';
import { MILITARY_BASE, MILITARY_COLLIDER_BOXES } from '../../model/world/data/MilitaryBaseLayout.ts';
import { DisposableGroup } from './DisposableGroup.ts';

export class MilitaryBaseView {
  public readonly group = new THREE.Group();
  private readonly res = new DisposableGroup();
  private readonly radarDish: THREE.Group;

  constructor() {
    this.group.name = 'military_airbase_view';

    const concreteMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x646b73, roughness: 0.9, metalness: 0.0 }));
    const bunkerMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x7c8276, roughness: 0.86, metalness: 0.0 }));
    const darkSteelMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x2a333d, roughness: 0.45, metalness: 0.72 }));
    const hangarMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x4b5848, roughness: 0.78, metalness: 0.15 }));
    const barrierMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x8b9199, roughness: 0.92, metalness: 0.0 }));
    const paintYellow = this.res.trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    const paintWhite = this.res.trackMat(new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
    const beaconMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x22c55e, emissiveIntensity: 2.0 }));
    const glassMat = this.res.trackMat(new THREE.MeshPhysicalMaterial({ color: 0x1e3a5f, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.45 }));

    for (const b of MILITARY_COLLIDER_BOXES) {
      if (b.id === 'ramp') {
        const ramp = this.res.addBox(this.group, b.w, b.h, b.d, b.x, b.y, b.z, concreteMat);
        ramp.rotation.x = b.rx ?? 0;
        for (const sx of [-3.25, 3.25]) {
          const edge = this.res.addBox(this.group, 0.28, 0.06, b.d, b.x + sx, b.y + 0.18, b.z, paintYellow, false);
          edge.rotation.x = b.rx ?? 0;
        }
        continue;
      }
      const mat = b.id === 'hq' ? bunkerMat : b.id.startsWith('hangar') ? hangarMat : b.id === 'tower' ? bunkerMat : barrierMat;
      this.res.addBox(this.group, b.w, b.h, b.d, b.x, b.y, b.z, mat);
    }

    // Rooftop Helipad circle & "H" emblem on top of HQ (y = 4.04)
    const cx = MILITARY_BASE.x;
    const cz = MILITARY_BASE.z;
    const ry = MILITARY_BASE.roofY + 0.025;
    const ringGeo = this.res.trackGeo(new THREE.RingGeometry(5.6, 6.25, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, paintYellow);
    ring.position.set(cx, ry, cz);
    this.group.add(ring);

    this.res.addBox(this.group, 0.75, 0.03, 5.2, cx - 1.65, ry, cz, paintYellow, false);
    this.res.addBox(this.group, 0.75, 0.03, 5.2, cx + 1.65, ry, cz, paintYellow, false);
    this.res.addBox(this.group, 3.3, 0.03, 0.75, cx, ry, cz, paintYellow, false);

    // Rooftop parapet curbs (South ramp edge left open) & corner helipad lights
    this.res.addBox(this.group, 20, 0.45, 0.4, cx, MILITARY_BASE.roofY + 0.22, cz - 9.8, concreteMat);
    this.res.addBox(this.group, 0.4, 0.45, 20, cx - 9.8, MILITARY_BASE.roofY + 0.22, cz, concreteMat);
    this.res.addBox(this.group, 0.4, 0.45, 20, cx + 9.8, MILITARY_BASE.roofY + 0.22, cz, concreteMat);
    this.res.addBox(this.group, 6.5, 0.45, 0.4, cx - 6.75, MILITARY_BASE.roofY + 0.22, cz + 9.8, concreteMat);
    this.res.addBox(this.group, 6.5, 0.45, 0.4, cx + 6.75, MILITARY_BASE.roofY + 0.22, cz + 9.8, concreteMat);

    for (const [lx, lz] of [[-8.6, -8.6], [8.6, -8.6], [-8.6, 8.6], [8.6, 8.6]] as const) {
      this.res.addBox(this.group, 0.28, 0.22, 0.28, cx + lx, MILITARY_BASE.roofY + 0.12, cz + lz, beaconMat, false);
    }

    // NW Watchtower observation cab & rotating radar dish
    this.res.addBox(this.group, 5.0, 1.8, 5.0, 158, 9.94, -204, glassMat, false);
    this.res.addBox(this.group, 5.6, 0.35, 5.6, 158, 11.0, -204, darkSteelMat);
    this.radarDish = new THREE.Group();
    this.radarDish.position.set(158, 12.1, -204);
    this.res.addBox(this.radarDish, 0.22, 1.5, 0.22, 0, -0.45, 0, darkSteelMat, false);
    this.res.addBox(this.radarDish, 2.4, 0.9, 0.24, 0, 0.35, 0, darkSteelMat, false);
    this.group.add(this.radarDish);

    // West runway / taxiway strip inside military apron
    this.res.addBox(this.group, 10.5, 0.03, 44, 161, 0.055, -180, darkSteelMat, false);
    for (let rz = -198; rz <= -162; rz += 6) {
      this.res.addBox(this.group, 0.45, 0.035, 2.8, 161, 0.065, rz, paintWhite, false);
    }

    // South security gate pillars
    for (const gx of [176, 190]) {
      this.res.addBox(this.group, 0.9, 2.6, 0.9, gx, 1.34, -157, darkSteelMat);
      this.res.addBox(this.group, 0.5, 0.3, 0.5, gx, 2.75, -157, beaconMat, false);
    }
  }

  public update(timeSec: number): void {
    this.radarDish.rotation.y = timeSec * 0.95;
  }

  public dispose(): void {
    this.res.dispose();
  }
}