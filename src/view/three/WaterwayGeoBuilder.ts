import * as THREE from 'three';
import { sampleTerrainHeight } from '../../model/world/TerrainSampler.ts';
import {
  CITY_MARSH_LAGOON,
  MARSH_WATERWAY_PATH,
  PLAZA_LAKESIDE_PIER,
  sampleBridgeProfileY,
  WATERWAY_BRIDGES
} from '../../model/world/WaterwayLayout.ts';
import { DisposableGroup, flushMergedGroup, pushTiledBox } from './DisposableGroup.ts';
import type { MaterialPalette } from './MaterialPalette.ts';

export function buildCityLagoonGeo(res: DisposableGroup): THREE.BufferGeometry {
  const minX = -118;
  const maxX = -14;
  const minZ = -120;
  const maxZ = -22;
  const step = 2.0;
  const nx = Math.round((maxX - minX) / step);
  const nz = Math.round((maxZ - minZ) / step);
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const vertDepth = new Float32Array((nx + 1) * (nz + 1));

  for (let iz = 0; iz <= nz; iz++) {
    const wz = minZ + iz * step;
    for (let ix = 0; ix <= nx; ix++) {
      const wx = minX + ix * step;
      const bed = sampleTerrainHeight(wx, wz);
      const rawD = (CITY_MARSH_LAGOON.waterY - bed) / CITY_MARSH_LAGOON.maxDepth;
      vertDepth[iz * (nx + 1) + ix] = rawD;
      positions.push(wx, CITY_MARSH_LAGOON.waterY, wz);
      colors.push(Math.max(0, Math.min(1, rawD)), 1, 1);
      uvs.push((wx - minX) / 22, (wz - minZ) / 22);
    }
  }
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * (nx + 1) + ix;
      const b = a + 1;
      const c = a + (nx + 1);
      const d = c + 1;
      if (Math.max(vertDepth[a], vertDepth[b], vertDepth[c], vertDepth[d]) > -0.06) indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return res.trackGeo(geo);
}

export function buildValleyWaterwayGeo(res: DisposableGroup): THREE.BufferGeometry {
  const subs = 10;
  const nodes: { x: number; y: number; z: number; hw: number; cascade: number }[] = [];
  for (let i = 0; i < MARSH_WATERWAY_PATH.length - 1; i++) {
    const a = MARSH_WATERWAY_PATH[i];
    const b = MARSH_WATERWAY_PATH[i + 1];
    const count = i === MARSH_WATERWAY_PATH.length - 2 ? subs + 1 : subs;
    for (let k = 0; k < count; k++) {
      const t = k / subs;
      const isDrop = Math.max(a.cascade, b.cascade) > 0.72;
      const y = a.waterY + (b.waterY - a.waterY) * (isDrop ? Math.pow(t, 1.2) : t);
      nodes.push({
        x: a.x + (b.x - a.x) * t,
        y: y + (i === 0 && k === 0 ? -0.02 : 0.01),
        z: a.z + (b.z - a.z) * t,
        hw: (a.halfW + (b.halfW - a.halfW) * t) * 1.08,
        cascade: a.cascade + (b.cascade - a.cascade) * t
      });
    }
  }
  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const idx: number[] = [];
  let arcV = 0;
  for (let i = 0; i < nodes.length; i++) {
    const prev = nodes[Math.max(0, i - 1)];
    const cur = nodes[i];
    const next = nodes[Math.min(nodes.length - 1, i + 1)];
    if (i > 0) arcV += Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z) * 0.07;
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.max(0.01, Math.hypot(tx, tz));
    const rx = -tz / len;
    const rz = tx / len;
    pos.push(cur.x - rx * cur.hw, cur.y, cur.z - rz * cur.hw, cur.x + rx * cur.hw, cur.y, cur.z + rz * cur.hw);
    uvs.push(0, arcV, 1, arcV);
    cols.push(cur.cascade, 1, 1, cur.cascade, 1, 1);
    if (i < nodes.length - 1) {
      const b = i * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return res.trackGeo(geo);
}

export function buildBridgesAndPier(
  bridgesGroup: THREE.Group,
  res: DisposableGroup,
  palette?: MaterialPalette
): void {
  const stoneParts: THREE.BufferGeometry[] = [];
  const deckParts: THREE.BufferGeometry[] = [];
  const timberParts: THREE.BufferGeometry[] = [];
  const segs = 14;

  for (const b of WATERWAY_BRIDGES) {
    const step = (b.halfSpanX * 2) / segs;
    for (let i = 0; i < segs; i++) {
      const x0 = -b.halfSpanX + i * step;
      const x1 = x0 + step;
      const y0 = sampleBridgeProfileY(x0 / b.halfSpanX, b.peakLift);
      const y1 = sampleBridgeProfileY(x1 / b.halfSpanX, b.peakLift);
      const rz = Math.atan2(y1 - y0, x1 - x0);
      const len = Math.hypot(x1 - x0, y1 - y0) + 0.16;
      const mx = b.cx + (x0 + x1) * 0.5;
      const my = (y0 + y1) * 0.5;
      pushTiledBox(deckParts, len, 0.36, b.halfW * 2 - 0.88, mx, my - 0.18, b.cz, 2.5, 0, 0, rz);
      for (const s of [-1, 1] as const) {
        pushTiledBox(stoneParts, len, 0.94, 0.44, mx, my + 0.24, b.cz + s * (b.halfW - 0.22), 1.8, 0, 0, rz);
        pushTiledBox(deckParts, len, 0.12, 0.52, mx, my + 0.72, b.cz + s * (b.halfW - 0.22), 1.8, 0, 0, rz);
      }
    }
    for (const s of [-1, 1] as const) {
      pushTiledBox(stoneParts, 1.8, 3.2, b.halfW * 2 + 0.35, b.cx + s * 12.6, -0.7, b.cz, 2.2);
    }
  }

  const p = PLAZA_LAKESIDE_PIER;
  const pLen = p.maxZ - p.minZ;
  const pMidZ = (p.minZ + p.maxZ) * 0.5;
  pushTiledBox(stoneParts, p.halfW * 2 + 0.4, 0.55, 3.2, p.x, p.deckY - 0.24, p.maxZ - 1.5, 1.6);
  pushTiledBox(timberParts, p.halfW * 2, 0.24, pLen, p.x, p.deckY - 0.12, pMidZ, 2.2);
  for (let pz = p.minZ + 1.2; pz <= p.maxZ - 2.0; pz += 4.2) {
    for (const s of [-1, 1] as const) {
      pushTiledBox(timberParts, 0.24, 3.4, 0.24, p.x + s * (p.halfW - 0.22), p.deckY - 1.7, pz, 1.4);
      pushTiledBox(stoneParts, 0.28, 0.62, 0.28, p.x + s * (p.halfW - 0.22), p.deckY + 0.31, pz, 1.0);
    }
  }
  for (const s of [-1, 1] as const) {
    pushTiledBox(timberParts, 0.12, 0.12, pLen - 2.2, p.x + s * (p.halfW - 0.22), p.deckY + 0.58, pMidZ - 1.0, 2.0);
  }

  const stoneMat = palette?.landmarks.concrete ?? res.trackMat(new THREE.MeshStandardMaterial({ color: 0xaeb4bd, roughness: 0.88 }));
  const deckMat = palette?.landmarks.granite ?? res.trackMat(new THREE.MeshStandardMaterial({ color: 0x47505a, roughness: 0.82 }));
  const timberMat = palette?.landmarks.timber ?? res.trackMat(new THREE.MeshStandardMaterial({ color: 0x8a6544, roughness: 0.86 }));
  flushMergedGroup(bridgesGroup, res, stoneParts, stoneMat, true, true);
  flushMergedGroup(bridgesGroup, res, deckParts, deckMat, true, true);
  flushMergedGroup(bridgesGroup, res, timberParts, timberMat, true, true);
}