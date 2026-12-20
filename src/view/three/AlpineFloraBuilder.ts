import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { ALPINE_MARSH, ALPINE_PEAK, ALPINE_STREAM_PATH, sampleAlpineMarshLobeRadius, sampleAlpineMountain } from '../../model/world/AlpineMountainData.ts';
import { fbm2D } from '../../model/world/Noise2D.ts';
import { sampleTerrainHeight } from '../../model/world/TerrainSampler.ts';
import { WORLD_CONFIG } from '../../model/world/WorldConfig.ts';
import { DisposableGroup, flushMergedGroup } from './DisposableGroup.ts';
import { pushNaturalBoulderCluster } from './PropGeometryBuilder.ts';

function paintGeoColor(geo: THREE.BufferGeometry, r: number, g: number, b: number): void {
  const count = geo.attributes.position.count;
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = r;
    cols[i * 3 + 1] = g;
    cols[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
}

function buildReedTuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: readonly [number, number, number, number][] = [
    [1.42, 0.0, 0.04, 0.0],
    [1.08, -0.09, -0.14, 0.05],
    [0.95, 0.08, 0.16, -0.04]
  ];
  for (let i = 0; i < specs.length; i++) {
    const [h, ox, leanZ, oz] = specs[i];
    const blade = new THREE.CylinderGeometry(0.011, 0.025, h, 5);
    blade.translate(0, h * 0.5, 0);
    blade.rotateZ(leanZ);
    blade.translate(ox, -0.04, oz);
    paintGeoColor(blade, i === 0 ? 0.34 : 0.42, i === 0 ? 0.47 : 0.54, 0.21);
    parts.push(blade);
    if (i === 0) {
      const cattail = new THREE.CylinderGeometry(0.028, 0.028, 0.22, 6);
      cattail.translate(0, h * 0.84, 0);
      cattail.rotateZ(leanZ);
      cattail.translate(ox, -0.04, oz);
      paintGeoColor(cattail, 0.32, 0.20, 0.12);
      parts.push(cattail);
    }
  }
  const merged = BufferGeometryUtils.mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged ?? new THREE.CylinderGeometry(0.014, 0.03, 1.35, 5);
}

export function populateAlpineCragsAndMarsh(
  cragsGroup: THREE.Group,
  marshPropsGroup: THREE.Group,
  res: DisposableGroup,
  rockMat: THREE.Material,
  reedMat: THREE.Material,
  lilyMat: THREE.Material
): void {
  const rockParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 34; i++) {
    const isSummit = i < 6;
    const ang = (i * 2.39996) % (Math.PI * 2);
    const rad = isSummit ? 10 + i * 4.5 : 42 + ((i * 37) % 235);
    const x = ALPINE_PEAK.x + Math.cos(ang) * rad;
    const z = ALPINE_PEAK.z + Math.sin(ang) * rad;
    const y = sampleTerrainHeight(x, z);
    if (y < 45) continue;
    const sc = isSummit ? 5.5 + (i % 3) * 1.8 : 2.8 + (i % 5) * 1.35;
    pushNaturalBoulderCluster(rockParts, x, y - sc * 0.25, z, sc, i * 17 + 3);
  }
  flushMergedGroup(cragsGroup, res, rockParts, rockMat, false, true);

  // Place lake shoreline & shallow submerged boulders in marshPropsGroup so they never cull with peak crags
  const lakeRocks: THREE.BufferGeometry[] = [];
  const inflow = ALPINE_STREAM_PATH[ALPINE_STREAM_PATH.length - 1];
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2 + 0.12;
    if (ang > 1.05 && ang < 1.52) continue;
    const lobeR = sampleAlpineMarshLobeRadius(ang);
    const rad = i % 5 === 0 ? lobeR - 7.5 : lobeR - 3.2 + (i % 3) * 2.2;
    const rx = ALPINE_MARSH.x + Math.cos(ang) * rad;
    const rz = ALPINE_MARSH.z + Math.sin(ang) * rad;
    if (Math.hypot(rx - inflow.x, rz - inflow.z) < 8.5) continue;
    const scale = i % 5 === 0 ? 0.65 + (i % 3) * 0.22 : 0.85 + (i % 4) * 0.34;
    pushNaturalBoulderCluster(lakeRocks, rx, sampleTerrainHeight(rx, rz) - 0.14, rz, scale, 90 + i);
  }
  flushMergedGroup(marshPropsGroup, res, lakeRocks, rockMat, false, true);
  const logParts: THREE.BufferGeometry[] = [];
  for (const [ang, rOff, len] of [[-0.35, 7.2, 2.8], [1.95, 8.5, 2.4], [3.25, 6.8, 3.1], [4.55, 9.0, 2.2]] as const) {
    const rad = sampleAlpineMarshLobeRadius(ang) - rOff;
    const lx = ALPINE_MARSH.x + Math.cos(ang) * rad;
    const lz = ALPINE_MARSH.z + Math.sin(ang) * rad;
    const log = new THREE.CylinderGeometry(0.14, 0.18, len, 6);
    log.rotateZ(Math.PI * 0.47);
    log.rotateY(ang + 0.6);
    log.translate(lx, ALPINE_MARSH.waterY - 0.06, lz);
    logParts.push(log);
  }
  flushMergedGroup(marshPropsGroup, res, logParts, reedMat, false, true);

  const reedGeo = res.trackGeo(buildReedTuftGeometry());
  const reeds = new THREE.InstancedMesh(reedGeo, reedMat, 120);
  reeds.castShadow = false;
  reeds.receiveShadow = true;
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const euler = new THREE.Euler();
  let rCount = 0;
  for (let i = 0; i < 300 && rCount < 120; i++) {
    const ang = i * 2.39996;
    const normAng = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (normAng > 1.08 && normAng < 1.48) continue;
    const lobeR = sampleAlpineMarshLobeRadius(ang);
    const rad = lobeR - 1.5 - ((i * 7.3) % 9.5);
    const rx = ALPINE_MARSH.x + Math.cos(ang) * rad;
    const rz = ALPINE_MARSH.z + Math.sin(ang) * rad;
    if (Math.hypot(rx - inflow.x, rz - inflow.z) < 10.5) continue;
    const h = sampleTerrainHeight(rx, rz);
    if (h < ALPINE_MARSH.waterY - 0.45 || h > ALPINE_MARSH.waterY + 0.35) continue;
    if (sampleAlpineMountain(rx, rz, h).streamMask > 0.35) continue;
    pos.set(rx, h - 0.04, rz);
    euler.set(((i % 5) - 2) * 0.08, ang, ((i % 3) - 1) * 0.07);
    quat.setFromEuler(euler);
    scl.setScalar(0.82 + (i % 4) * 0.22);
    mat4.compose(pos, quat, scl);
    reeds.setMatrixAt(rCount++, mat4);
  }
  reeds.count = rCount;
  reeds.instanceMatrix.needsUpdate = true;
  reeds.userData.sharedGeo = true;
  reedGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(ALPINE_MARSH.x, ALPINE_MARSH.waterY, ALPINE_MARSH.z), ALPINE_MARSH.radius + 14);
  marshPropsGroup.add(reeds);

  const lilyGeo = res.trackGeo(new THREE.PlaneGeometry(0.82, 0.82));
  lilyGeo.rotateX(-Math.PI / 2);
  const lilies = new THREE.InstancedMesh(lilyGeo, lilyMat, 84);
  lilies.castShadow = false;
  lilies.receiveShadow = true;
  let lCount = 0;
  const clusterAngles = [-0.6, 0.2, 0.82, 1.85, 2.55, 3.3, 4.1];
  for (let c = 0; c < clusterAngles.length && lCount < 84; c++) {
    const cAng = clusterAngles[c];
    const cRad = sampleAlpineMarshLobeRadius(cAng) - 10.5 - (c % 2) * 3.5;
    const cx = ALPINE_MARSH.x + Math.cos(cAng) * cRad;
    const cz = ALPINE_MARSH.z + Math.sin(cAng) * cRad;
    if (Math.hypot(cx - inflow.x, cz - inflow.z) < 14) continue;
    for (let k = 0; k < 12 && lCount < 84; k++) {
      const pAng = k * 2.39996 + c * 1.1;
      const pRad = 0.7 + (k % 5) * 1.15;
      const lx = cx + Math.cos(pAng) * pRad;
      const lz = cz + Math.sin(pAng) * pRad;
      const h = sampleTerrainHeight(lx, lz);
      if (h > ALPINE_MARSH.waterY - 0.18) continue;
      const jitter = fbm2D(lx * 0.2, lz * 0.2, WORLD_CONFIG.seed + 55, 2);
      pos.set(lx, ALPINE_MARSH.waterY + 0.03, lz);
      euler.set(0, pAng + jitter * 3.1, 0);
      quat.setFromEuler(euler);
      scl.setScalar(0.68 + (k % 4) * 0.24);
      mat4.compose(pos, quat, scl);
      lilies.setMatrixAt(lCount++, mat4);
    }
  }
  lilies.count = lCount;
  lilies.instanceMatrix.needsUpdate = true;
  lilies.userData.sharedGeo = true;
  lilyGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(ALPINE_MARSH.x, ALPINE_MARSH.waterY, ALPINE_MARSH.z), ALPINE_MARSH.radius + 14);
  marshPropsGroup.add(lilies);
}

export function populateAlpineMistInstances(mistInst: THREE.InstancedMesh, maxMist: number): void {
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const mistMeta = new Float32Array(maxMist * 4);
  for (let i = 0; i < maxMist; i++) {
    const isMarsh = i < 12;
    const isWaterfallSpray = !isMarsh && i < 24;
    let mx = ALPINE_MARSH.x;
    let my = ALPINE_MARSH.waterY + 3.2;
    let mz = ALPINE_MARSH.z;
    let sx = 44;
    let sy = 14;
    if (isMarsh) {
      const ang = (i / 12) * Math.PI * 2;
      const mr = 14 + (i % 3) * 12;
      mx += Math.cos(ang) * mr;
      mz += Math.sin(ang) * mr;
      my = ALPINE_MARSH.waterY + 2.4 + (i % 3) * 1.4;
    } else if (isWaterfallSpray) {
      const wfIdx = i % 4 === 0 ? 11 : i % 4 === 1 ? 9 : i % 4 === 2 ? 6 : 3;
      const node = ALPINE_STREAM_PATH[wfIdx];
      mx = node.x + ((i % 4) - 1.5) * 4.5;
      mz = node.z + (((i * 3) % 4) - 1.5) * 4.5;
      my = wfIdx === 11 ? ALPINE_MARSH.waterY + 2.5 + (i % 3) * 2.5 : node.y + 8 + (i % 3) * 6;
      sx = 32;
      sy = 18;
    } else {
      const ang = i * 0.72 + 0.4;
      const mr = 135 + (i % 5) * 32;
      mx = ALPINE_PEAK.x + Math.cos(ang) * mr;
      mz = ALPINE_PEAK.z + Math.sin(ang) * mr;
      my = 165 + (i % 6) * 32;
      sx = 82;
      sy = 26;
    }
    pos.set(mx, my, mz);
    scl.set(sx, sy, sx);
    mat4.compose(pos, quat, scl);
    mistInst.setMatrixAt(i, mat4);
    mistMeta[i * 4] = (i * 0.29) % 1;
    mistMeta[i * 4 + 1] = 0.5;
    mistMeta[i * 4 + 2] = isWaterfallSpray ? 0.38 : 0.15;
    mistMeta[i * 4 + 3] = 1.0;
  }
  mistInst.geometry.setAttribute('aCloudMeta', new THREE.InstancedBufferAttribute(mistMeta, 4));
  mistInst.instanceMatrix.needsUpdate = true;
}