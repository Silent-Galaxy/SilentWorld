import * as THREE from 'three';
import { ALPINE_MARSH, ALPINE_STREAM_PATH, sampleAlpineMarshLobeRadius } from '../../model/world/AlpineMountainData.ts';
import { sampleTerrainHeight, sampleTerrainWeights } from '../../model/world/TerrainSampler.ts';

export function buildAlpineProxyGeometry(): THREE.BufferGeometry {
  const spanX = 2240;
  const spanZ = 1160;
  const segX = 96;
  const segZ = 52;
  const centerX = -965;
  const centerZ = -1100;
  const geo = new THREE.PlaneGeometry(spanX, spanZ, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const weights = new Float32Array(pos.count * 4);
  const stepX = spanX / segX;
  const stepZ = spanZ / segZ;
  const gridW = segX + 3;
  const gridH = segZ + 3;
  const hGrid = new Float32Array(gridW * gridH);
  const minX = centerX - spanX * 0.5;
  const minZ = centerZ - spanZ * 0.5;

  for (let gz = 0; gz < gridH; gz++) {
    const wz = minZ + (gz - 1) * stepZ;
    for (let gx = 0; gx < gridW; gx++) {
      const wx = minX + (gx - 1) * stepX;
      const sample = sampleTerrainWeights(wx, wz);
      hGrid[gz * gridW + gx] = sample.height;
      if (gx >= 1 && gx <= segX + 1 && gz >= 1 && gz <= segZ + 1) {
        const i = (gz - 1) * (segX + 1) + (gx - 1);
        pos.setY(i, sample.height);
        const p = i * 4;
        weights[p] = sample.grass;
        weights[p + 1] = sample.sand;
        weights[p + 2] = sample.mud;
        weights[p + 3] = sample.cobble;
      }
    }
  }
  for (let gz = 0; gz <= segZ; gz++) {
    for (let gx = 0; gx <= segX; gx++) {
      const i = gz * (segX + 1) + gx;
      const gIdx = (gz + 1) * gridW + (gx + 1);
      const nx = (hGrid[gIdx - 1] - hGrid[gIdx + 1]) / (2 * stepX);
      const nz = (hGrid[gIdx - gridW] - hGrid[gIdx + gridW]) / (2 * stepZ);
      const inv = 1 / Math.hypot(nx, 1, nz);
      norm.setXYZ(i, nx * inv, inv, nz * inv);
    }
  }
  norm.needsUpdate = true;
  geo.setAttribute('aSurfWeights', new THREE.BufferAttribute(weights, 4));
  geo.translate(centerX, 0, centerZ);
  geo.computeBoundingSphere();
  return geo;
}

export function buildSummitGlacierGeometry(): THREE.BufferGeometry {
  const segU = 18;
  const segV = 22;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const cx = -231 + v * 18;
    const cz = -924 + v * 48;
    const halfW = 28 * Math.sin(0.25 + v * 2.1) + 10 * (1 - v);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const lat = (u - 0.5) * 2 * halfW;
      const wx = cx + lat * 0.92;
      const wz = cz - lat * 0.38;
      const terrY = sampleTerrainHeight(wx, wz);
      const ridgeBump = Math.sin(u * 14 + v * 9) * 0.55 + Math.cos(v * 11) * 0.45;
      const edgeDrop = Math.pow(Math.abs(u - 0.5) * 2, 2.5) * 1.1;
      const melt = Math.max(0, Math.min(1, (v - 0.45) / 0.55));
      positions.push(wx, terrY + 1.15 + ridgeBump - edgeDrop, wz);
      uvs.push(u, v);
      colors.push(melt, 1, 1);
    }
  }
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export function buildStreamAndWaterfallGeometry(): THREE.BufferGeometry {
  const subsPerSeg = 7;
  const nodes: { x: number; y: number; z: number; hw: number; cascade: number }[] = [];
  for (let i = 0; i < ALPINE_STREAM_PATH.length - 1; i++) {
    const a = ALPINE_STREAM_PATH[i];
    const b = ALPINE_STREAM_PATH[i + 1];
    const segDx = b.x - a.x;
    const segDz = b.z - a.z;
    const segLen = Math.max(0.1, Math.hypot(segDx, segDz));
    const ux = segDx / segLen;
    const uz = segDz / segLen;
    const isDrop = b.cascade > 0.75;
    const count = i === ALPINE_STREAM_PATH.length - 2 ? subsPerSeg + 1 : subsPerSeg;

    for (let k = 0; k < count; k++) {
      const t = k / subsPerSeg;
      const archFwd = isDrop ? Math.sin(t * Math.PI) * 5.2 : 0;
      const x = a.x + segDx * t + ux * archFwd;
      const z = a.z + segDz * t + uz * archFwd;
      const cascade = isDrop ? Math.max(0.65, Math.sin(t * Math.PI * 0.85 + 0.25)) : a.cascade + (b.cascade - a.cascade) * t;
      const terrY = sampleTerrainHeight(x, z);
      const pathY = a.y + (b.y - a.y) * (isDrop ? Math.pow(t, 1.32) : t);
      const isTail = i === ALPINE_STREAM_PATH.length - 2;
      const y = isTail
        ? pathY
        : isDrop
          ? Math.max(terrY + 2.8, pathY + 1.9)
          : Math.max(terrY + 1.05, pathY + 0.45);
      nodes.push({
        x,
        y: isTail ? y : Math.max(y, ALPINE_MARSH.waterY + 0.12),
        z,
        hw: (a.width + (b.width - a.width) * t) * (isDrop ? 0.88 : 0.76),
        cascade
      });
    }
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let arcV = 0;

  for (let i = 0; i < nodes.length; i++) {
    const prev = nodes[Math.max(0, i - 1)];
    const cur = nodes[i];
    const next = nodes[Math.min(nodes.length - 1, i + 1)];
    if (i > 0) arcV += Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z) * 0.075;
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.max(0.01, Math.hypot(tx, tz));
    const rx = -tz / len;
    const rz = tx / len;

    positions.push(cur.x - rx * cur.hw, cur.y, cur.z - rz * cur.hw);
    positions.push(cur.x + rx * cur.hw, cur.y, cur.z + rz * cur.hw);
    uvs.push(0, arcV, 1, arcV);
    colors.push(cur.cascade, 1, 1, cur.cascade, 1, 1);

    if (i < nodes.length - 1) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export function buildPlungePoolFoamGeometry(): THREE.BufferGeometry {
  const poolIndices = [3, 6, 10];
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const segs = 16;

  for (const idx of poolIndices) {
    const n = ALPINE_STREAM_PATH[idx];
    const baseY = idx === 10 ? ALPINE_MARSH.waterY + 0.08 : Math.max(sampleTerrainHeight(n.x, n.z) + 0.65, n.y + 0.3);
    const rad = n.width * 1.45;
    const center = positions.length / 3;
    positions.push(n.x, baseY, n.z);
    uvs.push(0.5, 0.5);
    colors.push(0.95, 1, 1);
    for (let s = 0; s < segs; s++) {
      const ang = (s / segs) * Math.PI * 2;
      positions.push(n.x + Math.cos(ang) * rad, baseY, n.z + Math.sin(ang) * rad);
      uvs.push(0.5 + Math.cos(ang) * 0.5, 0.5 + Math.sin(ang) * 0.5);
      colors.push(0.4, 1, 1);
      indices.push(center, center + 1 + ((s + 1) % segs), center + 1 + s);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export function buildMarshWaterGeometry(): THREE.BufferGeometry {
  const segs = 64;
  const rings = 20;
  const depthScale = 4.2;
  const positions: number[] = [ALPINE_MARSH.x, ALPINE_MARSH.waterY, ALPINE_MARSH.z];
  const centerDepth = Math.max(0.2, Math.min(1, (ALPINE_MARSH.waterY - sampleTerrainHeight(ALPINE_MARSH.x, ALPINE_MARSH.z)) / depthScale));
  const colors: number[] = [centerDepth, 1, 1];
  const indices: number[] = [];

  for (let rIdx = 1; rIdx <= rings; rIdx++) {
    const f = rIdx / rings;
    for (let aIdx = 0; aIdx < segs; aIdx++) {
      const ang = (aIdx / segs) * Math.PI * 2;
      const lobeR = sampleAlpineMarshLobeRadius(ang);
      const rad = lobeR * f * 1.08;
      const px = ALPINE_MARSH.x + Math.cos(ang) * rad;
      const pz = ALPINE_MARSH.z + Math.sin(ang) * rad;
      const bedY = sampleTerrainHeight(px, pz);
      const d = Math.max(0, Math.min(1, (ALPINE_MARSH.waterY - bedY) / depthScale));
      positions.push(px, ALPINE_MARSH.waterY, pz);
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
  return geo;
}