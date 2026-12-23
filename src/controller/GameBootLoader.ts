import type { LanguageManager } from '../language/LanguageManager.ts';
import { isMobileDevice } from '../core/GameSettingsDefaults.ts';
import type { PlayerSkinId } from '../model/world/data/WardrobeConfig.ts';
import type { WorldModel } from '../model/world/WorldModel.ts';
import type { SceneManager } from '../view/three/SceneManager.ts';
import type { LoadingOverlay } from '../view/ui/LoadingOverlay.ts';

export async function runGameBootSequence(
  world: WorldModel,
  sceneMgr: SceneManager,
  overlay: LoadingOverlay,
  langMgr: LanguageManager,
  savedSkin: PlayerSkinId
): Promise<void> {
  const t = langMgr.t;

  overlay.setProgress(6, 'world', t.loadingStageWorld, 'Chunks & Rapier');
  world.init();
  sceneMgr.flushBuildQueue(64);
  overlay.setProgress(18, 'textures', t.loadingStageTextures);

  await sceneMgr.whenTexturesReady((done, total) => {
    const pct = 18 + (done / Math.max(1, total)) * 34;
    overlay.setProgress(pct, 'textures', t.loadingStageTextures, `${done}/${total}`);
  });

  const hasSaved405 = world.getCustomSpawns().vehicles.some((v) => v.presetId === 'peugeot405');
  const modelKeys = Array.from(
    new Set([
      'explorer',
      savedSkin,
      ...(hasSaved405 ? ['peugeot405'] : []),
      'army_heli',
      'npc_casual',
      'npc_hoodie',
      'npc_worker',
      'npc_man',
      'npc_woman_casual',
      'npc_woman_dress'
    ])
  );
  overlay.setProgress(52, 'models', t.loadingStageModels, `0/${modelKeys.length}`);
  await sceneMgr.preloadModels(modelKeys, (done, total, key) => {
    const pct = 52 + (done / Math.max(1, total)) * 30;
    overlay.setProgress(pct, 'models', t.loadingStageModels, `${done}/${total}${key ? ` · ${key}` : ''}`);
  });

  overlay.setProgress(78, 'models', t.loadingStageModels, 'Character & Horses');
  const initialSnap = world.getSnapshot();
  sceneMgr.render(initialSnap, 0.016);
  await sceneMgr.whenMountEntitiesReady();
  overlay.setProgress(82, 'models', t.loadingStageModels, 'NPCs & Ranch');
  await sceneMgr.whenAmbientEntitiesReady();
  overlay.setProgress(84, 'models', t.loadingStageModels, 'Zoo Aviary & Habitat');
  if (!world.isBlankPlanet()) {
    await sceneMgr.prewarmZoo(-41, 63, isMobileDevice() ? 4 : 12, 5000);
  }
  overlay.setProgress(86, 'shaders', t.loadingStageShaders, 'GPU Textures & Shaders');
  await sceneMgr.warmupShaders(world.getSnapshot(), (pct, detail) => {
    overlay.setProgress(pct, 'shaders', t.loadingStageShaders, detail);
  });
  overlay.setProgress(100, 'ready', t.loadingReady, '');
}
