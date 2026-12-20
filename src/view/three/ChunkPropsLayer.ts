import * as THREE from 'three';
import type { ChunkModelData, TreeProp, TreeSpecies } from '../../model/world/ChunkDataBuilder.ts';
import type { MaterialPalette } from './MaterialPalette.ts';

export interface TreePlacement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly rotY: number;
  readonly tint: number;
}

export const SPECIES_TINTS: Record<TreeSpecies, readonly [number, number, number]> = {
  broadleaf: [0x84c96d, 0x9ad878, 0xa8cf68],
  pine: [0x5a9659, 0x6ba664, 0x4b8250],
  cypress: [0x4c8a51, 0x5e9c5a, 0x3f7847]
};

const treeMat4 = new THREE.Matrix4();
const treeQuat = new THREE.Quaternion();
const treePos = new THREE.Vector3();
const treeScl = new THREE.Vector3();
const treeCA = new THREE.Color();
const treeCB = new THREE.Color();
const treeEuler = new THREE.Euler();

export function populateTreeBucket(
  group: THREE.Group,
  list: readonly TreePlacement[],
  geos: { readonly trunk: THREE.BufferGeometry; readonly crown: THREE.BufferGeometry },
  pal: readonly [number, number, number],
  palette: MaterialPalette
): { readonly trunks: THREE.InstancedMesh; readonly crowns: THREE.InstancedMesh } | null {
  if (list.length === 0) return null;
  const trunks = new THREE.InstancedMesh(geos.trunk, palette.treeTrunk, list.length);
  const crowns = new THREE.InstancedMesh(geos.crown, palette.treeLeaf, list.length);
  trunks.userData.sharedGeo = true;
  crowns.userData.sharedGeo = true;
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  crowns.castShadow = false;
  crowns.receiveShadow = false;
  crowns.userData.isFoliage = true;
  crowns.customDepthMaterial = palette.treeLeafDepth;

  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    treePos.set(t.x, t.y, t.z);
    const leanX = Math.sin(t.x * 1.7 + t.z * 0.9) * 0.045;
    const leanZ = Math.cos(t.x * 1.1 - t.z * 1.4) * 0.045;
    treeEuler.set(leanX, t.rotY, leanZ, 'YXZ');
    treeQuat.setFromEuler(treeEuler);
    const wMul = 0.9 + t.tint * 0.22;
    const hMul = 0.94 + (1 - t.tint) * 0.16;
    treeScl.set(t.scale * wMul, t.scale * hMul, t.scale * wMul);
    treeMat4.compose(treePos, treeQuat, treeScl);
    trunks.setMatrixAt(i, treeMat4);
    crowns.setMatrixAt(i, treeMat4);

    treeCA.setHex(pal[0]);
    treeCB.setHex(t.tint > 0.5 ? pal[2] : pal[1]);
    treeCA.lerp(treeCB, t.tint);
    crowns.setColorAt(i, treeCA);
  }
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  group.add(trunks, crowns);
  const instList = (group.userData.instancedMeshes as THREE.InstancedMesh[] | undefined) ?? [];
  instList.push(trunks, crowns);
  group.userData.instancedMeshes = instList;
  return { trunks, crowns };
}

function populateTrees(group: THREE.Group, trees: readonly TreeProp[], palette: MaterialPalette): void {
  const buckets: Record<TreeSpecies, TreeProp[]> = { broadleaf: [], pine: [], cypress: [] };
  for (const t of trees) buckets[t.species].push(t);
  for (const sp of ['broadleaf', 'pine', 'cypress'] as const) {
    populateTreeBucket(group, buckets[sp], palette.treeGeos[sp], SPECIES_TINTS[sp], palette);
  }
}

export function populatePropsLayer(
  group: THREE.Group,
  chunk: ChunkModelData,
  palette: MaterialPalette
): void {
  if (chunk.trees.length > 0) {
    populateTrees(group, chunk.trees, palette);
  }

  if (chunk.lamps.length > 0) {
    const poles = new THREE.InstancedMesh(palette.sharedPoleGeo, palette.lampPole, chunk.lamps.length);
    const bulbs = new THREE.InstancedMesh(palette.sharedBulbGeo, palette.lampBulb, chunk.lamps.length);
    const halos = new THREE.InstancedMesh(palette.sharedHaloGeo, palette.lampHalo, chunk.lamps.length);
    poles.userData.sharedGeo = true;
    bulbs.userData.sharedGeo = true;
    halos.userData.sharedGeo = true;
    poles.castShadow = true;

    const mat4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const yAxis = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < chunk.lamps.length; i++) {
      const l = chunk.lamps[i];
      pos.set(l.x, l.y, l.z);
      quat.setFromAxisAngle(yAxis, l.yaw);
      mat4.compose(pos, quat, one);
      poles.setMatrixAt(i, mat4);
      bulbs.setMatrixAt(i, mat4);
      halos.setMatrixAt(i, mat4);
    }
    group.add(poles, bulbs, halos);
    const instList = (group.userData.instancedMeshes as THREE.InstancedMesh[] | undefined) ?? [];
    instList.push(poles, bulbs, halos);
    group.userData.instancedMeshes = instList;
  }
}