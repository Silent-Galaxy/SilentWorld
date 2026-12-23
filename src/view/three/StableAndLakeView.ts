import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { sampleWorldGroundHeight } from '../../model/world/data/MilitaryBaseLayout.ts';
import { BROOM_STAND_POS, STABLE_HAY_SPOTS, STABLE_PADDOCK_BOUNDS, STABLE_WATER_SPOTS } from '../../model/world/data/StableLayout.ts';
import { DisposableGroup, flushMergedGroup, pushTiledBox } from './DisposableGroup.ts';
import { createLandmarkMaterials, type LandmarkMaterialSet } from './LandmarkMaterials.ts';
import type { MaterialPalette } from './MaterialPalette.ts';
import { buildOasisLake, type OasisLakeRuntime } from './OasisLakeHelper.ts';
import type { TexturePack } from './TextureLibrary.ts';

export class StableAndLakeView {
  public readonly group = new THREE.Group();
  private readonly stableGroup = new THREE.Group();
  private readonly lakeGroup = new THREE.Group();
  private readonly res = new DisposableGroup();
  private readonly ownedMats: LandmarkMaterialSet | null = null;
  private readonly cullSphere = new THREE.Sphere();
  private readonly isMobile = isMobileDevice();

  private readonly textures?: TexturePack;
  private readonly lakeRuntime: OasisLakeRuntime;
  private lastTimeSec = -1;

  constructor(textures?: TexturePack, palette?: MaterialPalette) {
    this.textures = textures;
    this.group.name = 'stable_and_lake';
    let mats = palette?.landmarks;
    if (!mats && textures) {
      this.ownedMats = createLandmarkMaterials(textures);
      mats = this.ownedMats;
    }
    this.group.add(this.stableGroup, this.lakeGroup);
    this.buildStable(mats);
    this.lakeRuntime = buildOasisLake(this.lakeGroup, this.res, -340, -110, this.textures, mats);
  }

  private fallbackStd(color: number, roughness: number, metalness = 0.0): THREE.MeshStandardMaterial {
    return this.res.trackMat(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  }

  private buildStable(mats?: LandmarkMaterialSet): void {
    const stable = this.stableGroup;

    const timber = mats?.timber ?? this.fallbackStd(0xa47c58, 0.88);
    const barnBrick = mats?.redBrick ?? this.fallbackStd(0xd6b09c, 0.86);
    const roofMat = mats?.metal ?? this.fallbackStd(0x5c6875, 0.52, 0.85);
    const floorMat = mats?.granite ?? this.fallbackStd(0x9aa1a8, 0.84);
    const hayMat = mats?.hay ?? this.fallbackStd(0xc9a648, 0.94);
    const waterMat = mats?.water ?? this.res.trackMat(new THREE.MeshPhysicalMaterial({
      color: 0x1a687e, roughness: 0.06, metalness: 0.0, clearcoat: 1.0, transparent: true, opacity: 0.86
    }));

    const timberParts: THREE.BufferGeometry[] = [];
    const brickParts: THREE.BufferGeometry[] = [];
    const roofParts: THREE.BufferGeometry[] = [];
    const floorParts: THREE.BufferGeometry[] = [];
    const hayParts: THREE.BufferGeometry[] = [];
    const waterParts: THREE.BufferGeometry[] = [];

    const barnY = sampleWorldGroundHeight(60.2, 25.65);
    pushTiledBox(floorParts, 6.8, 0.06, 15.2, 60.2, barnY + 0.02, 25.65, 2.2);
    pushTiledBox(brickParts, 0.4, 3.4, 15.4, 63.56, barnY + 1.7, 25.65, 2.2);
    pushTiledBox(brickParts, 6.7, 3.4, 0.4, 60.21, barnY + 1.7, 18.15, 2.2);
    pushTiledBox(brickParts, 6.7, 3.4, 0.4, 60.21, barnY + 1.7, 33.15, 2.2);
    for (const pz of [18.15, 23.15, 28.15, 33.15]) {
      pushTiledBox(timberParts, 0.26, 3.4, 0.26, 56.86, barnY + 1.7, pz, 1.5);
      if (pz > 18.2 && pz < 33.1) pushTiledBox(timberParts, 4.8, 1.3, 0.16, 60.96, barnY + 0.65, pz, 2.0);
    }
    pushTiledBox(roofParts, 8.2, 0.26, 16.4, 60.2, barnY + 3.65, 25.65, 2.5, 0, 0, 0.14);

    for (let i = 0; i < STABLE_HAY_SPOTS.length; i++) {
      const h = STABLE_HAY_SPOTS[i];
      const hy = sampleWorldGroundHeight(h.x, h.z);
      pushTiledBox(hayParts, h.w, 0.75, h.d, h.x, hy + 0.38, h.z, 1.5);
      if (i !== 1) pushTiledBox(hayParts, h.w * 0.85, 0.65, h.d * 0.85, h.x, hy + 1.05, h.z, 1.5);
    }
    for (const t of STABLE_WATER_SPOTS) {
      const ty = sampleWorldGroundHeight(t.x, t.z);
      pushTiledBox(timberParts, t.w, 0.5, t.d, t.x, ty + 0.25, t.z, 1.4);
      pushTiledBox(waterParts, t.w - 0.14, 0.08, t.d - 0.18, t.x, ty + 0.48, t.z, 1.5);
    }

    // Wooden Broom Stand parked beside the west ranch gate post.
    const bs = BROOM_STAND_POS;
    const by = sampleWorldGroundHeight(bs.x, bs.z);
    pushTiledBox(timberParts, 0.54, 0.06, 0.42, bs.x, by + 0.03, bs.z, 1.0);
    pushTiledBox(timberParts, 0.07, 1.18, 0.07, bs.x - 0.2, by + 0.59, bs.z - 0.12, 1.0);
    pushTiledBox(timberParts, 0.07, 1.18, 0.07, bs.x + 0.2, by + 0.59, bs.z - 0.12, 1.0);
    pushTiledBox(timberParts, 0.48, 0.07, 0.09, bs.x, by + 1.14, bs.z - 0.1, 1.0);

    const b = STABLE_PADDOCK_BOUNDS;
    const addFenceSpan = (x1: number, z1: number, x2: number, z2: number): void => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const horiz = Math.abs(x2 - x1) > Math.abs(z2 - z1);
      const cx = (x1 + x2) * 0.5;
      const cz = (z1 + z2) * 0.5;
      const spanY = sampleWorldGroundHeight(cx, cz);
      for (const ry of [0.54, 1.02]) pushTiledBox(timberParts, horiz ? len : 0.08, 0.1, horiz ? 0.08 : len, cx, spanY + ry, cz, 2.2);
      const steps = Math.max(1, Math.round(len / 4.2));
      for (let i = 0; i <= steps; i++) {
        const px = x1 + (x2 - x1) * (i / steps);
        const pz = z1 + (z2 - z1) * (i / steps);
        const py = sampleWorldGroundHeight(px, pz);
        pushTiledBox(timberParts, 0.18, 1.32, 0.18, px, py + 0.66, pz, 1.5);
      }
    };
    addFenceSpan(b.minX, b.minZ, b.maxX, b.minZ);
    addFenceSpan(b.minX, b.maxZ, b.maxX, b.maxZ);
    addFenceSpan(b.maxX, b.minZ, b.maxX, b.maxZ);
    addFenceSpan(b.minX, b.minZ, b.minX, b.gateZMin);
    addFenceSpan(b.minX, b.gateZMax, b.minX, b.maxZ);

    flushMergedGroup(stable, this.res, floorParts, floorMat, false, true);
    flushMergedGroup(stable, this.res, brickParts, barnBrick, true, true);
    flushMergedGroup(stable, this.res, timberParts, timber, true, true);
    flushMergedGroup(stable, this.res, roofParts, roofMat, true, true);
    flushMergedGroup(stable, this.res, hayParts, hayMat, true, true);
    flushMergedGroup(stable, this.res, waterParts, waterMat, false, false);
  }

  public update(timeSec: number, px = 0, pz = 0, _npcs?: unknown, frustum?: THREE.Frustum): void {
    const dt = this.lastTimeSec < 0 ? 0.016 : Math.min(0.05, Math.max(0.001, timeSec - this.lastTimeSec));
    this.lastTimeSec = timeSec;
    const stMax = this.isMobile ? 84 : 110;
    const lkMax = this.isMobile ? 105 : 145;
    const stDistSq = (px - 61) ** 2 + (pz - 25) ** 2;
    const lkDistSq = (px + 340) ** 2 + (pz + 110) ** 2;
    this.stableGroup.visible = stDistSq <= stMax * stMax && (!frustum || stDistSq <= 400 || frustum.intersectsSphere(this.cullSphere.set(this.cullSphere.center.set(61, 2, 25.5), 28)));
    this.lakeGroup.visible = lkDistSq <= lkMax * lkMax && (!frustum || lkDistSq <= 3600 || frustum.intersectsSphere(this.cullSphere.set(this.cullSphere.center.set(-340, 0, -110), 60)));
    this.lakeRuntime.bubbles.update(dt, lkDistSq, this.lakeGroup.visible);
    this.lakeRuntime.fishSchool.update(timeSec, dt, px, pz, this.lakeGroup.visible);
  }

  public dispose(): void {
    this.lakeRuntime.bubbles.dispose();
    this.lakeRuntime.fishSchool.dispose();
    this.ownedMats?.dispose();
    this.res.dispose();
  }
}