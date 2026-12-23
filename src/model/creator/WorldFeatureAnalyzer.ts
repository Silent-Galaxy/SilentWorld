import type { CreatorFoliageGrid, PaintedTreeSpecies } from './CreatorFoliageGrid.ts';
import { GRID_STEP_M, type CreatorTerrainGrid } from './CreatorTerrainGrid.ts';
import { DRY_WATER_Y, WATER_STEP_M, type CreatorWaterGrid } from './CreatorWaterGrid.ts';

const BLK = 32;
const SURF_NAMES = ['none', 'grass', 'sand', 'mud', 'cobble', 'rock', 'asphalt'] as const;

export interface TerrainRegionFeature {
  readonly id: string;
  readonly kind: 'hill' | 'basin';
  readonly center: readonly [number, number];
  readonly bounds: readonly [number, number, number, number];
  readonly radiusM: number;
  readonly areaM2: number;
  readonly peakDeltaM: number;
}

export interface WaterBodyFeature {
  readonly id: string;
  readonly center: readonly [number, number];
  readonly bounds: readonly [number, number, number, number];
  readonly areaM2: number;
  readonly surfaceY: number;
  readonly preset: string;
}

export interface ForestGroveFeature {
  readonly id: string;
  readonly center: readonly [number, number];
  readonly radiusM: number;
  readonly treeCount: number;
  readonly dominantSpecies: PaintedTreeSpecies;
}

export interface BiomePatchSummary {
  readonly surface: string;
  readonly areaM2: number;
  readonly center: readonly [number, number];
}

export interface WorldFeaturesManifest {
  readonly hills: readonly TerrainRegionFeature[];
  readonly basins: readonly TerrainRegionFeature[];
  readonly waterBodies: readonly WaterBodyFeature[];
  readonly biomes: readonly BiomePatchSummary[];
  readonly forests: readonly ForestGroveFeature[];
}

function clusterCells(
  cellMap: Map<string, number>,
  kind: 'hill' | 'basin',
  stepM: number,
  maxItems = 10
): TerrainRegionFeature[] {
  const visited = new Set<string>();
  const out: TerrainRegionFeature[] = [];

  for (const [startKey, startVal] of cellMap) {
    if (visited.has(startKey)) continue;
    const queue = [startKey];
    visited.add(startKey);
    let count = 0;
    let sumX = 0, sumZ = 0;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let extreme = startVal;

    while (queue.length > 0) {
      const k = queue.pop()!;
      const [gxStr, gzStr] = k.split(',');
      const gx = Number(gxStr);
      const gz = Number(gzStr);
      const val = cellMap.get(k) ?? 0;
      const wx = gx * stepM;
      const wz = gz * stepM;
      count++;
      sumX += wx; sumZ += wz;
      if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
      if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
      if (kind === 'hill' ? val > extreme : val < extreme) extreme = val;

      for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nk = `${gx + ox},${gz + oz}`;
        if (!visited.has(nk) && cellMap.has(nk)) {
          visited.add(nk);
          queue.push(nk);
        }
      }
    }

    if (count < 2) continue;
    const cx = Math.round(sumX / count);
    const cz = Math.round(sumZ / count);
    const rad = Math.round(Math.max(maxX - minX, maxZ - minZ) * 0.5);
    out.push({
      id: `${kind}_${out.length + 1}`,
      kind,
      center: [cx, cz],
      bounds: [minX, minZ, maxX, maxZ],
      radiusM: Math.max(stepM, rad),
      areaM2: count * stepM * stepM,
      peakDeltaM: Math.round(extreme * 10) / 10
    });
  }

  out.sort((a, b) => b.areaM2 - a.areaM2);
  return out.slice(0, maxItems);
}

export function analyzeWorldFeatures(
  terrain: CreatorTerrainGrid,
  water: CreatorWaterGrid,
  foliage: CreatorFoliageGrid
): WorldFeaturesManifest {
  const maps = terrain.getBlockMaps();
  const hillCells = new Map<string, number>();
  const basinCells = new Map<string, number>();
  const biomeAcc = new Map<number, { count: number; sumX: number; sumZ: number }>();

  for (const [key, hArr] of maps.heightBlocks) {
    const [bxStr, bzStr] = key.split(',');
    const bx = Number(bxStr), bz = Number(bzStr);
    for (let lz = 0; lz < BLK; lz++) {
      for (let lx = 0; lx < BLK; lx++) {
        const dh = hArr[lz * BLK + lx];
        if (dh >= 1.5) hillCells.set(`${bx * BLK + lx},${bz * BLK + lz}`, dh);
        else if (dh <= -1.5) basinCells.set(`${bx * BLK + lx},${bz * BLK + lz}`, dh);
      }
    }
  }

  for (const [key, bArr] of maps.biomeBlocks) {
    const [bxStr, bzStr] = key.split(',');
    const bx = Number(bxStr), bz = Number(bzStr);
    for (let lz = 0; lz < BLK; lz++) {
      for (let lx = 0; lx < BLK; lx++) {
        const bc = bArr[lz * BLK + lx];
        if (bc <= 0) continue;
        const wx = (bx * BLK + lx) * GRID_STEP_M;
        const wz = (bz * BLK + lz) * GRID_STEP_M;
        let rec = biomeAcc.get(bc);
        if (!rec) { rec = { count: 0, sumX: 0, sumZ: 0 }; biomeAcc.set(bc, rec); }
        rec.count++; rec.sumX += wx; rec.sumZ += wz;
      }
    }
  }

  const biomes: BiomePatchSummary[] = [];
  for (const [bc, rec] of biomeAcc) {
    biomes.push({
      surface: SURF_NAMES[bc] ?? 'custom',
      areaM2: rec.count * GRID_STEP_M * GRID_STEP_M,
      center: [Math.round(rec.sumX / rec.count), Math.round(rec.sumZ / rec.count)]
    });
  }

  const wetMap = new Map<string, number>();
  water.forEachWetBlock((bx, bz, arr) => {
    for (let lz = 0; lz < BLK; lz++) {
      for (let lx = 0; lx < BLK; lx++) {
        const ly = arr[lz * BLK + lx];
        if (ly > DRY_WATER_Y + 1) wetMap.set(`${bx * BLK + lx},${bz * BLK + lz}`, ly);
      }
    }
  });

  const waterClusters = clusterCells(wetMap, 'hill', WATER_STEP_M, 12);
  const waterBodies: WaterBodyFeature[] = waterClusters.map((c, idx) => ({
    id: `water_${idx + 1}`,
    center: c.center,
    bounds: c.bounds,
    areaM2: c.areaM2,
    surfaceY: c.peakDeltaM,
    preset: water.style.presetId
  }));

  const sectorTrees = new Map<string, { trees: { x: number; z: number; sp: PaintedTreeSpecies }[] }>();
  for (const t of foliage.getAllCells()) {
    const sk = `${Math.floor(t.x / 64)},${Math.floor(t.z / 64)}`;
    let sec = sectorTrees.get(sk);
    if (!sec) { sec = { trees: [] }; sectorTrees.set(sk, sec); }
    sec.trees.push({ x: t.x, z: t.z, sp: t.species });
  }
  const forests: ForestGroveFeature[] = [];
  for (const sec of sectorTrees.values()) {
    let sx = 0, sz = 0;
    const spCounts: Record<PaintedTreeSpecies, number> = { broadleaf: 0, pine: 0, cypress: 0 };
    for (const t of sec.trees) { sx += t.x; sz += t.z; spCounts[t.sp]++; }
    const cx = Math.round(sx / sec.trees.length);
    const cz = Math.round(sz / sec.trees.length);
    let maxR = 8;
    for (const t of sec.trees) maxR = Math.max(maxR, Math.hypot(t.x - cx, t.z - cz));
    const dom = (Object.entries(spCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'broadleaf') as PaintedTreeSpecies;
    forests.push({
      id: `grove_${forests.length + 1}`,
      center: [cx, cz],
      radiusM: Math.round(maxR),
      treeCount: sec.trees.length,
      dominantSpecies: dom
    });
  }

  return {
    hills: clusterCells(hillCells, 'hill', GRID_STEP_M, 10),
    basins: clusterCells(basinCells, 'basin', GRID_STEP_M, 10),
    waterBodies,
    biomes,
    forests: forests.slice(0, 12)
  };
}
