import * as THREE from 'three';
import { makeFallbackCanvas } from './FallbackTextures.ts';
import {
  AsyncLoadTracker,
  buildPbrSurface,
  createTextureSlot,
  TERRAIN_LAYERS,
  type PbrSurfaceMaps
} from './TextureSlotLoader.ts';

export type { PbrSurfaceMaps };

export interface TexturePack {
  readonly terrainDiffArray: THREE.DataArrayTexture;
  readonly terrainNormArray: THREE.DataArrayTexture;
  readonly asphaltArm: THREE.Texture;
  readonly bark: PbrSurfaceMaps;
  readonly foliageNor: THREE.Texture;
  readonly metal: PbrSurfaceMaps;
  readonly lampHalo: THREE.Texture;
  readonly treeLeaf: THREE.Texture;
  whenReady(onProgress?: (done: number, total: number) => void): Promise<void>;
  dispose(): void;
}

const TERRAIN_ARRAY_SIZE = 512;

function createArrayTexture(data: Uint8Array, srgb: boolean, anisotropy: number, pool: THREE.Texture[]): THREE.DataArrayTexture {
  const tex = new THREE.DataArrayTexture(data, TERRAIN_ARRAY_SIZE, TERRAIN_ARRAY_SIZE, TERRAIN_LAYERS.length);
  tex.format = THREE.RGBAFormat;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  pool.push(tex);
  return tex;
}

export function createTexturePack(maxAnisotropy = 4): TexturePack {
  const aniso = Math.min(4, Math.max(1, maxAnisotropy));
  const loader = new THREE.ImageLoader();
  const pool: THREE.Texture[] = [];
  const tracker = new AsyncLoadTracker();

  const layerBytes = TERRAIN_ARRAY_SIZE * TERRAIN_ARRAY_SIZE * 4;
  const diffData = new Uint8Array(layerBytes * TERRAIN_LAYERS.length);
  const normData = new Uint8Array(layerBytes * TERRAIN_LAYERS.length);
  const scratch = document.createElement('canvas');
  scratch.width = TERRAIN_ARRAY_SIZE;
  scratch.height = TERRAIN_ARRAY_SIZE;
  const sCtx = scratch.getContext('2d', { willReadFrequently: true });

  const writeSlice = (buf: Uint8Array, layer: number, src: CanvasImageSource): void => {
    if (!sCtx) return;
    sCtx.save();
    sCtx.setTransform(1, 0, 0, -1, 0, TERRAIN_ARRAY_SIZE);
    sCtx.drawImage(src, 0, 0, TERRAIN_ARRAY_SIZE, TERRAIN_ARRAY_SIZE);
    sCtx.restore();
    buf.set(sCtx.getImageData(0, 0, TERRAIN_ARRAY_SIZE, TERRAIN_ARRAY_SIZE).data, layer * layerBytes);
  };

  const flatNormCanvas = makeFallbackCanvas('', '', 'flatNormal');
  for (let i = 0; i < TERRAIN_LAYERS.length; i++) {
    const def = TERRAIN_LAYERS[i];
    writeSlice(diffData, i, makeFallbackCanvas(def.base, def.grain, def.mode));
    writeSlice(normData, i, flatNormCanvas);
  }

  const terrainDiffArray = createArrayTexture(diffData, true, aniso, pool);
  const terrainNormArray = createArrayTexture(normData, false, aniso, pool);

  for (let i = 0; i < TERRAIN_LAYERS.length; i++) {
    const slug = TERRAIN_LAYERS[i].slug;
    const dDone = tracker.register();
    loader.load(`/textures/${slug}_diff_1k.jpg`, (img) => {
      writeSlice(diffData, i, img);
      terrainDiffArray.needsUpdate = true;
      dDone();
    }, undefined, dDone);
    const nDone = tracker.register();
    loader.load(`/textures/${slug}_nor_gl_1k.jpg`, (img) => {
      writeSlice(normData, i, img);
      terrainNormArray.needsUpdate = true;
      nDone();
    }, undefined, nDone);
  }

  const asphaltArm = createTextureSlot(makeFallbackCanvas('', '', 'arm'), false, aniso, '/textures/asphalt_02_arm_1k.jpg', loader, pool, tracker);
  const bark = buildPbrSurface('bark_brown_02', '#5b3f29', '#412b1a', 'noise', false, aniso, loader, pool, tracker);
  const foliageNor = createTextureSlot(makeFallbackCanvas('', '', 'flatNormal'), false, aniso, '/textures/leafy_grass_nor_gl_1k.jpg', loader, pool, tracker);
  const metal = buildPbrSurface('metal_plate_02', '#3f4a59', '#2b3440', 'noise', true, aniso, loader, pool, tracker);
  const lampHalo = createTextureSlot(makeFallbackCanvas('', '', 'halo'), true, 1, null, loader, pool);
  const treeLeaf = createTextureSlot(makeFallbackCanvas('', '', 'leafCutout'), true, aniso, null, loader, pool);

  return {
    terrainDiffArray, terrainNormArray, asphaltArm, bark, foliageNor, metal, lampHalo, treeLeaf,
    whenReady(onProgress?: (done: number, total: number) => void): Promise<void> {
      return tracker.waitAll(onProgress);
    },
    dispose(): void {
      scratch.width = 0;
      scratch.height = 0;
      for (const tex of pool) tex.dispose();
    }
  };
}
