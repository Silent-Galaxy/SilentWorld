import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { makeFallbackCanvas } from './FallbackTextures.ts';

const MAX_MOBILE_TEX = 512;

function downscaleForMobile(img: HTMLImageElement): CanvasImageSource {
  if (!isMobileDevice() || (img.width <= MAX_MOBILE_TEX && img.height <= MAX_MOBILE_TEX)) return img;
  const scale = MAX_MOBILE_TEX / Math.max(img.width, img.height);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return img;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

export interface PbrSurfaceMaps {
  readonly diff: THREE.Texture;
  readonly nor: THREE.Texture;
  readonly arm?: THREE.Texture;
}

export class AsyncLoadTracker {
  public total = 0;
  public done = 0;
  private listeners: Array<() => void> = [];

  public register(): () => void {
    this.total++;
    let settled = false;
    return () => {
      if (settled) return;
      settled = true;
      this.done++;
      for (const fn of this.listeners) fn();
    };
  }

  public waitAll(onProgress?: (done: number, total: number) => void, timeoutMs = 12000): Promise<void> {
    if (this.done >= this.total) {
      onProgress?.(this.done, this.total);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let finished = false;
      const finish = (): void => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        this.listeners = this.listeners.filter((fn) => fn !== check);
        resolve();
      };
      const check = (): void => {
        onProgress?.(this.done, this.total);
        if (this.done >= this.total) finish();
      };
      const timer = setTimeout(finish, timeoutMs);
      this.listeners.push(check);
      onProgress?.(this.done, this.total);
    });
  }
}

export const TERRAIN_LAYERS: readonly { slug: string; base: string; grain: string; mode: 'noise' | 'grid' }[] = [
  { slug: 'aerial_grass_rock', base: '#4a7a38', grain: '#3c682d', mode: 'noise' },
  { slug: 'brown_mud', base: '#5a4332', grain: '#443123', mode: 'noise' },
  { slug: 'aerial_beach_01', base: '#d4b47c', grain: '#c3a26a', mode: 'noise' },
  { slug: 'granite_tile_03', base: '#8a929e', grain: '#6f7784', mode: 'grid' },
  { slug: 'concrete_pavement', base: '#8e959f', grain: '#7a818b', mode: 'noise' },
  { slug: 'asphalt_02', base: '#262b34', grain: '#1d2129', mode: 'noise' }
];

export function createTextureSlot(
  canvas: HTMLCanvasElement,
  srgb: boolean,
  anisotropy: number,
  url: string | null,
  loader: THREE.ImageLoader,
  pool: THREE.Texture[],
  tracker?: AsyncLoadTracker
): THREE.Texture {
  const tex: THREE.Texture = new THREE.Texture(canvas);
  tex.wrapS = url ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = url ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  pool.push(tex);

  if (url) {
    const markDone = tracker?.register();
    loader.load(
      url,
      (img) => {
        tex.dispose();
        tex.image = downscaleForMobile(img);
        tex.needsUpdate = true;
        markDone?.();
      },
      undefined,
      () => {
        markDone?.();
      }
    );
  }
  return tex;
}

export function buildPbrSurface(
  slug: string,
  baseHex: string,
  grainHex: string,
  mode: 'noise' | 'grid',
  withArm: boolean,
  anisotropy: number,
  loader: THREE.ImageLoader,
  pool: THREE.Texture[],
  tracker?: AsyncLoadTracker
): PbrSurfaceMaps {
  const diff = createTextureSlot(makeFallbackCanvas(baseHex, grainHex, mode), true, anisotropy, `/textures/${slug}_diff_1k.jpg`, loader, pool, tracker);
  const nor = createTextureSlot(makeFallbackCanvas('', '', 'flatNormal'), false, anisotropy, `/textures/${slug}_nor_gl_1k.jpg`, loader, pool, tracker);
  if (!withArm) return { diff, nor };
  const arm = createTextureSlot(makeFallbackCanvas('', '', 'arm'), false, anisotropy, `/textures/${slug}_arm_1k.jpg`, loader, pool, tracker);
  return { diff, nor, arm };
}
