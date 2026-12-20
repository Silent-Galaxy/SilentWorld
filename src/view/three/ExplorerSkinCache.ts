import type * as THREE from 'three';
import type { PlayerSkinId } from '../../model/world/data/WardrobeConfig.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import type { DisposableGroup } from './DisposableGroup.ts';
import { disposeSkinRig, loadExplorerSkinRig, selectLocoSlot, transitionClipAction, type LoadedSkinRig } from './ExplorerClipLoader.ts';
import type { ModelAssetLoader } from './ModelAssetLoader.ts';

const MAX_CACHED_SKINS = 3;

export interface ExplorerSkinController {
  whenReady(): Promise<void>;
  syncSkin(skinId: PlayerSkinId): void;
  setHeadHidden(hidden: boolean): void;
  getActive(): LoadedSkinRig | null;
  getSlot(): string;
  updateClip(snap: WorldSnapshot, mounted: boolean, dt: number, reverse?: boolean): LoadedSkinRig | null;
  dispose(): void;
}

export function attachHeadShadowHooks(
  meshes: readonly THREE.Mesh[],
  isHeadHidden: () => boolean,
  getHeadNodes: () => readonly (THREE.Object3D | undefined)[]
): void {
  const setScale = (s: number): boolean => {
    const nodes = getHeadNodes();
    let changed = false;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n && Math.abs(n.scale.x - s) > 0.01) {
        n.scale.setScalar(s);
        changed = true;
      }
    }
    if (changed) {
      for (let i = 0; i < nodes.length; i++) nodes[i]?.updateWorldMatrix(false, true);
    }
    return changed;
  };
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i];
    m.onBeforeShadow = () => {
      if (!isHeadHidden()) return;
      if (setScale(1) && (m as THREE.SkinnedMesh).isSkinnedMesh) (m as THREE.SkinnedMesh).skeleton.update();
    };
    m.onBeforeRender = () => {
      if (!isHeadHidden()) return;
      if (setScale(0.0001) && (m as THREE.SkinnedMesh).isSkinnedMesh) (m as THREE.SkinnedMesh).skeleton.update();
    };
    m.onAfterRender = () => {
      if (isHeadHidden()) setScale(1);
    };
  }
}

export function createExplorerSkinController(
  assetLoader: ModelAssetLoader,
  group: THREE.Group,
  fallbackRigGroup: THREE.Group,
  fallbackRes: DisposableGroup,
  onAttachCsm?: (obj: THREE.Object3D) => void
): ExplorerSkinController {
  const skinCache = new Map<PlayerSkinId, LoadedSkinRig>();
  const loadingSkins = new Set<PlayerSkinId>();
  let desiredSkinId: PlayerSkinId = 'explorer';
  let activeSkin: LoadedSkinRig | null = null;
  let activeAct: THREE.AnimationAction | null = null;
  let activeSlot = 'idle';
  let headHidden = false;
  let disposed = false;
  let fallbackDisposed = false;
  let resolveInit: (() => void) | null = null;
  const initPromise = new Promise<void>((r) => { resolveInit = r; });

  const activateSkin = (next: LoadedSkinRig): void => {
    if (activeSkin && activeSkin !== next) activeSkin.root.visible = false;
    if (!fallbackDisposed) {
      fallbackDisposed = true;
      group.remove(fallbackRigGroup);
      fallbackRes.dispose();
    }
    next.root.visible = true;
    activeSkin = next;
    activeSlot = 'idle';
    activeAct = next.clips.idle;
    activeAct?.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    skinCache.delete(next.skinId);
    skinCache.set(next.skinId, next);
    while (skinCache.size > MAX_CACHED_SKINS) {
      const oldestKey = skinCache.keys().next().value;
      if (!oldestKey || oldestKey === next.skinId) break;
      const old = skinCache.get(oldestKey);
      skinCache.delete(oldestKey);
      if (old) {
        group.remove(old.root);
        disposeSkinRig(old);
      }
    }
  };

  const requestSkin = (skinId: PlayerSkinId): void => {
    desiredSkinId = skinId;
    const cached = skinCache.get(skinId);
    if (cached) {
      activateSkin(cached);
      return;
    }
    if (loadingSkins.has(skinId)) return;
    loadingSkins.add(skinId);
    void loadExplorerSkinRig(assetLoader, skinId).then((loaded) => {
      loadingSkins.delete(skinId);
      if (disposed || !loaded) {
        resolveInit?.();
        resolveInit = null;
        return;
      }
      const skinMeshes: THREE.Mesh[] = [];
      loaded.root.traverse((o) => {
        if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinMeshes.push(o as THREE.Mesh);
      });
      const headNodes: readonly (THREE.Object3D | undefined)[] = [loaded.bones.neck, loaded.bones.head];
      attachHeadShadowHooks(skinMeshes, () => headHidden, () => headNodes);
      loaded.root.visible = false;
      group.add(loaded.root);
      onAttachCsm?.(loaded.root);
      skinCache.set(skinId, loaded);
      if (desiredSkinId === skinId) activateSkin(loaded);
      resolveInit?.();
      resolveInit = null;
    });
  };

  requestSkin('explorer');

  return {
    whenReady: () => initPromise,
    syncSkin(skinId: PlayerSkinId): void {
      if (skinId !== desiredSkinId) requestSkin(skinId);
    },
    setHeadHidden(hidden: boolean): void {
      headHidden = hidden;
    },
    getActive: () => activeSkin,
    getSlot: () => activeSlot,
    updateClip(snap: WorldSnapshot, mounted: boolean, dt: number, reverse = false): LoadedSkinRig | null {
      if (!activeSkin) return null;
      const next = mounted ? { slot: 'idle', act: activeSkin.clips.idle, scale: 1 } : selectLocoSlot(snap, activeSlot, activeSkin, reverse);
      activeAct = transitionClipAction(activeAct, activeSlot, next.act, next.slot, next.scale);
      activeSlot = next.slot;
      activeSkin.mixer.update(dt);
      return activeSkin;
    },
    dispose(): void {
      disposed = true;
      for (const s of skinCache.values()) disposeSkinRig(s);
      skinCache.clear();
    }
  };
}