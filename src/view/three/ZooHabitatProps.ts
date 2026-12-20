import * as THREE from 'three';
import { ZOO_AVIARY_PERCHES, ZOO_ENCLOSURES, zooGroundHeight, type ZooBiome } from '../../model/world/data/ZooLayout.ts';
import { populateTreeBucket, SPECIES_TINTS, type TreePlacement } from './ChunkPropsLayer.ts';
import { mergeNormalizedGeos, pushTiledBox, scalePlaneUvs, type DisposableGroup } from './DisposableGroup.ts';
import { pushNaturalBoulderCluster } from './PropGeometryBuilder.ts';
import type { MaterialPalette } from './MaterialPalette.ts';
import type { TexturePack } from './TextureLibrary.ts';
import { populateZooAquariumProps } from './ZooAquariumProps.ts';
import { populateZooShelters } from './ZooShelterProps.ts';

const BIOME_COLORS: Record<ZooBiome, number> = {
  savanna: 0xf2dfc0, forest: 0xa6bf8e, alpine: 0xd5dcd4, autumn: 0xd8a884, meadow: 0xaed196, mud: 0xc2ab96, aquatic: 0xd0d4da
};

function pushCyl(arr: THREE.BufferGeometry[], rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number): void {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  arr.push(g);
}

function pushSubPlane(arr: THREE.BufferGeometry[], w: number, d: number, x: number, y: number, z: number): void {
  const g = new THREE.PlaneGeometry(w, d, Math.max(1, Math.ceil(w / 4)), Math.max(1, Math.ceil(d / 4)));
  scalePlaneUvs(g, w, d, 5.5);
  g.rotateX(-Math.PI / 2);
  g.translate(x, y, z);
  arr.push(g);
}


function flushMerged(group: THREE.Group, res: DisposableGroup, parts: THREE.BufferGeometry[], mat: THREE.Material, cast: boolean, receive: boolean): void {
  if (parts.length === 0) return;
  const m = new THREE.Mesh(res.trackGeo(mergeNormalizedGeos(parts)), mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  group.add(m);
}

const ACACIA_TINTS: readonly [number, number, number] = [0x769447, 0x8ca855, 0x67823d];
const AUTUMN_TINTS: readonly [number, number, number] = [0xd46a2e, 0xe28738, 0xb84a24];

export function populateZooHabitatProps(
  group: THREE.Group,
  res: DisposableGroup,
  textures?: TexturePack,
  palette?: MaterialPalette
): THREE.InstancedMesh[] {
  const stoneParts: THREE.BufferGeometry[] = [];
  const sandRockParts: THREE.BufferGeometry[] = [];
  const woodParts: THREE.BufferGeometry[] = [];
  const hayParts: THREE.BufferGeometry[] = [];
  const carrotParts: THREE.BufferGeometry[] = [];
  const mudParts: THREE.BufferGeometry[] = [];
  const darkParts: THREE.BufferGeometry[] = [];
  const waterParts: THREE.BufferGeometry[] = [];
  const floorBuckets = new Map<ZooBiome, THREE.BufferGeometry[]>();
  const treeBuckets: Record<'acacia' | 'pine' | 'broadleaf' | 'autumn', TreePlacement[]> = {
    acacia: [], pine: [], broadleaf: [], autumn: []
  };

  for (const e of ZOO_ENCLOSURES) {
    const fl = floorBuckets.get(e.biome) ?? [];
    pushSubPlane(fl, e.maxX - e.minX - 0.25, e.maxZ - e.minZ - 0.25, (e.minX + e.maxX) * 0.5, 0.02, (e.minZ + e.maxZ) * 0.5);
    floorBuckets.set(e.biome, fl);

    if (e.id === 'zoo_aquarium') {
      populateZooAquariumProps(group, res, textures, palette);
      continue;
    }

    if (e.waterBowlR > 0) {
      pushCyl(stoneParts, e.waterBowlR, e.waterBowlR * 1.12, 0.2, 16, e.waterLookAt[0], 0.1, e.waterLookAt[1]);
      const p = new THREE.CircleGeometry(e.waterBowlR * 0.84, 16);
      p.rotateX(-Math.PI / 2); p.translate(e.waterLookAt[0], 0.21, e.waterLookAt[1]);
      waterParts.push(p);
    }
    const rArr = e.biome === 'savanna' ? sandRockParts : stoneParts;
    for (const b of e.boulders) pushNaturalBoulderCluster(rArr, b.x, zooGroundHeight(b.x, b.z), b.z, b.scale, Math.round(Math.abs(b.x * 7 + b.z * 13)));
    for (const t of e.trees) {
      const seed = Math.abs(Math.sin(t.x * 12.9898 + t.z * 78.233));
      treeBuckets[t.kind].push({
        x: t.x, y: zooGroundHeight(t.x, t.z), z: t.z,
        scale: t.scale ?? (0.9 + seed * 0.22),
        rotY: t.rotY ?? (seed * Math.PI * 2),
        tint: (seed * 7.13) % 1
      });
    }
    if (e.foodSize[0] > 0) {
      const fArr = e.id === 'zoo_rabbits' ? carrotParts : e.id === 'zoo_deer' || e.id === 'zoo_goats' || e.id === 'zoo_bears' ? hayParts : woodParts;
      pushTiledBox(fArr, e.foodSize[0], 0.36, e.foodSize[1], e.foodLookAt[0], 0.18, e.foodLookAt[1], 1.2);
    }
    if (e.id === 'zoo_aviary') {
      for (const p of ZOO_AVIARY_PERCHES) {
        pushCyl(woodParts, 0.1, 0.16, p[1], 7, p[0], p[1] * 0.5, p[2]);
        pushTiledBox(woodParts, 0.72, 0.1, 0.22, p[0], p[1], p[2], 1.0);
      }
    } else if (e.id === 'zoo_goats') pushTiledBox(stoneParts, 1.8, 0.65, 1.6, -97.2, 0.33, 99.9, 1.5);
    else if (e.id === 'zoo_pigs') pushCyl(mudParts, 2.1, 2.2, 0.03, 16, e.restPos[0], 0.025, e.restPos[1]);
  }
  populateZooShelters(woodParts, stoneParts, darkParts);

  for (const [biome, parts] of floorBuckets) {
    const map = biome === 'mud' ? textures?.mud.diff : biome === 'savanna' ? textures?.beach.diff : biome === 'alpine' ? textures?.mossRock.diff : biome === 'aquatic' ? textures?.granite.diff : textures?.grassDiff;
    const nor = biome === 'mud' ? textures?.mud.nor : biome === 'savanna' ? textures?.beach.nor : biome === 'alpine' ? textures?.mossRock.nor : biome === 'aquatic' ? textures?.granite.nor : textures?.foliageNor;
    flushMerged(group, res, parts, res.trackMat(new THREE.MeshStandardMaterial({ color: BIOME_COLORS[biome], map, normalMap: nor, roughness: 0.92, metalness: 0.0 })), false, true);
  }
  const std = (c: number, r = 0.88, map?: THREE.Texture, nor?: THREE.Texture, arm?: THREE.Texture, nScale = 0.85): THREE.MeshStandardMaterial =>
    res.trackMat(new THREE.MeshStandardMaterial({
      color: c, map, normalMap: nor, roughnessMap: arm, normalScale: new THREE.Vector2(nScale, nScale), roughness: r, metalness: 0.0
    }));
  flushMerged(group, res, stoneParts, palette?.landmarks.rock ?? std(0x9ea5ae, 0.9, textures?.mossRock.diff, textures?.mossRock.nor, undefined, 0.95), true, true);
  flushMerged(group, res, sandRockParts, std(0xc59a68, 0.9, textures?.beach.diff, textures?.beach.nor, undefined, 1.0), true, true);
  flushMerged(group, res, woodParts, palette?.landmarks.timber ?? std(0xad8058, 0.84, textures?.bark.diff, textures?.bark.nor), true, true);
  flushMerged(group, res, hayParts, palette?.landmarks.hay ?? std(0xd4ae48, 0.94, textures?.grassDiff, textures?.foliageNor), true, true);
  flushMerged(group, res, carrotParts, std(0xea580c, 0.72, textures?.mud.diff, textures?.foliageNor), true, true);
  flushMerged(group, res, mudParts, res.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b281c, map: textures?.mud.diff, normalMap: textures?.mud.nor, roughness: 0.22, metalness: 0.0 })), false, true);
  flushMerged(group, res, darkParts, res.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b3128, roughness: 0.96, metalness: 0.0 })), false, true);
  flushMerged(group, res, waterParts, palette?.landmarks.water ?? res.trackMat(new THREE.MeshPhysicalMaterial({ color: 0x0d6b8a, normalMap: textures?.waterNor, roughness: 0.08, metalness: 0.0, clearcoat: 1.0, transparent: true, opacity: 0.84 })), false, false);

  const instancedTrees: THREE.InstancedMesh[] = [];
  if (palette) {
    const specs = [
      { list: treeBuckets.broadleaf, geos: palette.treeGeos.broadleaf, pal: SPECIES_TINTS.broadleaf },
      { list: treeBuckets.pine, geos: palette.treeGeos.pine, pal: SPECIES_TINTS.pine },
      { list: treeBuckets.acacia, geos: palette.acaciaGeo, pal: ACACIA_TINTS },
      { list: treeBuckets.autumn, geos: palette.treeGeos.broadleaf, pal: AUTUMN_TINTS }
    ] as const;
    for (const s of specs) {
      const built = populateTreeBucket(group, s.list, s.geos, s.pal, palette);
      if (built) instancedTrees.push(built.trunks, built.crowns);
    }
  }
  return instancedTrees;
}