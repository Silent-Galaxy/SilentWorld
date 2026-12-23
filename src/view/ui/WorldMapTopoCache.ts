import { sampleTerrain } from '../../model/world/TerrainSampler.ts';
import { sampleWaterAt, type WaterKind } from '../../model/world/WaterZones.ts';
import type { SurfaceType } from '../../model/world/WorldConfig.ts';
import { shadeCartoPixel } from './WorldMapPalette.ts';

export interface TopoTile {
  readonly canvas: HTMLCanvasElement;
  readonly minX: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxZ: number;
  dirty: boolean;
}

export interface MapTopoCache {
  readonly tiles: TopoTile[];
  readonly detailTile: TopoTile;
}

const GRID_DIV = 4;
const WORLD_MIN = -2048;
const WORLD_SPAN = 4096;
const TILE_SPAN = WORLD_SPAN / GRID_DIV;
const WATER_KIND_LIST: readonly WaterKind[] = ['none', 'lake', 'marsh', 'aquarium', 'stream'];
const SURFACE_LIST: readonly SurfaceType[] = ['grass', 'sand', 'mud', 'cobble', 'concrete', 'asphalt'];

let cachedTopo: MapTopoCache | null = null;

function createEmptyTile(minX: number, minZ: number, maxX: number, maxZ: number, res: number): TopoTile {
  const canvas = document.createElement('canvas');
  canvas.width = res;
  canvas.height = res;
  return { canvas, minX, minZ, maxX, maxZ, dirty: true };
}

function renderTopoTile(tile: TopoTile): void {
  const res = tile.canvas.width;
  const ctx = tile.canvas.getContext('2d');
  if (!ctx) return;

  const spanX = tile.maxX - tile.minX;
  const spanZ = tile.maxZ - tile.minZ;
  const stepX = spanX / res;
  const stepZ = spanZ / res;
  const stride = res + 2;
  const heights = new Float32Array(stride * stride);
  const waterKinds = new Uint8Array(stride * stride);
  const waterDepths = new Float32Array(stride * stride);
  const surfaces = new Uint8Array(stride * stride);

  for (let gz = 0; gz < stride; gz++) {
    const wz = tile.minZ + (gz - 0.5) * stepZ;
    for (let gx = 0; gx < stride; gx++) {
      const wx = tile.minX + (gx - 0.5) * stepX;
      const idx = gz * stride + gx;
      const samp = sampleTerrain(wx, wz);
      const water = sampleWaterAt(wx, wz, samp.height);
      heights[idx] = samp.height;
      surfaces[idx] = Math.max(0, SURFACE_LIST.indexOf(samp.surface));
      waterKinds[idx] = Math.max(0, WATER_KIND_LIST.indexOf(water.kind));
      waterDepths[idx] = water.depth;
    }
  }

  const img = ctx.createImageData(res, res);
  const data = img.data;
  const rgb: [number, number, number] = [0, 0, 0];

  for (let py = 0; py < res; py++) {
    const gz = py + 1;
    for (let px = 0; px < res; px++) {
      const gx = px + 1;
      const idx = gz * stride + gx;
      const h = heights[idx];
      const sx = (heights[idx + 1] - heights[idx - 1]) / (2 * stepX);
      const sz = (heights[idx + stride] - heights[idx - stride]) / (2 * stepZ);
      const wKind = WATER_KIND_LIST[waterKinds[idx]];
      const nearShore =
        waterDepths[idx - 1] > 0.02 ||
        waterDepths[idx + 1] > 0.02 ||
        waterDepths[idx - stride] > 0.02 ||
        waterDepths[idx + stride] > 0.02;

      shadeCartoPixel(h, sx, sz, SURFACE_LIST[surfaces[idx]], wKind, waterDepths[idx], nearShore, rgb);
      const k = (py * res + px) * 4;
      data[k] = rgb[0];
      data[k + 1] = rgb[1];
      data[k + 2] = rgb[2];
      data[k + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  tile.dirty = false;
}

export function invalidateMapTopoCache(): void {
  if (!cachedTopo) return;
  for (const t of cachedTopo.tiles) t.dirty = true;
  cachedTopo.detailTile.dirty = true;
}

export function invalidateMapTopoRect(minX: number, minZ: number, maxX: number, maxZ: number): void {
  if (!cachedTopo) return;
  for (const t of cachedTopo.tiles) {
    if (t.maxX >= minX && t.minX <= maxX && t.maxZ >= minZ && t.minZ <= maxZ) {
      t.dirty = true;
    }
  }
  const dt = cachedTopo.detailTile;
  if (dt.maxX >= minX && dt.minX <= maxX && dt.maxZ >= minZ && dt.minZ <= maxZ) {
    dt.dirty = true;
  }
}

export function getMapTopoCache(): MapTopoCache {
  if (!cachedTopo) {
    const tiles: TopoTile[] = [];
    for (let rz = 0; rz < GRID_DIV; rz++) {
      for (let rx = 0; rx < GRID_DIV; rx++) {
        const minX = WORLD_MIN + rx * TILE_SPAN;
        const minZ = WORLD_MIN + rz * TILE_SPAN;
        tiles.push(createEmptyTile(minX, minZ, minX + TILE_SPAN, minZ + TILE_SPAN, 96));
      }
    }
    cachedTopo = {
      tiles,
      detailTile: createEmptyTile(-560, -980, 340, 240, 256)
    };
  }

  for (const tile of cachedTopo.tiles) {
    if (tile.dirty) renderTopoTile(tile);
  }
  if (cachedTopo.detailTile.dirty) renderTopoTile(cachedTopo.detailTile);
  return cachedTopo;
}