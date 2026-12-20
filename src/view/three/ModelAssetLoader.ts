import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { buildRotorPivots, inspectGlbCabin, isDescendantOf, setupVehicleGlbPivots } from './AssetRigHelpers.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

export type ModelManifest = Record<string, string>;

export interface LoadedGlbModel {
  readonly root: THREE.Group;
  readonly wheels: THREE.Object3D[];
  readonly frontSteerPivots: THREE.Group[];
  readonly steeringWheels: THREE.Object3D[];
  readonly mainRotors: THREE.Object3D[];
  readonly tailRotors: THREE.Object3D[];
  readonly animations: THREE.AnimationClip[];
  readonly cabinSeatLocal: THREE.Vector3;
  readonly opaqueCabin: boolean;
}

export class ModelAssetLoader {
  private readonly gltfLoader: GLTFLoader;
  private manifestPromise: Promise<ModelManifest> | null = null;
  private readonly rawCache = new Map<string, Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] } | null>>();

  constructor() {
    this.gltfLoader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    this.gltfLoader.setDRACOLoader(draco);
  }

  public async tryLoadNormalized(
    key: string,
    targetLength: number,
    fitBy: 'horizontal' | 'height' = 'horizontal'
  ): Promise<LoadedGlbModel | null> {
    const manifest = await this.getManifest();
    const url = manifest[key];
    if (!url) return null;

    try {
      if (!this.rawCache.has(url)) {
        const head = await fetch(url, { method: 'HEAD' }).catch(() => null);
        const headCt = head?.headers.get('content-type') ?? '';
        if (head && (!head.ok || headCt.includes('text/html'))) return null;
      }

      const cached = await this.loadRawCached(url);
      if (!cached) return null;

      const root = SkeletonUtils.clone(cached.scene);
      root.traverse((o) => {
        if (o instanceof THREE.SkinnedMesh) {
          o.skeleton?.pose();
          o.computeBoundingBox();
        }
      });
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const span = fitBy === 'height' ? Math.max(size.y, 0.01) : Math.max(size.z, size.x, 0.01);
      root.scale.setScalar(targetLength / span);

      box.setFromObject(root);
      const center = box.getCenter(new THREE.Vector3());
      root.position.set(-center.x, -box.min.y, -center.z);

      const wrapper = new THREE.Group();
      wrapper.add(root);

      const rawWheels: THREE.Object3D[] = [];
      const rawSteering: THREE.Object3D[] = [];
      const staticMeshes: THREE.Mesh[] = [];
      const isHeli = key.toLowerCase().includes('heli');
      const rawMainRotors: THREE.Object3D[] = [];
      const rawTailRotors: THREE.Object3D[] = [];
      const genericRotors: THREE.Object3D[] = [];

      root.traverse((obj) => {
        const name = obj.name.toLowerCase();
        if (name.includes('shadow')) {
          obj.visible = false;
          return;
        }
        if (name.includes('steering') && !rawSteering.some((s) => isDescendantOf(obj, s))) rawSteering.push(obj);
        else if (name.includes('wheel') && !rawSteering.some((s) => isDescendantOf(obj, s))) rawWheels.push(obj);
        if (name.includes('main_rotor') || name.includes('mainrotor') || name.includes('top_rotor') || name.includes('rotor_main') || name.includes('main_blade')) {
          if (!rawMainRotors.some((m) => isDescendantOf(obj, m))) rawMainRotors.push(obj);
        } else if (name.includes('tail_rotor') || name.includes('tailrotor') || name.includes('rear_rotor') || name.includes('rotor_tail') || name.includes('tail_blade')) {
          if (!rawTailRotors.some((t) => isDescendantOf(obj, t))) rawTailRotors.push(obj);
        } else if (isHeli && (name.includes('rotor') || name.includes('blade') || name.includes('propeller') || name.includes('helix') || name.includes('spinner'))) {
          genericRotors.push(obj);
        }

        if (obj instanceof THREE.Mesh) {
          if (obj instanceof THREE.SkinnedMesh) {
            obj.frustumCulled = false;
            obj.castShadow = true;
          } else {
            staticMeshes.push(obj);
          }
          obj.receiveShadow = true;
          const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
          for (const m of mats) {
            if (!m.userData.worldCurved) {
              m.userData.worldCurved = true;
              applyWorldCurvature(m);
            }
          }
        }
      });

      const { frontSteerPivots, steeringWheels } = setupVehicleGlbPivots(wrapper, rawWheels, rawSteering);
      const meshBox = new THREE.Box3();
      const meshSize = new THREE.Vector3();
      for (const m of staticMeshes) {
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        const isGlass = mats.some((mat) => mat.transparent || mat.opacity < 0.99);
        if (isGlass) {
          m.castShadow = false;
          continue;
        }
        meshBox.setFromObject(m);
        meshBox.getSize(meshSize);
        m.castShadow = Math.max(meshSize.x, meshSize.y, meshSize.z) >= 0.25;
      }

      const { mainRotors, tailRotors } = buildRotorPivots(
        wrapper,
        root,
        rawMainRotors,
        rawTailRotors,
        genericRotors,
        isHeli && cached.animations.length === 0
      );
      const cabin = inspectGlbCabin(wrapper, root, isHeli);
      return {
        root: wrapper,
        wheels: rawWheels,
        frontSteerPivots,
        steeringWheels,
        mainRotors,
        tailRotors,
        animations: cached.animations,
        cabinSeatLocal: cabin.seatLocal,
        opaqueCabin: cabin.opaqueCabin
      };
    } catch (err) {
      console.warn(`[ModelAssetLoader] Could not load "${url}", using sculpted fallback.`, err);
      return null;
    }
  }

  private loadRawCached(url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] } | null> {
    let p = this.rawCache.get(url);
    if (!p) {
      p = this.gltfLoader.loadAsync(url).then((g) => ({ scene: g.scene, animations: g.animations ?? [] })).catch(() => null);
      this.rawCache.set(url, p);
    }
    return p;
  }

  public async preloadModels(
    keys: readonly string[],
    onProgress?: (done: number, total: number, key: string) => void
  ): Promise<void> {
    const manifest = await this.getManifest();
    const targets = keys.filter((k) => Boolean(manifest[k]));
    if (targets.length === 0) {
      onProgress?.(1, 1, '');
      return;
    }
    let done = 0;
    onProgress?.(0, targets.length, targets[0]);
    await Promise.all(
      targets.map(async (k) => {
        const url = manifest[k];
        try {
          const head = await fetch(url, { method: 'HEAD' }).catch(() => null);
          const ct = head?.headers.get('content-type') ?? '';
          if (!head || (head.ok && !ct.includes('text/html'))) {
            await this.loadRawCached(url);
          }
        } finally {
          done++;
          onProgress?.(done, targets.length, k);
        }
      })
    );
  }

  private getManifest(): Promise<ModelManifest> {
    if (!this.manifestPromise) {
      this.manifestPromise = fetch('/models/manifest.json')
        .then(async (res) => {
          const ct = res.headers.get('content-type') ?? '';
          if (!res.ok || !ct.includes('application/json')) return {};
          return (await res.json()) as ModelManifest;
        })
        .catch(() => ({}));
    }
    return this.manifestPromise;
  }
}
