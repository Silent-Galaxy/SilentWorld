import * as THREE from 'three';
import { sampleTerrainWeights } from '../../model/world/TerrainSampler.ts';
import { WORLD_CONFIG } from '../../model/world/WorldConfig.ts';
import type { ChunkModelData } from '../../model/world/ChunkDataBuilder.ts';
import type { MaterialPalette } from './MaterialPalette.ts';

export function populateTerrainLayer(
  group: THREE.Group,
  chunk: ChunkModelData,
  palette: MaterialPalette
): void {
  const { chunkSize, chunkSegments } = WORLD_CONFIG;
  const geo = new THREE.PlaneGeometry(chunkSize, chunkSize, chunkSegments, chunkSegments);
  geo.rotateX(-Math.PI / 2);

  const centerX = chunk.minX + chunkSize * 0.5;
  const centerZ = chunk.minZ + chunkSize * 0.5;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const weights = new Float32Array(pos.count * 4);
  const step = chunkSize / chunkSegments;
  const span = chunkSegments + 3;
  const hGrid = new Float32Array(span * span);

  for (let gz = 0; gz < span; gz++) {
    const wz = chunk.minZ + (gz - 1) * step;
    for (let gx = 0; gx < span; gx++) {
      const wx = chunk.minX + (gx - 1) * step;
      const sample = sampleTerrainWeights(wx, wz);
      hGrid[gz * span + gx] = sample.height;
      if (gx >= 1 && gx <= chunkSegments + 1 && gz >= 1 && gz <= chunkSegments + 1) {
        const i = (gz - 1) * (chunkSegments + 1) + (gx - 1);
        pos.setY(i, sample.height);
        const p = i * 4;
        weights[p] = sample.grass;
        weights[p + 1] = sample.sand;
        weights[p + 2] = sample.mud;
        weights[p + 3] = sample.cobble;
      }
    }
  }

  for (let gz = 0; gz <= chunkSegments; gz++) {
    for (let gx = 0; gx <= chunkSegments; gx++) {
      const i = gz * (chunkSegments + 1) + gx;
      const gIdx = (gz + 1) * span + (gx + 1);
      const nx = hGrid[gIdx - 1] - hGrid[gIdx + 1];
      const ny = 2 * step;
      const nz = hGrid[gIdx - span] - hGrid[gIdx + span];
      const inv = 1 / Math.hypot(nx, ny, nz);
      norm.setXYZ(i, nx * inv, ny * inv, nz * inv);
    }
  }

  norm.needsUpdate = true;
  geo.setAttribute('aSurfWeights', new THREE.BufferAttribute(weights, 4));

  const mesh = new THREE.Mesh(geo, palette.terrain);
  mesh.position.set(centerX, 0, centerZ);
  mesh.receiveShadow = true;
  group.add(mesh);
}