import * as THREE from 'three';

const TEX_SIZE = 256;

function hashGrid(ix: number, iz: number, period: number, seed: number): number {
  const wx = ((ix % period) + period) % period;
  const wz = ((iz % period) + period) % period;
  let n = Math.imul(wx, 374761393) + Math.imul(wz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const z = v * period;
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hashGrid(ix, iz, period, seed);
  const b = hashGrid(ix + 1, iz, period, seed);
  const c = hashGrid(ix, iz + 1, period, seed);
  const d = hashGrid(ix + 1, iz + 1, period, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

function periodicFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += periodicNoise(u, v, p, seed + i * 71) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function periodicWorley(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells;
  const z = v * cells;
  const cx = Math.floor(x);
  const cz = Math.floor(z);
  let minD2 = 2.0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx;
      const gz = cz + dz;
      const px = gx + 0.15 + 0.7 * hashGrid(gx, gz, cells, seed);
      const pz = gz + 0.15 + 0.7 * hashGrid(gx, gz, cells, seed + 53);
      const ddx = px - x;
      const ddz = pz - z;
      const d2 = ddx * ddx + ddz * ddz;
      if (d2 < minD2) minD2 = d2;
    }
  }
  return Math.max(0, 1 - Math.sqrt(minD2) * 1.12);
}

/** Tileable 256x256 RGBA cloud & nebula LUT (R: cumulus, G: detail, B: cirrus, A: nebula). */
export function createSkyCloudTexture(): THREE.DataTexture {
  const data = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const fbmMain = periodicFbm(u, v, 4, 4, 1301);
      const billow = periodicWorley(u, v, 6, 2107) * 0.65 + periodicWorley(u, v, 12, 3109) * 0.35;
      const cumulus = Math.max(0, Math.min(1, fbmMain * 0.56 + billow * 0.44));
      const detail = periodicFbm(u + 0.21, v + 0.37, 10, 3, 4409);
      const warp = periodicNoise(u, v, 3, 5501) * 0.16;
      const cirrus = Math.max(0, Math.min(1, (periodicFbm(u + warp, v * 2.0, 4, 4, 6607) - 0.32) * 1.55));
      const neb = periodicFbm(u, v, 3, 4, 8803);
      const idx = (y * TEX_SIZE + x) * 4;
      data[idx] = Math.round(cumulus * 255);
      data[idx + 1] = Math.round(detail * 255);
      data[idx + 2] = Math.round(cirrus * 255);
      data[idx + 3] = Math.round(neb * 255);
    }
  }

  const tex = new THREE.DataTexture(data, TEX_SIZE, TEX_SIZE, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}