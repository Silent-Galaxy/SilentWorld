import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { sampleTerrainHeight } from '../../model/world/TerrainSampler.ts';
import { CITY_MARSH_LAGOON, sampleCityLagoonSignedDist } from '../../model/world/WaterwayLayout.ts';
import { DisposableGroup, flushMergedGroup, scalePlaneUvs } from './DisposableGroup.ts';
import type { MaterialPalette } from './MaterialPalette.ts';
import { pushNaturalBoulderCluster } from './PropGeometryBuilder.ts';
import { createWaterMaterial, SHARED_WATER_SKY } from './StylizedWaterShader.ts';
import type { TexturePack } from './TextureLibrary.ts';
import { applyTreeSwayAndCurvature } from './TreeWindShader.ts';
import { buildBridgesAndPier, buildCityLagoonGeo, buildValleyWaterwayGeo } from './WaterwayGeoBuilder.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

export class ScenicWaterwayView {
  public readonly group = new THREE.Group();
  private readonly lagoonGroup = new THREE.Group();
  private readonly bridgesGroup = new THREE.Group();
  private readonly valleyMesh: THREE.Mesh;
  private readonly res = new DisposableGroup();
  private readonly isMobile = isMobileDevice();

  constructor(textures?: TexturePack, palette?: MaterialPalette) {
    this.group.name = 'scenic_waterway_view';
    const lagoonMat = textures
      ? this.res.trackMat(createWaterMaterial('city_marsh', textures, SHARED_WATER_SKY, { hasVertexDepth: true, enablePlanarRefl: true }), false)
      : (palette?.landmarks.water ?? this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x16686e, transparent: true, opacity: 0.85 })));
    const lagoonMesh = new THREE.Mesh(buildCityLagoonGeo(this.res), lagoonMat);
    lagoonMesh.name = 'city_marsh_water';
    lagoonMesh.userData.csmReady = true;
    lagoonMesh.frustumCulled = false;
    lagoonMesh.receiveShadow = true;
    this.lagoonGroup.add(lagoonMesh);

    const streamMat = textures
      ? this.res.trackMat(createWaterMaterial('plains_river', textures, SHARED_WATER_SKY, { hasVertexDepth: true }), false)
      : lagoonMat;
    this.valleyMesh = new THREE.Mesh(buildValleyWaterwayGeo(this.res), streamMat);
    this.valleyMesh.userData.csmReady = true;
    this.valleyMesh.frustumCulled = false;
    this.valleyMesh.renderOrder = 11;

    buildBridgesAndPier(this.bridgesGroup, this.res, palette);
    this.buildLagoonShore(textures, palette);
    this.group.add(this.lagoonGroup, this.bridgesGroup, this.valleyMesh);
  }

  private buildLagoonShore(textures?: TexturePack, palette?: MaterialPalette): void {
    const rockParts: THREE.BufferGeometry[] = [];
    const rockMat = palette?.landmarks.rock ?? this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x7d867e, roughness: 0.92 }));
    const reedMat = this.res.trackMat(applyTreeSwayAndCurvature(new THREE.MeshStandardMaterial({ color: 0x527a37, roughness: 0.86, metalness: 0.0 })));
    const reedGeo = this.res.trackGeo(new THREE.CylinderGeometry(0.012, 0.028, 1.28, 5));
    reedGeo.translate(0, 0.6, 0);
    const reeds = new THREE.InstancedMesh(reedGeo, reedMat, 76);
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const euler = new THREE.Euler();
    let rCount = 0;

    for (let i = 0; i < 220 && (rCount < 76 || rockParts.length < 22); i++) {
      const ang = i * 2.39996;
      const t = (i % 9) / 8;
      const rad = 22 + 10.5 * Math.sin(t * Math.PI) + (i % 5) * 1.4;
      const sx = -70 + 26 * t + Math.cos(ang) * rad;
      const sz = -88 + 34 * t + Math.sin(ang) * rad;
      if (Math.abs(sx + 36) < 3.2 && sz > -50) continue;
      const sd = sampleCityLagoonSignedDist(sx, sz);
      if (sd < -1.8 || sd > 2.4 || sz < -114) continue;
      const hy = sampleTerrainHeight(sx, sz);
      if (hy < CITY_MARSH_LAGOON.waterY - 0.55 || hy > CITY_MARSH_LAGOON.waterY + 0.38) continue;
      if (i % 8 === 0 && rockParts.length < 22) pushNaturalBoulderCluster(rockParts, sx, hy - 0.08, sz, 0.55 + (i % 3) * 0.24, i + 31);
      else if (rCount < 76) {
        pos.set(sx, hy - 0.04, sz);
        euler.set(((i % 3) - 1) * 0.09, ang, ((i % 5) - 2) * 0.06);
        mat4.compose(pos, quat.setFromEuler(euler), scl.setScalar(0.82 + (i % 4) * 0.2));
        reeds.setMatrixAt(rCount++, mat4);
      }
    }
    reeds.count = rCount;
    reeds.instanceMatrix.needsUpdate = true;
    reeds.castShadow = false;
    this.lagoonGroup.add(reeds);
    flushMergedGroup(this.lagoonGroup, this.res, rockParts, rockMat, false, true);

    if (textures) {
      const lilyMat = this.res.trackMat(applyWorldCurvature(new THREE.MeshStandardMaterial({
        map: textures.lilyPad.diff, normalMap: textures.lilyPad.nor, alphaTest: 0.45, roughness: 0.62, metalness: 0.0, side: THREE.DoubleSide
      })));
      const lilyGeo = this.res.trackGeo(scalePlaneUvs(new THREE.PlaneGeometry(0.82, 0.82), 1, 1, 1));
      lilyGeo.rotateX(-Math.PI / 2);
      const lilies = new THREE.InstancedMesh(lilyGeo, lilyMat, 28);
      let lCount = 0;
      for (let i = 0; i < 60 && lCount < 28; i++) {
        const ang = i * 2.39996 + 0.6;
        const t = ((i * 5) % 9) / 8;
        const rad = 16 + 7.5 * Math.sin(t * Math.PI) + (i % 4) * 2.0;
        const lx = -70 + 26 * t + Math.cos(ang) * rad;
        const lz = -88 + 34 * t + Math.sin(ang) * rad;
        if (lz < -112 || sampleTerrainHeight(lx, lz) > CITY_MARSH_LAGOON.waterY - 0.18) continue;
        pos.set(lx, CITY_MARSH_LAGOON.waterY + 0.025, lz);
        mat4.compose(pos, quat.setFromEuler(euler.set(0, i * 1.2, 0)), scl.setScalar(0.75 + (i % 3) * 0.22));
        lilies.setMatrixAt(lCount++, mat4);
      }
      lilies.count = lCount;
      lilies.instanceMatrix.needsUpdate = true;
      this.lagoonGroup.add(lilies);
    }
  }

  public update(_timeSec: number, px = 0, pz = 0): void {
    const lagDistSq = (px + 58) ** 2 + (pz + 70) ** 2;
    this.lagoonGroup.visible = lagDistSq <= (this.isMobile ? 165 : 240) ** 2;
    const b1Sq = (px + 68) ** 2 + (pz + 125) ** 2;
    const b2Sq = (px + 86) ** 2 + (pz + 245) ** 2;
    const brMaxSq = (this.isMobile ? 210 : 300) ** 2;
    this.bridgesGroup.visible = b1Sq <= brMaxSq || b2Sq <= brMaxSq;
    const valDistSq = (px + 110) ** 2 + (pz + 340) ** 2;
    this.valleyMesh.visible = valDistSq <= (this.isMobile ? 460 : 620) ** 2;
  }

  public dispose(): void { this.res.dispose(); }
}