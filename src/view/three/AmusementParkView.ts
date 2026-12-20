import * as THREE from 'three';
import { AMUSEMENT_COLLIDER_BOXES, AMUSEMENT_PARK, AMUSEMENT_STALLS } from '../../model/world/data/AmusementParkLayout.ts';
import { animateParkRides, buildParkRides, type ParkRidePalette, type ParkRideRefs } from './AmusementParkRides.ts';
import { DisposableGroup, flushMergedGroup, pushTiledBox } from './DisposableGroup.ts';
import type { MaterialPalette } from './MaterialPalette.ts';
import type { TexturePack } from './TextureLibrary.ts';

export class AmusementParkView {
  public readonly group = new THREE.Group();
  private readonly res = new DisposableGroup();
  private readonly rides: ParkRideRefs;

  constructor(textures?: TexturePack, palette?: MaterialPalette) {
    this.group.name = 'amusement_park_view';
    const gy = AMUSEMENT_PARK.groundY;
    const cx = AMUSEMENT_PARK.x;
    const cz = AMUSEMENT_PARK.z;
    const lm = palette?.landmarks;

    const concrete = lm?.concrete ?? this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0xaeb4bd, map: textures?.concrete.diff, normalMap: textures?.concrete.nor, roughness: 0.88, metalness: 0.0
    }));
    const brick = lm?.redBrick ?? this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0xc28a74, map: textures?.redBrick.diff, normalMap: textures?.redBrick.nor, roughness: 0.86, metalness: 0.0
    }));
    const timber = lm?.timber ?? this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0xa47c58, map: textures?.bark.diff, normalMap: textures?.bark.nor, roughness: 0.88, metalness: 0.0
    }));
    const steel = lm?.metal ?? this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0x5c6875, map: textures?.metal.diff, normalMap: textures?.metal.nor, roughness: 0.48, metalness: 0.85
    }));
    const cream = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xdcd8cf, roughness: 0.48, metalness: 0.0 }));
    const crimson = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xcf3644, roughness: 0.42, metalness: 0.0 }));
    const cobalt = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x2663c7, roughness: 0.42, metalness: 0.0 }));
    const amber = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xd99b1e, roughness: 0.38, metalness: 0.0 }));
    const emerald = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x1b9668, roughness: 0.42, metalness: 0.0 }));
    const bulb = this.res.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));

    const ridePalette: ParkRidePalette = { steel, concrete, timber, cream, crimson, cobalt, amber, emerald, bulb };
    this.rides = buildParkRides(this.group, this.res, ridePalette);

    const wallParts: THREE.BufferGeometry[] = [];
    const brickParts: THREE.BufferGeometry[] = [];
    const timberParts: THREE.BufferGeometry[] = [];
    const steelParts: THREE.BufferGeometry[] = [];
    const creamParts: THREE.BufferGeometry[] = [];
    const bulbPositions: [number, number, number, number][] = [];

    for (const b of AMUSEMENT_COLLIDER_BOXES) {
      if (b.id.startsWith('park_wall_')) {
        pushTiledBox(brickParts, b.w, b.h, b.d, b.x, b.y, b.z, 2.5);
        pushTiledBox(creamParts, b.w + 0.14, 0.16, b.d + 0.14, b.x, b.y + b.h * 0.5 + 0.08, b.z, 2.5);
      } else if (b.id.startsWith('park_gate_w_')) {
        pushTiledBox(brickParts, b.w, b.h, b.d, b.x, b.y, b.z, 2.2);
        pushTiledBox(creamParts, 2.1, 0.55, 2.1, b.x, gy + b.h + 0.25, b.z, 2.0);
      } else if (b.id === 'park_ticket_booth') {
        pushTiledBox(creamParts, b.w, b.h, b.d, b.x, b.y, b.z, 2.0);
        pushTiledBox(timberParts, b.w + 0.5, 0.22, b.d + 0.5, b.x, gy + b.h + 0.12, b.z, 2.0);
      }
    }

    // Grand West Entrance Arch lintel & star banner facing city approach
    pushTiledBox(creamParts, 1.5, 1.9, 15.2, cx - 50, gy + 8.3, cz, 2.5);
    this.res.addBox(this.group, 1.7, 0.55, 15.6, cx - 50, gy + 9.45, cz, crimson, false);
    this.res.addBox(this.group, 1.6, 0.35, 15.4, cx - 50, gy + 7.25, cz, amber, false);
    for (let z = cz - 6.5; z <= cz + 6.5; z += 1.625) {
      bulbPositions.push([cx - 50.95, gy + 8.3, z, 0xffe082], [cx - 49.05, gy + 8.3, z, 0x67e8f9]);
    }

    // Central open flush star plaza & wide cross promenades
    const plazaDisk = new THREE.Mesh(this.res.trackGeo(new THREE.CircleGeometry(10.5, 32)), cream);
    plazaDisk.rotation.x = -Math.PI / 2;
    plazaDisk.position.set(cx, gy + 0.04, cz);
    plazaDisk.receiveShadow = true;
    const plazaRing = new THREE.Mesh(this.res.trackGeo(new THREE.RingGeometry(8.2, 9.2, 32)), crimson);
    plazaRing.rotation.x = -Math.PI / 2;
    plazaRing.position.set(cx, gy + 0.055, cz);
    const promenadeEW = new THREE.Mesh(this.res.trackGeo(new THREE.PlaneGeometry(88, 7.2)), concrete);
    promenadeEW.rotation.x = -Math.PI / 2;
    promenadeEW.position.set(cx - 6, gy + 0.03, cz);
    promenadeEW.receiveShadow = true;
    const promenadeNS = new THREE.Mesh(this.res.trackGeo(new THREE.PlaneGeometry(7.2, 84)), concrete);
    promenadeNS.rotation.x = -Math.PI / 2;
    promenadeNS.position.set(cx, gy + 0.03, cz);
    promenadeNS.receiveShadow = true;
    this.group.add(plazaDisk, plazaRing, promenadeEW, promenadeNS);

    // 3 Carnival stalls along the North terrace
    for (const s of AMUSEMENT_STALLS) {
      const accent = this.res.trackMat(new THREE.MeshStandardMaterial({ color: s.accentHex, roughness: 0.45, metalness: 0.0 }));
      pushTiledBox(timberParts, 5.8, 1.15, 3.8, s.x, gy + 0.58, s.z, 2.0);
      pushTiledBox(creamParts, 5.6, 2.0, 0.35, s.x, gy + 2.15, s.z - 1.75, 2.0);
      for (const ox of [-2.75, 2.75]) pushTiledBox(timberParts, 0.22, 3.2, 0.22, s.x + ox, gy + 1.6, s.z + 1.75, 1.5);
      this.res.addBox(this.group, 6.4, 0.28, 4.6, s.x, gy + 3.45, s.z + 0.1, accent, true);
      for (let bx = -2.4; bx <= 2.41; bx += 1.2) bulbPositions.push([s.x + bx, gy + 3.3, s.z + 2.38, 0xfef08a]);
    }

    // Festive lamp posts & park benches around the promenade (outside spawn area)
    const lampSpots: readonly [number, number][] = [
      [cx - 12, cz - 10], [cx + 12, cz - 10], [cx - 12, cz + 10], [cx + 12, cz + 10],
      [cx - 32, cz - 6.5], [cx - 32, cz + 6.5], [cx - 6, cz + 38], [cx + 6, cz + 38]
    ];
    for (const [lx, lz] of lampSpots) {
      pushTiledBox(steelParts, 0.22, 5.2, 0.22, lx, gy + 2.6, lz, 2.0);
      bulbPositions.push([lx, gy + 5.45, lz, 0xffe49c]);
    }
    const benchSpots: readonly [number, number, number][] = [
      [cx - 14, cz - 5.2, 0], [cx + 14, cz - 5.2, 0], [cx - 14, cz + 5.2, 0], [cx + 14, cz + 5.2, 0],
      [cx - 5.2, cz - 16, Math.PI / 2], [cx + 5.2, cz - 16, Math.PI / 2]
    ];
    for (const [bx, bz, ry] of benchSpots) {
      pushTiledBox(timberParts, 2.2, 0.12, 0.65, bx, gy + 0.48, bz, 1.5, 0, ry);
      pushTiledBox(timberParts, 2.2, 0.45, 0.1, bx, gy + 0.78, bz + (ry === 0 ? -0.28 : 0), 1.5, 0, ry);
    }

    flushMergedGroup(this.group, this.res, wallParts, concrete, true, true);
    flushMergedGroup(this.group, this.res, brickParts, brick, true, true);
    flushMergedGroup(this.group, this.res, timberParts, timber, true, true);
    flushMergedGroup(this.group, this.res, steelParts, steel, true, true);
    flushMergedGroup(this.group, this.res, creamParts, cream, true, true);

    const bulbGeo = this.res.trackGeo(new THREE.SphereGeometry(0.24, 7, 6));
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulb, bulbPositions.length);
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    for (let i = 0; i < bulbPositions.length; i++) {
      const [bx, by, bz, hex] = bulbPositions[i];
      m.makeTranslation(bx, by, bz);
      bulbInst.setMatrixAt(i, m);
      col.setHex(hex);
      bulbInst.setColorAt(i, col);
    }
    bulbInst.instanceMatrix.needsUpdate = true;
    if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true;
    bulbInst.userData.csmReady = true;
    this.group.add(bulbInst);
  }

  public update(timeSec: number): void {
    animateParkRides(this.rides, timeSec);
  }

  public dispose(): void {
    this.res.dispose();
  }
}