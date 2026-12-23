import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import {
  ZOO_AQUARIUM_TANK,
  ZOO_FROG_PALUDARIUM,
  ZOO_FROG_PROPS,
  ZOO_LILY_PADS,
  ZOO_REEF_BASIN,
  ZOO_REEF_ROCKS,
  ZOO_TANK_ROCKS
} from '../../model/world/data/ZooLayout.ts';
import {
  applyUnderwaterPlantSway,
  buildAquariumGodRays,
  buildKelpBladeGeo,
  pushOrganicCoralCluster
} from './AquariumOpticsHelper.ts';
import { mergeNormalizedGeos, pushTiledBox, scalePlaneUvs, type DisposableGroup } from './DisposableGroup.ts';
import type { MaterialPalette } from './MaterialPalette.ts';
import { pushNaturalBoulderCluster } from './PropGeometryBuilder.ts';
import type { TexturePack } from './TextureLibrary.ts';
import { createWaterMaterial, SHARED_WATER_SKY } from './StylizedWaterShader.ts';
import type { WaterVolumeId } from './WaterPresets.ts';
import { applyCausticBedShader, createWaterGlassMaterial, createWaterVolumeMaterial } from './WaterShaderEffects.ts';

function pushSubPlane(arr: THREE.BufferGeometry[], w: number, d: number, x: number, y: number, z: number): void {
  const g = scalePlaneUvs(new THREE.PlaneGeometry(w, d, Math.max(1, Math.ceil(w / 3)), Math.max(1, Math.ceil(d / 3))), w, d, 3.0);
  g.rotateX(-Math.PI / 2);
  g.translate(x, y, z);
  arr.push(g);
}

function pushCyl(arr: THREE.BufferGeometry[], rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number, rx = 0, rz = 0): void {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  arr.push(g);
}

function pushFacePlanes(
  arr: THREE.BufferGeometry[], span: number, h: number, fx: number, cy: number, fz: number, ry: number, inset: number
): void {
  const p = new THREE.PlaneGeometry(span, h);
  p.rotateY(ry);
  p.translate(fx + Math.sin(ry) * -inset, cy, fz + Math.cos(ry) * -inset);
  arr.push(p);
}

function pushGlassWalls(
  acrylic: THREE.BufferGeometry[], minX: number, maxX: number, minZ: number, maxZ: number, y0: number, y1: number
): void {
  const w = maxX - minX; const d = maxZ - minZ; const h = y1 - y0;
  const cx = (minX + maxX) * 0.5; const cz = (minZ + maxZ) * 0.5; const cy = (y0 + y1) * 0.5;
  pushFacePlanes(acrylic, w, h, cx, cy, maxZ - 0.02, 0, 0);
  pushFacePlanes(acrylic, w, h, cx, cy, minZ + 0.02, Math.PI, 0);
  pushFacePlanes(acrylic, d, h, maxX - 0.02, cy, cz, Math.PI * 0.5, 0);
  pushFacePlanes(acrylic, d, h, minX + 0.02, cy, cz, -Math.PI * 0.5, 0);
}

function pushWaterVolumeWalls(
  aquaBack: THREE.BufferGeometry[], aquaFront: THREE.BufferGeometry[],
  minX: number, maxX: number, minZ: number, maxZ: number, y0: number, waterY: number, skipSouth = false
): void {
  const w = maxX - minX; const d = maxZ - minZ; const h = Math.max(0.12, waterY - y0);
  const cx = (minX + maxX) * 0.5; const cz = (minZ + maxZ) * 0.5; const cy = (y0 + waterY) * 0.5;
  const faces: readonly [number, number, number, number][] = skipSouth
    ? [[w, cx, minZ + 0.02, Math.PI], [d, maxX - 0.02, cz, Math.PI * 0.5], [d, minX + 0.02, cz, -Math.PI * 0.5]]
    : [[w, cx, maxZ - 0.02, 0], [w, cx, minZ + 0.02, Math.PI], [d, maxX - 0.02, cz, Math.PI * 0.5], [d, minX + 0.02, cz, -Math.PI * 0.5]];
  for (const [span, fx, fz, ry] of faces) {
    pushFacePlanes(aquaFront, span - 0.08, h, fx, cy, fz, ry, 0.04);
    pushFacePlanes(aquaBack, span - 0.12, h, fx, cy, fz, ry + Math.PI, -0.07);
  }
}

function pushPerimeterTankFrame(stone: THREE.BufferGeometry[], metal: THREE.BufferGeometry[], minX: number, maxX: number, minZ: number, maxZ: number, sillH: number, topY: number, mullionsX: number, mullionsZ: number): void {
  const w = maxX - minX; const d = maxZ - minZ; const cx = (minX + maxX) * 0.5; const cz = (minZ + maxZ) * 0.5;
  pushTiledBox(stone, w + 0.1, 0.08, d + 0.1, cx, 0.04, cz, 2.0);
  pushTiledBox(stone, w + 0.24, sillH, 0.24, cx, sillH * 0.5, minZ, 2.0);
  pushTiledBox(stone, w + 0.24, sillH, 0.24, cx, sillH * 0.5, maxZ, 2.0);
  pushTiledBox(stone, 0.24, sillH, d + 0.24, minX, sillH * 0.5, cz, 2.0);
  pushTiledBox(stone, 0.24, sillH, d + 0.24, maxX, sillH * 0.5, cz, 2.0);

  pushTiledBox(metal, w + 0.16, 0.08, 0.14, cx, topY, minZ, 1.5);
  pushTiledBox(metal, w + 0.16, 0.08, 0.14, cx, topY, maxZ, 1.5);
  pushTiledBox(metal, 0.14, 0.08, d + 0.16, minX, topY, cz, 1.5);
  pushTiledBox(metal, 0.14, 0.08, d + 0.16, maxX, topY, cz, 1.5);

  const postH = topY - sillH; const py = sillH + postH * 0.5;
  for (let i = 0; i <= mullionsX; i++) {
    const px = minX + (w * i) / mullionsX;
    pushTiledBox(metal, 0.1, postH, 0.1, px, py, minZ, 1.5);
    pushTiledBox(metal, 0.1, postH, 0.1, px, py, maxZ, 1.5);
  }
  for (let i = 1; i < mullionsZ; i++) {
    const pz = minZ + (d * i) / mullionsZ;
    pushTiledBox(metal, 0.1, postH, 0.1, minX, py, pz, 1.5);
    pushTiledBox(metal, 0.1, postH, 0.1, maxX, py, pz, 1.5);
  }
}

function flushPart(group: THREE.Group, res: DisposableGroup, parts: THREE.BufferGeometry[], mat: THREE.Material, cast: boolean, receive: boolean, renderOrder = 0, skipCsm = false): void {
  if (parts.length === 0) return;
  const m = new THREE.Mesh(res.trackGeo(mergeNormalizedGeos(parts)), mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (skipCsm) m.userData.csmReady = true;
  if (renderOrder !== 0) m.renderOrder = renderOrder;
  group.add(m);
}

function flushExhibitOptics(
  group: THREE.Group, res: DisposableGroup, volId: WaterVolumeId, waterY: number, meniscusMaxZ: number,
  aquaBack: THREE.BufferGeometry[], aquaFront: THREE.BufferGeometry[], acrylic: THREE.BufferGeometry[],
  textures?: TexturePack
): void {
  if (textures) {
    const backMat = res.trackMat(createWaterVolumeMaterial(volId, textures.waterCaustics, textures.waterNor, 0.42), false);
    flushPart(group, res, aquaBack, backMat, false, false, 10, true);
    if (!isMobileDevice()) {
      const frontMat = res.trackMat(createWaterVolumeMaterial(volId, textures.waterCaustics, textures.waterNor, 0.06), false);
      flushPart(group, res, aquaFront, frontMat, false, false, 13, true);
    }
    const glassMat = res.trackMat(createWaterGlassMaterial(waterY, meniscusMaxZ), false);
    flushPart(group, res, acrylic, glassMat, false, false, 14, true);
    return;
  }
  const fb = res.trackMat(new THREE.MeshStandardMaterial({ color: 0x9eddf5, roughness: 0.06, transparent: true, opacity: 0.16, depthWrite: false }));
  flushPart(group, res, acrylic, fb, false, false, 14, true);
}

export function populateZooAquariumProps(group: THREE.Group, res: DisposableGroup, textures?: TexturePack, palette?: MaterialPalette): void {
  const stoneParts: THREE.BufferGeometry[] = [];
  const rockParts: THREE.BufferGeometry[] = [];
  const metalParts: THREE.BufferGeometry[] = [];
  const tankBedParts: THREE.BufferGeometry[] = [];
  const reefBedParts: THREE.BufferGeometry[] = [];
  const frogBedParts: THREE.BufferGeometry[] = [];
  const mossParts: THREE.BufferGeometry[] = [];
  const woodParts: THREE.BufferGeometry[] = [];
  const kelpParts: THREE.BufferGeometry[] = [];
  const coralParts: THREE.BufferGeometry[] = [];
  const lilyParts: THREE.BufferGeometry[] = [];
  const tankSurfParts: THREE.BufferGeometry[] = [];
  const reefSurfParts: THREE.BufferGeometry[] = [];
  const frogSurfParts: THREE.BufferGeometry[] = [];
  const tankSubRocks: THREE.BufferGeometry[] = [];
  const reefSubRocks: THREE.BufferGeometry[] = [];

  const t = ZOO_AQUARIUM_TANK;
  const tBack: THREE.BufferGeometry[] = []; const tFront: THREE.BufferGeometry[] = []; const tGlass: THREE.BufferGeometry[] = [];
  pushPerimeterTankFrame(stoneParts, metalParts, t.minX, t.maxX, t.minZ, t.maxZ, 0.36, 2.42, 4, 2);
  pushGlassWalls(tGlass, t.minX, t.maxX, t.minZ, t.maxZ, 0.36, 2.38);
  pushWaterVolumeWalls(tBack, tFront, t.minX, t.maxX, t.minZ, t.maxZ, 0.14, t.waterY);
  pushTiledBox(tankBedParts, t.maxX - t.minX - 0.2, 0.08, t.maxZ - t.minZ - 0.2, t.cx, 0.1, t.cz, 2.4);
  pushSubPlane(tankSurfParts, t.maxX - t.minX - 0.22, t.maxZ - t.minZ - 0.22, t.cx, t.waterY, t.cz);
  for (let i = 0; i < ZOO_TANK_ROCKS.length; i++) {
    const rk = ZOO_TANK_ROCKS[i];
    pushNaturalBoulderCluster(tankSubRocks, rk.x, 0.14, rk.z, 0.45, i + 1);
    pushNaturalBoulderCluster(tankSubRocks, rk.x - 0.42, 0.13, rk.z + 0.36, 0.18, i * 7 + 19);
    for (const ang of [0.3, 1.85]) {
      const blade = buildKelpBladeGeo(0.24, 1.42);
      blade.rotateY(ang + i * 0.45); blade.translate(rk.x + 0.18, 0.85, rk.z - 0.12);
      kelpParts.push(blade);
    }
    if (i % 2 === 0) pushOrganicCoralCluster(coralParts, rk.x + 0.25, 0.14, rk.z + 0.18, 0.32, i + 5);
  }

  const r = ZOO_REEF_BASIN;
  const rBack: THREE.BufferGeometry[] = []; const rFront: THREE.BufferGeometry[] = []; const rGlass: THREE.BufferGeometry[] = [];
  pushPerimeterTankFrame(stoneParts, metalParts, r.minX, r.maxX, r.minZ, r.maxZ, 0.26, 0.9, 2, 2);
  pushGlassWalls(rGlass, r.minX, r.maxX, r.minZ, r.maxZ, 0.26, 0.86);
  pushWaterVolumeWalls(rBack, rFront, r.minX, r.maxX, r.minZ, r.maxZ, 0.14, r.waterY);
  pushTiledBox(reefBedParts, r.maxX - r.minX - 0.2, 0.08, r.maxZ - r.minZ - 0.2, r.cx, 0.1, r.cz, 2.0);
  pushSubPlane(reefSurfParts, r.maxX - r.minX - 0.22, r.maxZ - r.minZ - 0.22, r.cx, r.waterY, r.cz);
  for (let i = 0; i < ZOO_REEF_ROCKS.length; i++) {
    const rk = ZOO_REEF_ROCKS[i];
    pushNaturalBoulderCluster(reefSubRocks, rk.x, 0.14, rk.z, 0.34, i + 41);
    pushNaturalBoulderCluster(reefSubRocks, rk.x + 0.26, 0.13, rk.z - 0.22, 0.15, i * 9 + 31);
    pushOrganicCoralCluster(coralParts, rk.x + 0.16, 0.14, rk.z - 0.12, 0.24, i * 3 + 11);
  }

  const f = ZOO_FROG_PALUDARIUM;
  const fBack: THREE.BufferGeometry[] = []; const fFront: THREE.BufferGeometry[] = []; const fGlass: THREE.BufferGeometry[] = [];
  pushPerimeterTankFrame(stoneParts, metalParts, f.minX, f.maxX, f.minZ, f.maxZ, 0.38, 1.24, 2, 2);
  pushGlassWalls(fGlass, f.minX, f.maxX, f.minZ, f.maxZ, 0.38, 1.2);
  pushWaterVolumeWalls(fBack, fFront, f.minX, f.maxX, f.minZ, f.shoreMinZ, 0.38, f.waterY, true);
  const fw = f.maxX - f.minX - 0.2;
  const pondD = f.shoreMinZ - f.minZ - 0.12;
  const shoreD = f.maxZ - f.shoreMinZ - 0.1;
  pushTiledBox(frogBedParts, fw, 0.34, pondD, f.cx, 0.25, (f.minZ + f.shoreMinZ) * 0.5, 1.8);
  pushSubPlane(frogSurfParts, fw, pondD, f.cx, f.waterY, (f.minZ + f.shoreMinZ) * 0.5);
  pushTiledBox(mossParts, fw, 0.62, shoreD + 0.2, f.cx, 0.42, (f.shoreMinZ + f.maxZ) * 0.5, 1.8, -0.046);
  for (let i = 0; i < ZOO_LILY_PADS.length; i++) {
    const [lx, lz, lr] = ZOO_LILY_PADS[i];
    const lp = new THREE.PlaneGeometry(lr * 2, lr * 2);
    lp.rotateX(-Math.PI / 2); lp.rotateY(i * 1.1); lp.translate(lx, f.waterY + 0.014, lz);
    lilyParts.push(lp);
    if (i % 2 === 0) pushCyl(coralParts, 0.09, 0.03, 0.07, 6, lx + 0.08, f.waterY + 0.045, lz - 0.05);
  }
  for (let i = 0; i < 3; i++) {
    const ob = ZOO_FROG_PROPS[i];
    pushNaturalBoulderCluster(rockParts, ob.x, 0.72, ob.z, i === 1 ? 0.4 : 0.34, Math.round(Math.abs(ob.x * 13 + ob.z)));
  }
  const log = ZOO_FROG_PROPS[3];
  pushCyl(woodParts, 0.18, 0.21, 1.4, 9, log.x, 0.82, log.z, 0, Math.PI * 0.48);
  for (let i = 0; i < 6; i++) {
    const blade = buildKelpBladeGeo(0.14, 0.56);
    blade.rotateY(i * 0.8); blade.translate(-55.4 + i * 1.35, 0.86, 55.35);
    kelpParts.push(blade);
  }

  const makeBedMat = (waterY: number, isRock: boolean): THREE.Material => {
    const base = new THREE.MeshStandardMaterial({
      color: isRock ? 0x7ca2a6 : 0xd6d2c2,
      map: isRock ? textures?.mossRock.diff : textures?.beach.diff,
      normalMap: isRock ? textures?.mossRock.nor : textures?.beach.nor,
      normalScale: isRock ? undefined : new THREE.Vector2(1.0, 1.0),
      roughness: isRock ? 0.86 : 0.9, metalness: 0.0
    });
    const m = textures ? applyCausticBedShader(base, textures.waterCaustics, waterY) : base;
    return res.trackMat(m, !textures);
  };

  const stoneMat = palette?.landmarks.concrete ?? res.trackMat(new THREE.MeshStandardMaterial({ color: 0xaeb4bd, map: textures?.concrete.diff, normalMap: textures?.concrete.nor, roughness: 0.88, metalness: 0.0 }));
  const rockMat = palette?.landmarks.rock ?? res.trackMat(new THREE.MeshStandardMaterial({ color: 0xb4bcb0, map: textures?.mossRock.diff, normalMap: textures?.mossRock.nor, roughness: 0.92, metalness: 0.0 }));
  const metalMat = palette?.landmarks.metal ?? res.trackMat(new THREE.MeshStandardMaterial({ color: 0x3f4c5c, map: textures?.metal.diff, normalMap: textures?.metal.nor, roughness: 0.45, metalness: 0.85 }));
  const mossBase = new THREE.MeshStandardMaterial({ color: 0x89ab69, map: textures?.mossRock.diff ?? textures?.grassDiff, normalMap: textures?.mossRock.nor ?? textures?.foliageNor, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.9, metalness: 0.0 });
  const mossMat = res.trackMat(textures ? applyCausticBedShader(mossBase, textures.waterCaustics, f.waterY) : mossBase, !textures);
  const woodMat = palette?.landmarks.timber ?? res.trackMat(new THREE.MeshStandardMaterial({ color: 0x9c724f, map: textures?.bark.diff, normalMap: textures?.bark.nor, roughness: 0.86, metalness: 0.0 }));
  const kelpMat = res.trackMat(applyUnderwaterPlantSway(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, normalMap: textures?.foliageNor, roughness: 0.65, metalness: 0.0, side: THREE.DoubleSide }), 0.085), false);
  const coralMat = res.trackMat(new THREE.MeshStandardMaterial({ color: 0xdf6b52, roughness: 0.62, metalness: 0.0 }));
  const lilyMat = res.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures?.lilyPad.diff, normalMap: textures?.lilyPad.nor, alphaTest: 0.42, roughness: 0.54, metalness: 0.0, side: THREE.DoubleSide }));
  const tankSurfMat = textures ? res.trackMat(createWaterMaterial('aquarium_surface', textures, SHARED_WATER_SKY, { defaultDepth: 0.72 }), false) : (palette?.landmarks.aquariumWater ?? stoneMat);
  const reefSurfMat = textures ? res.trackMat(createWaterMaterial('aquarium_surface', textures, SHARED_WATER_SKY, { defaultDepth: 0.34, shallowColor: 0x22d6ee }), false) : tankSurfMat;
  const frogSurfMat = textures ? res.trackMat(createWaterMaterial('frog_pond', textures, SHARED_WATER_SKY), false) : tankSurfMat;

  flushPart(group, res, stoneParts, stoneMat, true, true);
  flushPart(group, res, rockParts, rockMat, true, true);
  flushPart(group, res, tankSubRocks, makeBedMat(t.waterY, true), true, true);
  flushPart(group, res, reefSubRocks, makeBedMat(r.waterY, true), true, true);
  flushPart(group, res, metalParts, metalMat, true, true);
  flushPart(group, res, tankBedParts, makeBedMat(t.waterY, false), false, true);
  flushPart(group, res, reefBedParts, makeBedMat(r.waterY, false), false, true);
  flushPart(group, res, frogBedParts, makeBedMat(f.waterY, false), false, true);
  flushPart(group, res, mossParts, mossMat, false, true);
  flushPart(group, res, woodParts, woodMat, true, true);
  flushPart(group, res, kelpParts, kelpMat, false, true);
  flushPart(group, res, coralParts, coralMat, true, true);
  flushPart(group, res, lilyParts, lilyMat, false, true);
  if (textures) buildAquariumGodRays(group, res, textures.waterCaustics);
  flushExhibitOptics(group, res, 'tank_volume', t.waterY, 9999, tBack, tFront, tGlass, textures);
  flushExhibitOptics(group, res, 'reef_volume', r.waterY, 9999, rBack, rFront, rGlass, textures);
  flushExhibitOptics(group, res, 'frog_volume', f.waterY, f.shoreMinZ, fBack, fFront, fGlass, textures);
  flushPart(group, res, tankSurfParts, tankSurfMat, false, false, 13, true);
  flushPart(group, res, reefSurfParts, reefSurfMat, false, false, 13, true);
  flushPart(group, res, frogSurfParts, frogSurfMat, false, false, 13, true);
}