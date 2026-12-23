import * as THREE from 'three';
import { mergeNormalizedGeos } from './DisposableGroup.ts';

export const SKY_RING_CX = -60.5;
export const SKY_RING_CZ = 74.0;
export const SKY_RING_RADIUS = 26.5;

export function sampleSkyRingY(theta: number): number {
  return 9.9 + Math.cos(theta * 2.0) * 4.8;
}

const SECTION_PROFILE: readonly (readonly [number, number])[] = [
  [-2.25, -1.05], [-1.55, -1.65], [1.55, -1.65], [2.25, -1.05],
  [2.25, 1.05], [1.55, 1.65], [-1.55, 1.65], [-2.25, 1.05]
];

export function buildSkyTubeGeo(radialScale = 1.0, segs = 56): THREE.BufferGeometry {
  const n = SECTION_PROFILE.length;
  const ringVerts = n + 1;
  const pos = new Float32Array((segs + 1) * ringVerts * 3);
  const uv = new Float32Array((segs + 1) * ringVerts * 2);
  const cols = new Float32Array((segs + 1) * ringVerts * 3);
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const th = u * Math.PI * 2;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const cy = sampleSkyRingY(th);
    for (let j = 0; j < ringVerts; j++) {
      const [offR, offY] = SECTION_PROFILE[j % n];
      const rad = SKY_RING_RADIUS + offR * radialScale;
      const idx = i * ringVerts + j;
      pos[idx * 3] = SKY_RING_CX + c * rad;
      pos[idx * 3 + 1] = cy + offY * radialScale;
      pos[idx * 3 + 2] = SKY_RING_CZ + s * rad;
      uv[idx * 2] = u * 18;
      uv[idx * 2 + 1] = j / n;
      cols[idx * 3] = Math.max(0, Math.min(1, (1.65 - offY) / 3.3));
      cols[idx * 3 + 1] = (offR + 2.25) / 4.5;
      cols[idx * 3 + 2] = 1;
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * ringVerts + j;
      const b = (i + 1) * ringVerts + j;
      const c = (i + 1) * ringVerts + j + 1;
      const d = i * ringVerts + j + 1;
      indices.push(a, d, b, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildSkySupportsAndRibs(): { readonly ironGeo: THREE.BufferGeometry; readonly goldGeo: THREE.BufferGeometry } {
  const ironParts: THREE.BufferGeometry[] = [];
  const goldParts: THREE.BufferGeometry[] = [];
  const piers: readonly (readonly [number, number])[] = [[-43.2, 60.8], [-70.8, 60.8], [-70.8, 89.2], [-43.2, 89.2]];
  const up = new THREE.Vector3(0, 1, 0);
  const aVec = new THREE.Vector3();
  const bVec = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  for (const [px, pz] of piers) {
    const th = Math.atan2(pz - SKY_RING_CZ, px - SKY_RING_CX);
    const tx = SKY_RING_CX + Math.cos(th) * SKY_RING_RADIUS;
    const tz = SKY_RING_CZ + Math.sin(th) * SKY_RING_RADIUS;
    const ty = sampleSkyRingY(th) - 1.84;
    aVec.set(px, 0, pz);
    bVec.set(tx, ty, tz);
    dir.subVectors(bVec, aVec);
    const strut = new THREE.CylinderGeometry(0.22, 0.36, dir.length(), 8);
    quat.setFromUnitVectors(up, dir.normalize());
    strut.applyQuaternion(quat);
    strut.translate((px + tx) * 0.5, ty * 0.5, (pz + tz) * 0.5);
    ironParts.push(strut);

    const saddle = new THREE.CylinderGeometry(0.44, 0.28, 0.18, 8);
    saddle.translate(tx, ty + 0.09, tz);
    goldParts.push(saddle);

    const collar = new THREE.CylinderGeometry(0.46, 0.54, 0.5, 10);
    collar.translate(px, 0.25, pz);
    goldParts.push(collar);
  }

  for (let i = 0; i < 16; i++) {
    const th = (i / 16) * Math.PI * 2;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const cx = SKY_RING_CX + c * SKY_RING_RADIUS;
    const cz = SKY_RING_CZ + s * SKY_RING_RADIUS;
    const cy = sampleSkyRingY(th);
    const targetParts = i % 2 === 0 ? goldParts : ironParts;
    for (let j = 0; j < SECTION_PROFILE.length; j++) {
      const [r0, y0] = SECTION_PROFILE[j];
      const [r1, y1] = SECTION_PROFILE[(j + 1) % SECTION_PROFILE.length];
      aVec.set(cx + c * r0 * 1.06, cy + y0 * 1.06, cz + s * r0 * 1.06);
      bVec.set(cx + c * r1 * 1.06, cy + y1 * 1.06, cz + s * r1 * 1.06);
      dir.subVectors(bVec, aVec);
      const bar = new THREE.CylinderGeometry(0.065, 0.065, dir.length() + 0.07, 6);
      quat.setFromUnitVectors(up, dir.normalize());
      bar.applyQuaternion(quat);
      bar.translate((aVec.x + bVec.x) * 0.5, (aVec.y + bVec.y) * 0.5, (aVec.z + bVec.z) * 0.5);
      targetParts.push(bar);
    }
  }

  return { ironGeo: mergeNormalizedGeos(ironParts), goldGeo: mergeNormalizedGeos(goldParts) };
}