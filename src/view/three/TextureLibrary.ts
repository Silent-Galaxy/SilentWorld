import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { makeFallbackCanvas } from './FallbackTextures.ts';
import { buildMarshAlgaeCanvas, buildWaterFoamCanvas } from './WaterProceduralTextures.ts';
import {
  buildAviaryWireCanvas,
  buildClothWeaveCanvases,
  buildFurNormalCanvas,
  buildLilyPadCanvases,
  buildScaleNormalCanvas,
  buildSkinPoreNormalCanvas,
  buildWaterCausticsCanvas,
  buildWaterNormalCanvas,
  wrapRepeatCanvasTexture
} from './ProceduralPbrTextures.ts';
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
  readonly redBrick: PbrSurfaceMaps;
  readonly facade: PbrSurfaceMaps;
  readonly concrete: PbrSurfaceMaps;
  readonly granite: PbrSurfaceMaps;
  readonly mud: PbrSurfaceMaps;
  readonly grassDiff: THREE.Texture;
  readonly beach: PbrSurfaceMaps;
  readonly mossRock: PbrSurfaceMaps;
  readonly fleece: PbrSurfaceMaps;
  readonly denim: PbrSurfaceMaps;
  readonly leather: PbrSurfaceMaps;
  readonly lampHalo: THREE.Texture;
  readonly treeLeaf: THREE.Texture;
  readonly clothWeave: PbrSurfaceMaps;
  readonly skinNor: THREE.Texture;
  readonly scaleNor: THREE.Texture;
  readonly furNor: THREE.Texture;
  readonly waterCaustics: THREE.Texture;
  readonly waterNor: THREE.Texture;
  readonly aviaryWire: THREE.Texture;
  readonly lilyPad: PbrSurfaceMaps;
  readonly marshAlgae: THREE.Texture;
  readonly waterFoam: THREE.Texture;
  whenReady(onProgress?: (done: number, total: number) => void): Promise<void>;
  getAllTextures(): readonly THREE.Texture[];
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
  const aniso = isMobileDevice() ? Math.min(2, Math.max(1, maxAnisotropy)) : Math.min(4, Math.max(1, maxAnisotropy));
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

  let diffLeft = TERRAIN_LAYERS.length;
  let normLeft = TERRAIN_LAYERS.length;
  for (let i = 0; i < TERRAIN_LAYERS.length; i++) {
    const slug = TERRAIN_LAYERS[i].slug;
    const dDone = tracker.register();
    loader.load(`/textures/${slug}_diff_1k.jpg`, (img) => {
      writeSlice(diffData, i, img);
      if (--diffLeft <= 0) terrainDiffArray.needsUpdate = true;
      dDone();
    }, undefined, () => {
      if (--diffLeft <= 0) terrainDiffArray.needsUpdate = true;
      dDone();
    });
    const nDone = tracker.register();
    loader.load(`/textures/${slug}_nor_gl_1k.jpg`, (img) => {
      writeSlice(normData, i, img);
      if (--normLeft <= 0) terrainNormArray.needsUpdate = true;
      nDone();
    }, undefined, () => {
      if (--normLeft <= 0) terrainNormArray.needsUpdate = true;
      nDone();
    });
  }

  const asphaltArm = createTextureSlot(makeFallbackCanvas('', '', 'arm'), false, aniso, '/textures/asphalt_02_arm_1k.jpg', loader, pool, tracker);
  const bark = buildPbrSurface('bark_brown_02', '#5b3f29', '#412b1a', 'noise', false, aniso, loader, pool, tracker);
  const foliageNor = createTextureSlot(makeFallbackCanvas('', '', 'flatNormal'), false, aniso, '/textures/leafy_grass_nor_gl_1k.jpg', loader, pool, tracker);
  const metal = buildPbrSurface('metal_plate_02', '#3f4a59', '#2b3440', 'noise', true, aniso, loader, pool, tracker);
  const redBrick = buildPbrSurface('red_brick_03', '#8c3b2b', '#6d2b1f', 'grid', false, aniso, loader, pool, tracker);
  const facade = buildPbrSurface('concrete_tile_facade', '#b5b0a6', '#989389', 'grid', false, aniso, loader, pool, tracker);
  const concrete = buildPbrSurface('concrete_pavement', '#8e959f', '#7a818b', 'noise', true, aniso, loader, pool, tracker);
  const granite = buildPbrSurface('granite_tile_03', '#8a929e', '#6f7784', 'grid', true, aniso, loader, pool, tracker);
  const mud = buildPbrSurface('brown_mud', '#5a4332', '#443123', 'noise', false, aniso, loader, pool, tracker);
  const grassDiff = createTextureSlot(makeFallbackCanvas('#4a7a38', '#3c682d', 'noise'), true, aniso, '/textures/leafy_grass_diff_1k.jpg', loader, pool, tracker);
  const beach = buildPbrSurface('aerial_beach_01', '#d4b47c', '#c3a26a', 'noise', false, aniso, loader, pool, tracker);
  const mossRock = buildPbrSurface('aerial_rocks_04', '#636d5b', '#4d5646', 'noise', false, aniso, loader, pool, tracker);
  const fleece = buildPbrSurface('knitted_fleece', '#8c7258', '#735c46', 'noise', false, aniso, loader, pool, tracker);
  const denim = buildPbrSurface('denim_fabric', '#354c6b', '#283b54', 'grid', false, aniso, loader, pool, tracker);
  const leather = buildPbrSurface('fabric_leather_02', '#4e3524', '#3a2618', 'noise', false, aniso, loader, pool, tracker);
  const lampHalo = createTextureSlot(makeFallbackCanvas('', '', 'halo'), true, 1, null, loader, pool);
  const treeLeaf = createTextureSlot(makeFallbackCanvas('', '', 'leafCutout'), true, aniso, null, loader, pool);
  const weave = buildClothWeaveCanvases();
  const clothWeave: PbrSurfaceMaps = {
    diff: wrapRepeatCanvasTexture(weave.diff, true, aniso, 4, 4, pool),
    nor: wrapRepeatCanvasTexture(weave.nor, false, aniso, 4, 4, pool)
  };
  const skinNor = wrapRepeatCanvasTexture(buildSkinPoreNormalCanvas(), false, aniso, 3, 3, pool);
  const scaleNor = wrapRepeatCanvasTexture(buildScaleNormalCanvas(), false, aniso, 3, 3, pool);
  const furNor = wrapRepeatCanvasTexture(buildFurNormalCanvas(), false, aniso, 4, 4, pool);
  const waterCaustics = wrapRepeatCanvasTexture(buildWaterCausticsCanvas(), true, aniso, 6, 2, pool);
  const waterNor = wrapRepeatCanvasTexture(buildWaterNormalCanvas(), false, aniso, 6, 4, pool);
  const aviaryWire = wrapRepeatCanvasTexture(buildAviaryWireCanvas(), true, aniso, 1, 1, pool);
  const lilyRaw = buildLilyPadCanvases();
  const lilyPad: PbrSurfaceMaps = {
    diff: wrapRepeatCanvasTexture(lilyRaw.diff, true, aniso, 1, 1, pool),
    nor: wrapRepeatCanvasTexture(lilyRaw.nor, false, aniso, 1, 1, pool)
  };
  const marshAlgae = wrapRepeatCanvasTexture(buildMarshAlgaeCanvas(), true, aniso, 1, 1, pool);
  const waterFoam = wrapRepeatCanvasTexture(buildWaterFoamCanvas(), true, aniso, 1, 1, pool);

  return {
    terrainDiffArray, terrainNormArray, asphaltArm, bark, foliageNor, metal,
    redBrick, facade, concrete, granite, mud, grassDiff, beach, mossRock, fleece,
    denim, leather, lampHalo, treeLeaf, clothWeave, skinNor, scaleNor, furNor,
    waterCaustics, waterNor, aviaryWire, lilyPad, marshAlgae, waterFoam,
    getAllTextures(): readonly THREE.Texture[] {
      return pool;
    },
    whenReady(onProgress?: (done: number, total: number) => void): Promise<void> {
      return tracker.waitAll(onProgress).then(() => {
        terrainDiffArray.needsUpdate = true;
        terrainNormArray.needsUpdate = true;
      });
    },
    dispose(): void {
      scratch.width = 0;
      scratch.height = 0;
      for (const tex of pool) tex.dispose();
    }
  };
}
