import { getChunkBounds } from '../../core/SpatialGrid3D.ts';
import { isNearAlpineMountain, sampleAlpineMountain } from './AlpineMountainData.ts';
import { fbm2D, hash2D } from './Noise2D.ts';
import { distanceToSegment2D, sampleTerrain } from './TerrainSampler.ts';
import { isOnWaterwayBridgeDeck, isUnderWaterwayBridge } from './WaterwayLayout.ts';
import { sampleWaterAt } from './WaterZones.ts';
import { WORLD_CONFIG } from './WorldConfig.ts';
import { ROAD_SEGMENTS } from './data/SurfaceZones.ts';
import { getCreatorFoliageInBounds, isBlankPlanetActive } from '../creator/CreatorWorldState.ts';

export type TreeSpecies = 'broadleaf' | 'pine' | 'cypress';

export interface TreeProp {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly rotY: number;
  readonly species: TreeSpecies;
  readonly tint: number;
}

export interface LampProp {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

export interface ChunkModelData {
  readonly key: string;
  readonly cx: number;
  readonly cz: number;
  readonly minX: number;
  readonly minZ: number;
  readonly trees: readonly TreeProp[];
  readonly lamps: readonly LampProp[];
}

const PLAZA_TREES: readonly {
  x: number; z: number; species: TreeSpecies; scale: number; rotY: number; tint: number;
}[] = [
  { x: -30.5, z: -30.5, species: 'broadleaf', scale: 1.08, rotY: 0.7, tint: 0.32 },
  { x: 30.5, z: -30.5, species: 'cypress', scale: 1.06, rotY: 2.1, tint: 0.68 },
  { x: -30.5, z: 30.5, species: 'cypress', scale: 1.06, rotY: 4.0, tint: 0.45 },
  { x: 30.5, z: 30.5, species: 'broadleaf', scale: 1.08, rotY: 5.2, tint: 0.78 },
  // Explicit plaza trees: the procedural pass skips zoneId !== null, so list them here.
  { x: 0.21, z: 4.69, species: 'broadleaf', scale: 1.16, rotY: 2.35, tint: 0.5 }
];

function isInsideOtherRoad(x: number, z: number, pad: number, skip?: (typeof ROAD_SEGMENTS)[number]): boolean {
  if (Math.hypot(x, z) < 38.5 + pad) return true;
  for (const road of ROAD_SEGMENTS) {
    if (road === skip) continue;
    if (distanceToSegment2D(x, z, road.x1, road.z1, road.x2, road.z2) < road.width * 0.5 + pad) return true;
  }
  return false;
}

function isTooCloseToTrees(x: number, z: number, trees: readonly TreeProp[], minDist: number): boolean {
  const minSq = minDist * minDist;
  for (const t of trees) {
    const dx = t.x - x;
    const dz = t.z - z;
    if (dx * dx + dz * dz < minSq) return true;
  }
  return false;
}

export function buildChunkData(cx: number, cz: number, key: string): ChunkModelData {
  const { chunkSize, seed } = WORLD_CONFIG;
  const bounds = getChunkBounds(cx, cz, chunkSize);
  const trees: TreeProp[] = [];
  const lamps: LampProp[] = [];
  const painted = getCreatorFoliageInBounds(bounds.minX, bounds.minZ, bounds.maxX, bounds.maxZ);
  for (let i = 0; i < painted.length; i++) {
    const pt = painted[i];
    trees.push({ x: pt.x, y: pt.y, z: pt.z, scale: pt.scale, rotY: pt.rotY, species: pt.species, tint: pt.tint });
  }
  if (isBlankPlanetActive()) {
    return { key, cx, cz, minX: bounds.minX, minZ: bounds.minZ, trees, lamps };
  }

  for (const pt of PLAZA_TREES) {
    if (pt.x >= bounds.minX && pt.x < bounds.maxX && pt.z >= bounds.minZ && pt.z < bounds.maxZ) {
      trees.push({ ...pt, y: sampleTerrain(pt.x, pt.z).height });
    }
  }

  for (const road of ROAD_SEGMENTS) {
    const dx = road.x2 - road.x1;
    const dz = road.z2 - road.z1;
    const len = Math.hypot(dx, dz);
    if (len < 1) continue;
    const ux = dx / len;
    const uz = dz / len;
    const nx = uz;
    const nz = -ux;

    // Streetlamps every 36m along sidewalk edge
    const lampOff = road.width * 0.5 + 1.15;
    for (let dist = 18; dist < len - 18; dist += 36) {
      const bx = road.x1 + ux * dist;
      const bz = road.z1 + uz * dist;
      for (const side of [-1, 1] as const) {
        const lx = bx + nx * lampOff * side;
        const lz = bz + nz * lampOff * side;
        if (lx < bounds.minX || lx >= bounds.maxX || lz < bounds.minZ || lz >= bounds.maxZ) continue;
        if (isInsideOtherRoad(lx, lz, 1.6, road) || isOnWaterwayBridgeDeck(lx, lz) || isUnderWaterwayBridge(lx, lz)) continue;
        const lSamp = sampleTerrain(lx, lz);
        if (lSamp.zoneId === 'central_plaza' || lSamp.zoneId === 'helipad_central') continue;
        lamps.push({ x: lx, y: lSamp.height, z: lz, yaw: Math.atan2(-nx * side, -nz * side) });
      }
    }

    // Boulevard shade trees staggered between lamps (cypress & broadleaf)
    const treeOff = road.width * 0.5 + 3.8;
    for (let dist = 32; dist < len - 24; dist += 28) {
      const bx = road.x1 + ux * dist;
      const bz = road.z1 + uz * dist;
      for (const side of [-1, 1] as const) {
        const tx = bx + nx * treeOff * side;
        const tz = bz + nz * treeOff * side;
        if (tx < bounds.minX || tx >= bounds.maxX || tz < bounds.minZ || tz >= bounds.maxZ) continue;
        if (isInsideOtherRoad(tx, tz, 3.2, road) || isOnWaterwayBridgeDeck(tx, tz) || isUnderWaterwayBridge(tx, tz)) continue;
        const tSamp = sampleTerrain(tx, tz);
        if (tSamp.surface === 'sand' || tSamp.surface === 'mud' || tSamp.zoneId !== null || sampleWaterAt(tx, tz, tSamp.height).kind !== 'none') continue;
        const r = hash2D(Math.round(tx), Math.round(tz), seed + 512);
        trees.push({
          x: tx,
          y: tSamp.height,
          z: tz,
          scale: 0.92 + r * 0.32,
          rotY: r * Math.PI * 2,
          species: r > 0.42 ? 'cypress' : 'broadleaf',
          tint: hash2D(Math.round(tx * 2), Math.round(tz * 2), seed + 613)
        });
      }
    }
  }

  // Stratified jittered grid for organic forest groves & urban parks
  const gridCells = 6;
  const cellSpan = chunkSize / gridCells;
  for (let gx = 0; gx < gridCells; gx++) {
    for (let gz = 0; gz < gridCells; gz++) {
      const idx = gx * gridCells + gz;
      const wxCell = cx * gridCells + gx;
      const wzCell = cz * gridCells + gz;
      const jx = 0.16 + hash2D(wxCell * 31, wzCell * 17, seed + 101) * 0.68;
      const jz = 0.16 + hash2D(wxCell * 19, wzCell * 37, seed + 202) * 0.68;
      const x = bounds.minX + (gx + jx) * cellSpan;
      const z = bounds.minZ + (gz + jz) * cellSpan;

      if (isInsideOtherRoad(x, z, 4.8)) continue;
      if (isTooCloseToTrees(x, z, trees, 6.8)) continue;

      const nearAlpine = isNearAlpineMountain(x, z);
      const grove = fbm2D(x * 0.011, z * 0.011, seed + 77, 3);
      if (grove < (nearAlpine ? 0.33 : 0.39)) continue;

      const sample = sampleTerrain(x, z);
      if (sample.surface !== 'grass' || sample.zoneId !== null || sample.height > 345 || sampleWaterAt(x, z, sample.height).kind !== 'none') continue;
      if (nearAlpine) {
        const alp = sampleAlpineMountain(x, z, sample.height);
        if (alp.streamMask > 0.14 || alp.marshMask > 0.36 || alp.snowMask > 0.25 || alp.roadMask > 0.05 || alp.skiMask > 0.05 || alp.stairMask > 0.05) continue;
      }
      const slopeX = Math.abs(sampleTerrain(x + 2, z).height - sampleTerrain(x - 2, z).height) * 0.25;
      const slopeZ = Math.abs(sampleTerrain(x, z + 2).height - sampleTerrain(x, z - 2).height) * 0.25;
      if (Math.max(slopeX, slopeZ) > (nearAlpine ? 0.8 : 0.7)) continue;

      const spRand = hash2D(wxCell * 7 + idx, wzCell * 11 - idx, seed + 309);
      const species: TreeSpecies =
        sample.height > 7.0
          ? spRand > (nearAlpine ? 0.12 : 0.22)
            ? 'pine'
            : nearAlpine ? 'cypress' : 'broadleaf'
          : spRand > 0.74
            ? 'cypress'
            : spRand > 0.44
              ? 'pine'
              : 'broadleaf';

      trees.push({
        x,
        y: sample.height,
        z,
        scale: 0.74 + hash2D(wxCell + idx, wzCell - idx, seed + 303) * 0.85,
        rotY: hash2D(wxCell * 13, wzCell * 29, seed + 404) * Math.PI * 2,
        species,
        tint: hash2D(wxCell * 17, wzCell * 23, seed + 707)
      });
    }
  }

  return { key, cx, cz, minX: bounds.minX, minZ: bounds.minZ, trees, lamps };
}