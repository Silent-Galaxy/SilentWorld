import * as THREE from 'three';
import { sampleTerrain } from '../../model/world/TerrainSampler.ts';
import { DisposableGroup, flushMergedGroup } from './DisposableGroup.ts';
import type { LandmarkMaterialSet } from './LandmarkMaterials.ts';
import { pushNaturalBoulderCluster } from './PropGeometryBuilder.ts';
import { createStylizedWaterMaterial, SHARED_WATER_SKY } from './StylizedWaterShader.ts';
import type { TexturePack } from './TextureLibrary.ts';
import { applyTreeSwayAndCurvature } from './TreeWindShader.ts';
import { createOasisLakeBubbles, type WaterBubblesSystem } from './WaterBubblesSystem.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

function buildOasisWaterGeo(res: DisposableGroup, cx: number, cz: number, waterY: number): THREE.BufferGeometry {
  const segs = 48;
  const rings = 10;
  const maxR = 52;
  const depthScale = 1.35;
  const positions: number[] = [0, 0, 0];
  const colors: number[] = [Math.max(0, Math.min(1, (waterY - sampleTerrain(cx, cz).height) / depthScale)), 1, 1];
  const indices: number[] = [];
  for (let rIdx = 1; rIdx <= rings; rIdx++) {
    const rad = (rIdx / rings) * maxR;
    for (let aIdx = 0; aIdx < segs; aIdx++) {
      const ang = (aIdx / segs) * Math.PI * 2;
      const lx = Math.cos(ang) * rad;
      const lz = Math.sin(ang) * rad;
      const d = Math.max(0, Math.min(1, (waterY - sampleTerrain(cx + lx, cz + lz).height) / depthScale));
      positions.push(lx, 0, lz);
      colors.push(d, 1, 1);
    }
  }
  for (let aIdx = 0; aIdx < segs; aIdx++) {
    const nextA = (aIdx + 1) % segs;
    indices.push(0, 1 + nextA, 1 + aIdx);
    for (let rIdx = 1; rIdx < rings; rIdx++) {
      const r0 = 1 + (rIdx - 1) * segs;
      const r1 = 1 + rIdx * segs;
      indices.push(r0 + aIdx, r0 + nextA, r1 + nextA, r0 + aIdx, r1 + nextA, r1 + aIdx);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return res.trackGeo(geo);
}

export function buildOasisLake(
  lakeGroup: THREE.Group,
  res: DisposableGroup,
  cx: number,
  cz: number,
  textures?: TexturePack,
  mats?: LandmarkMaterialSet
): WaterBubblesSystem {
  const waterY = -0.35;
  const useStylized = Boolean(textures);
  const waterMat = textures
    ? res.trackMat(createStylizedWaterMaterial(textures.waterNor, textures.waterCaustics, SHARED_WATER_SKY, {
      waveScale: 0.65,
      shallowColor: 0x15a4b8,
      deepColor: 0x0a4b8c,
      sssColor: 0x18d6be,
      marshMix: 0.0,
      marshAlgae: textures.marshAlgae,
      waterFoam: textures.waterFoam
      , enablePlanarRefl: true
    }), false)
    : (mats?.water ?? res.trackMat(new THREE.MeshPhysicalMaterial({
      color: 0x165369, roughness: 0.05, metalness: 0.0, clearcoat: 1.0,
      clearcoatRoughness: 0.04, envMapIntensity: 1.5, transparent: true, opacity: 0.86
    })));
  const waterGeo = useStylized ? buildOasisWaterGeo(res, cx, cz, waterY) : res.trackGeo(new THREE.CircleGeometry(49, 48));
  if (!useStylized) waterGeo.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.name = 'oasis_lake_water';
  water.position.set(cx, waterY, cz);
  water.userData.csmReady = useStylized;
  water.receiveShadow = true;
  water.castShadow = false;
  lakeGroup.add(water);

  const rockMat = mats?.rock ?? res.trackMat(new THREE.MeshStandardMaterial({ color: 0x7e8389, roughness: 0.92, metalness: 0.0 }));
  const rockParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + 0.2;
    let rad = 46.5;
    while (rad < 58 && sampleTerrain(cx + Math.cos(ang) * rad, cz + Math.sin(ang) * rad).height < -0.28) rad += 0.6;
    rad += (i % 3) * 0.85;
    const rx = cx + Math.cos(ang) * rad;
    const rz = cz + Math.sin(ang) * rad;
    pushNaturalBoulderCluster(rockParts, rx, sampleTerrain(rx, rz).height, rz, 0.7 + (i % 4) * 0.35, i + 11);
  }
  for (let i = 0; i < 12; i++) {
    const ang = i * 2.39996 + 0.4;
    const rad = 16 + (i % 5) * 5.8;
    const rx = cx + Math.cos(ang) * rad;
    const rz = cz + Math.sin(ang) * rad;
    const hy = sampleTerrain(rx, rz).height;
    if (hy < waterY - 0.12) pushNaturalBoulderCluster(rockParts, rx, hy - 0.05, rz, 0.32 + (i % 3) * 0.14, 70 + i);
  }
  flushMergedGroup(lakeGroup, res, rockParts, rockMat, false, true);

  const reedMat = res.trackMat(applyTreeSwayAndCurvature(new THREE.MeshStandardMaterial({ color: 0x527a37, roughness: 0.86, metalness: 0.0 })));
  const reedGeo = res.trackGeo(new THREE.CylinderGeometry(0.012, 0.026, 1.15, 5));
  reedGeo.translate(0, 0.54, 0);
  const reeds = new THREE.InstancedMesh(reedGeo, reedMat, 54);
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const euler = new THREE.Euler();
  let rCount = 0;
  for (let i = 0; i < 96 && rCount < 54; i++) {
    const ang = i * 2.39996;
    const rx = cx + Math.cos(ang) * (41 + (i % 7) * 1.4);
    const rz = cz + Math.sin(ang) * (41 + (i % 7) * 1.4);
    const hy = sampleTerrain(rx, rz).height;
    if (hy < waterY - 0.45 || hy > waterY + 0.25) continue;
    pos.set(rx, hy - 0.03, rz);
    euler.set(((i % 3) - 1) * 0.09, ang, ((i % 5) - 2) * 0.06);
    quat.setFromEuler(euler);
    scl.setScalar(0.8 + (i % 4) * 0.22);
    mat4.compose(pos, quat, scl);
    reeds.setMatrixAt(rCount++, mat4);
  }
  reeds.count = rCount;
  reeds.instanceMatrix.needsUpdate = true;
  reeds.castShadow = false;
  lakeGroup.add(reeds);

  if (textures) {
    const lilyMat = res.trackMat(applyWorldCurvature(new THREE.MeshStandardMaterial({
      map: textures.lilyPad.diff, normalMap: textures.lilyPad.nor, alphaTest: 0.45, roughness: 0.65, metalness: 0.0, side: THREE.DoubleSide
    })));
    const lilyGeo = res.trackGeo(new THREE.PlaneGeometry(0.84, 0.84));
    lilyGeo.rotateX(-Math.PI / 2);
    const lilies = new THREE.InstancedMesh(lilyGeo, lilyMat, 24);
    let lCount = 0;
    for (let i = 0; i < 24; i++) {
      const ang = (i / 6) * 0.45 + Math.floor(i / 6) * 1.55;
      const lx = cx + Math.cos(ang) * (34 + (i % 4) * 2.1);
      const lz = cz + Math.sin(ang) * (34 + (i % 4) * 2.1);
      if (sampleTerrain(lx, lz).height > waterY - 0.16) continue;
      pos.set(lx, waterY + 0.025, lz);
      euler.set(0, i * 1.3, 0);
      quat.setFromEuler(euler);
      scl.setScalar(0.75 + (i % 3) * 0.2);
      mat4.compose(pos, quat, scl);
      lilies.setMatrixAt(lCount++, mat4);
    }
    lilies.count = lCount;
    lilies.instanceMatrix.needsUpdate = true;
    lakeGroup.add(lilies);
  }

  const lakeBubbles = createOasisLakeBubbles();
  lakeGroup.add(lakeBubbles.group);
  return lakeBubbles;
}