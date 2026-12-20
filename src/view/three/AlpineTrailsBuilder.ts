import * as THREE from 'three';
import {
  ALPINE_CAR_ROAD,
  ALPINE_PARKING_SPOT,
  ALPINE_SKI_PISTE,
  ALPINE_STAIR_PATH
} from '../../model/world/AlpinePathsData.ts';
import { ALPINE_PEAK } from '../../model/world/AlpineMountainData.ts';
import { sampleTerrainHeight } from '../../model/world/TerrainSampler.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

function buildInstancedMat(color: number, roughness: number, metalness = 0.0): THREE.MeshStandardMaterial {
  return applyWorldCurvature(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
}

function addContinuousRail(
  group: THREE.Group,
  res: DisposableGroup,
  pts: readonly { x: number; y: number; z: number }[],
  mat: THREE.Material,
  height = 0.16,
  width = 0.12
): void {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.max(0.01, Math.hypot(b.x - a.x, b.z - a.z));
    const rx = (-(b.z - a.z) / len) * width * 0.5;
    const rz = ((b.x - a.x) / len) * width * 0.5;
    const p = pts[i];
    pos.push(p.x - rx, p.y, p.z - rz, p.x + rx, p.y, p.z + rz, p.x - rx, p.y + height, p.z - rz, p.x + rx, p.y + height, p.z + rz);
    if (i < pts.length - 1) {
      const k = i * 4;
      idx.push(k, k + 2, k + 6, k, k + 6, k + 4, k + 1, k + 7, k + 3, k + 1, k + 5, k + 7, k + 2, k + 3, k + 7, k + 2, k + 7, k + 6);
    }
  }
  const geo = res.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  group.add(new THREE.Mesh(geo, mat));
}

export interface AlpineTrailGroups {
  readonly stairGroup: THREE.Group;
  readonly roadRailGroup: THREE.Group;
  readonly skiGroup: THREE.Group;
}

export function populateAlpineTrailsAndSki(
  groups: AlpineTrailGroups,
  res: DisposableGroup,
  stoneMat: THREE.Material,
  woodMat: THREE.Material
): void {
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  // 1) Standardized Stone Staircase (~0.92m step pitch + continuous handrail)
  const stepGeo = res.trackGeo(new THREE.BoxGeometry(2.25, 0.58, 0.96));
  stepGeo.translate(0, -0.29, 0);
  const stepInst = new THREE.InstancedMesh(stepGeo, stoneMat, 1400);
  const railPostGeo = res.trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 1.05, 5));
  railPostGeo.translate(0, 0.5, 0);
  const stairPosts = new THREE.InstancedMesh(railPostGeo, woodMat, 320);
  const stairRailPts: { x: number; y: number; z: number }[] = [];
  let sIdx = 0;
  let srIdx = 0;

  for (let i = 0; i < ALPINE_STAIR_PATH.length - 1; i++) {
    const a = ALPINE_STAIR_PATH[i];
    const b = ALPINE_STAIR_PATH[i + 1];
    const dist2D = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const subCount = Math.max(1, Math.round(dist2D / 0.92));
    for (let k = 0; k < subCount && sIdx < 1400; k++) {
      const f = k / subCount;
      const sx = a.x + (b.x - a.x) * f;
      const sz = a.z + (b.z - a.z) * f;
      const sy = a.y + (b.y - a.y) * f;
      pos.set(sx, sy, sz);
      euler.set(0, yaw, 0);
      quat.setFromEuler(euler);
      scl.set(1, 1, 1);
      mat4.compose(pos, quat, scl);
      stepInst.setMatrixAt(sIdx, mat4);

      if (sIdx % 5 === 0) {
        const outX = sx - ALPINE_PEAK.x;
        const outZ = sz - ALPINE_PEAK.z;
        const oLen = Math.max(0.1, Math.hypot(outX, outZ));
        const rx = sx + (outX / oLen) * 1.05;
        const rz = sz + (outZ / oLen) * 1.05;
        stairRailPts.push({ x: rx, y: sy + 0.92, z: rz });
        if (srIdx < 320) {
          pos.set(rx, sy, rz);
          mat4.compose(pos, quat, scl);
          stairPosts.setMatrixAt(srIdx++, mat4);
        }
      }
      sIdx++;
    }
  }
  stepInst.count = sIdx;
  stairPosts.count = srIdx;
  stepInst.instanceMatrix.needsUpdate = true;
  stairPosts.instanceMatrix.needsUpdate = true;
  stepInst.userData.sharedGeo = true;
  stairPosts.userData.sharedGeo = true;
  groups.stairGroup.add(stepInst, stairPosts);
  addContinuousRail(groups.stairGroup, res, stairRailPts, woodMat, 0.08, 0.08);

  // 2) Mountain Highway Continuous Steel W-Beam Guardrail + Posts + Parking Rim
  const roadPostGeo = res.trackGeo(new THREE.BoxGeometry(0.16, 0.92, 0.16));
  roadPostGeo.translate(0, 0.44, 0);
  const roadPostMat = res.trackMat(buildInstancedMat(0xcbd5e1, 0.42, 0.85));
  const roadRailMat = res.trackMat(buildInstancedMat(0xdce3ec, 0.38, 0.85));
  const roadPosts = new THREE.InstancedMesh(roadPostGeo, roadPostMat, ALPINE_CAR_ROAD.length + 18);
  const roadRailPts: { x: number; y: number; z: number }[] = [];
  let pIdx = 0;
  for (let i = 4; i < ALPINE_CAR_ROAD.length; i++) {
    const n = ALPINE_CAR_ROAD[i];
    const outX = n.x - ALPINE_PEAK.x;
    const outZ = n.z - ALPINE_PEAK.z;
    const oLen = Math.max(0.1, Math.hypot(outX, outZ));
    const px = n.x + (outX / oLen) * (n.halfW + 0.55);
    const pz = n.z + (outZ / oLen) * (n.halfW + 0.55);
    const py = sampleTerrainHeight(px, pz);
    roadRailPts.push({ x: px, y: py + 0.62, z: pz });
    pos.set(px, py, pz);
    euler.set(0, Math.atan2(outX, outZ), 0);
    quat.setFromEuler(euler);
    scl.set(1, 1, 1);
    mat4.compose(pos, quat, scl);
    roadPosts.setMatrixAt(pIdx++, mat4);
  }
  for (let j = 0; j < 18; j++) {
    const ang = (j / 18) * Math.PI * 2;
    const px = ALPINE_PARKING_SPOT.x + Math.cos(ang) * (ALPINE_PARKING_SPOT.radius - 0.5);
    const pz = ALPINE_PARKING_SPOT.z + Math.sin(ang) * (ALPINE_PARKING_SPOT.radius - 0.5);
    pos.set(px, ALPINE_PARKING_SPOT.y, pz);
    euler.set(0, ang, 0);
    quat.setFromEuler(euler);
    mat4.compose(pos, quat, scl);
    roadPosts.setMatrixAt(pIdx++, mat4);
  }
  roadPosts.count = pIdx;
  roadPosts.instanceMatrix.needsUpdate = true;
  roadPosts.userData.sharedGeo = true;
  groups.roadRailGroup.add(roadPosts);
  addContinuousRail(groups.roadRailGroup, res, roadRailPts, roadRailMat, 0.24, 0.12);

  // 3) Ski Piste slalom flag gates (alternating Red & Blue) + orange edge poles
  const poleGeo = res.trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 2.35, 6));
  poleGeo.translate(0, 1.15, 0);
  const flagGeo = res.trackGeo(new THREE.BoxGeometry(0.85, 0.52, 0.04));
  flagGeo.translate(0.42, 1.98, 0);

  const redFlagMat = res.trackMat(buildInstancedMat(0xdc2626, 0.72));
  const blueFlagMat = res.trackMat(buildInstancedMat(0x2563eb, 0.72));
  const maxFlags = ALPINE_SKI_PISTE.length;
  const redFlags = new THREE.InstancedMesh(flagGeo, redFlagMat, maxFlags);
  const blueFlags = new THREE.InstancedMesh(flagGeo, blueFlagMat, maxFlags);
  const poles = new THREE.InstancedMesh(poleGeo, roadPostMat, maxFlags * 2);
  let rF = 0;
  let bF = 0;
  let poleI = 0;

  for (let i = 1; i < ALPINE_SKI_PISTE.length - 1; i += 2) {
    const n = ALPINE_SKI_PISTE[i];
    const sideYaw = Math.atan2(n.nx, n.nz);
    for (const side of [-1, 1] as const) {
      const fx = n.x + n.nx * side * (n.halfW - 1.1);
      const fz = n.z + n.nz * side * (n.halfW - 1.1);
      const fy = sampleTerrainHeight(fx, fz);
      pos.set(fx, fy - 0.1, fz);
      euler.set(0, sideYaw + (side > 0 ? Math.PI : 0), 0);
      quat.setFromEuler(euler);
      scl.set(1, 1, 1);
      mat4.compose(pos, quat, scl);
      poles.setMatrixAt(poleI++, mat4);
      if (side > 0) redFlags.setMatrixAt(rF++, mat4);
      else blueFlags.setMatrixAt(bF++, mat4);
    }
  }
  poles.count = poleI;
  redFlags.count = rF;
  blueFlags.count = bF;
  poles.instanceMatrix.needsUpdate = true;
  redFlags.instanceMatrix.needsUpdate = true;
  blueFlags.instanceMatrix.needsUpdate = true;
  poles.userData.sharedGeo = true;
  redFlags.userData.sharedGeo = true;
  blueFlags.userData.sharedGeo = true;
  groups.skiGroup.add(poles, redFlags, blueFlags);

  const addArch = (node: (typeof ALPINE_SKI_PISTE)[number], bannerMat: THREE.Material): void => {
    const arch = new THREE.Group();
    arch.position.set(node.x, sampleTerrainHeight(node.x, node.z), node.z);
    arch.rotation.y = Math.atan2(-node.nz, node.nx);
    const span = node.halfW * 1.35;
    for (const sx of [-span * 0.5, span * 0.5]) {
      const p = new THREE.Mesh(res.trackGeo(new THREE.BoxGeometry(0.45, 5.2, 0.45)), woodMat);
      p.position.set(sx, 2.5, 0);
      arch.add(p);
    }
    const bar = new THREE.Mesh(res.trackGeo(new THREE.BoxGeometry(span + 0.6, 1.05, 0.25)), bannerMat);
    bar.position.set(0, 4.7, 0);
    arch.add(bar);
    groups.skiGroup.add(arch);
  };
  addArch(ALPINE_SKI_PISTE[0], redFlagMat);
  const baseNode = ALPINE_SKI_PISTE[ALPINE_SKI_PISTE.length - 1];
  addArch(baseNode, blueFlagMat);

  // Cozy A-frame Timber Ski Base Chalet beside the finish apron
  const cx = baseNode.x - 16;
  const cz = baseNode.z + 10;
  const cy = sampleTerrainHeight(cx, cz);
  const chalet = new THREE.Group();
  chalet.position.set(cx, cy, cz);
  chalet.rotation.y = Math.atan2(-baseNode.nz, baseNode.nx);
  const deck = new THREE.Mesh(res.trackGeo(new THREE.BoxGeometry(9.5, 0.45, 8.0)), woodMat);
  deck.position.y = 0.2;
  const body = new THREE.Mesh(res.trackGeo(new THREE.BoxGeometry(7.2, 3.4, 5.8)), woodMat);
  body.position.y = 2.0;
  const roof = new THREE.Mesh(res.trackGeo(new THREE.ConeGeometry(5.6, 3.6, 4)), redFlagMat);
  roof.rotation.y = Math.PI * 0.25;
  roof.position.y = 5.4;
  chalet.add(deck, body, roof);
  groups.skiGroup.add(chalet);
}