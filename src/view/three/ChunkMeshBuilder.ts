import * as THREE from 'three';
import type { ChunkModelData } from '../../model/world/ChunkDataBuilder.ts';
import type { MaterialPalette } from './MaterialPalette.ts';
import { populateTerrainLayer } from './ChunkTerrainLayer.ts';
import { populatePropsLayer } from './ChunkPropsLayer.ts';

export function buildChunkGroup(
  chunk: ChunkModelData,
  palette: MaterialPalette
): THREE.Group {
  const group = new THREE.Group();
  group.name = `chunk:${chunk.key}`;
  populateTerrainLayer(group, chunk, palette);
  populatePropsLayer(group, chunk, palette);
  return group;
}

export function disposeChunkGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (!obj.userData.sharedGeo) {
        obj.geometry.dispose();
      }
      if (obj.userData.ownedMat && obj.material instanceof THREE.Material) {
        obj.material.dispose();
      }
    }
  });
}