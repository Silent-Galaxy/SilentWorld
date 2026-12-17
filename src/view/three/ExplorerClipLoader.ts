import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import * as THREE from 'three';
import { PLAYER_SKIN_CATALOG, type PlayerSkinId } from '../../model/world/data/WardrobeConfig.ts';
import { extractHumanBones, type HumanBoneSet } from './ExplorerPoseBinder.ts';
import type { ModelAssetLoader } from './ModelAssetLoader.ts';

export interface HumanClipSet {
  readonly idle: THREE.AnimationAction | null;
  readonly walk: THREE.AnimationAction | null;
  readonly jog: THREE.AnimationAction | null;
  readonly sprint: THREE.AnimationAction | null;
  readonly jump: THREE.AnimationAction | null;
  readonly fall: THREE.AnimationAction | null;
  readonly crouch: THREE.AnimationAction | null;
  readonly wave: THREE.AnimationAction | null;
  readonly chat: THREE.AnimationAction | null;
}

export interface HumanGlbActor {
  readonly root: THREE.Group;
  readonly mixer: THREE.AnimationMixer;
  readonly bones: HumanBoneSet;
  readonly restPelvisHeight: number;
  readonly clips: HumanClipSet;
}

export interface LoadedSkinRig extends HumanGlbActor {
  readonly skinId: PlayerSkinId;
}

export function normClipName(name: string): string {
  return (name.includes('|') ? name.split('|').pop() ?? name : name).toLowerCase().trim();
}

export function resolveHumanClipSet(
  mixer: THREE.AnimationMixer,
  clips: readonly THREE.AnimationClip[]
): HumanClipSet {
  let idle: THREE.AnimationAction | null = null;
  let walk: THREE.AnimationAction | null = null;
  let jog: THREE.AnimationAction | null = null;
  let sprint: THREE.AnimationAction | null = null;
  let jump: THREE.AnimationAction | null = null;
  let fall: THREE.AnimationAction | null = null;
  let crouch: THREE.AnimationAction | null = null;
  let wave: THREE.AnimationAction | null = null;
  let chat: THREE.AnimationAction | null = null;

  for (const clip of clips) {
    const k = normClipName(clip.name);
    if ((k === 'idle_loop' || k === 'idle_neutral' || k === 'idle' || k.endsWith('_idle')) && !idle) idle = mixer.clipAction(clip);
    else if ((k === 'walk_loop' || k === 'walk' || k.endsWith('_walk')) && !walk) walk = mixer.clipAction(clip);
    else if ((k === 'jog_fwd_loop' || k === 'run' || k.endsWith('_run') || k.includes('jog')) && !jog) jog = mixer.clipAction(clip);
    else if ((k === 'sprint_loop' || k.includes('sprint')) && !sprint) sprint = mixer.clipAction(clip);
    else if ((k === 'fall_loop' || k === 'falling' || k === 'fall' || k.includes('fall_idle') || k.includes('fall')) && !fall) fall = mixer.clipAction(clip);
    else if ((k === 'jump_loop' || k.includes('jump')) && !jump) jump = mixer.clipAction(clip);
    else if ((k === 'crouch_idle_loop' || k.includes('crouch_idle') || k === 'crouch') && !crouch) crouch = mixer.clipAction(clip);
    else if ((k === 'wave' || k.includes('wave') || k.endsWith('_clapping')) && !wave) wave = mixer.clipAction(clip);
    else if ((k === 'interact' || k.includes('interact') || k.includes('talk')) && !chat) chat = mixer.clipAction(clip);
  }
  if (!idle && clips.length > 0) {
    idle = mixer.clipAction(clips.find((c) => normClipName(c.name).includes('idle')) ?? clips[0]);
  }
  if (!sprint) sprint = jog;
  return { idle, walk, jog, sprint, jump, fall, crouch, wave, chat };
}

export function transitionClipAction(
  prevAct: THREE.AnimationAction | null,
  prevSlot: string,
  nextAct: THREE.AnimationAction | null,
  nextSlot: string,
  speedScale: number
): THREE.AnimationAction | null {
  if (!nextAct) return prevAct;
  if (nextAct === prevAct) {
    nextAct.timeScale = speedScale;
    return prevAct;
  }
  const isLoco = (s: string): boolean => s === 'walk' || s === 'jog' || s === 'sprint';
  nextAct.enabled = true;
  nextAct.setEffectiveTimeScale(speedScale);
  nextAct.setEffectiveWeight(1);
  nextAct.reset().play();
  prevAct?.crossFadeTo(nextAct, 0.2, isLoco(prevSlot) && isLoco(nextSlot));
  return nextAct;
}

export async function loadHumanGlbActor(
  assetLoader: ModelAssetLoader,
  key: string,
  height: number
): Promise<HumanGlbActor | null> {
  const loaded = await assetLoader.tryLoadNormalized(key, height, 'height');
  if (!loaded || loaded.animations.length === 0) return null;

  const bones = extractHumanBones(loaded.root);
  if (bones.pelvis || bones.spine) loaded.root.rotation.y = Math.PI;

  const mixer = new THREE.AnimationMixer(loaded.root);
  const clips = resolveHumanClipSet(mixer, loaded.animations);
  clips.idle?.play();
  mixer.update(0);

  let restPelvisHeight = 0.9;
  if (bones.pelvis) {
    const pPos = new THREE.Vector3();
    const gPos = new THREE.Vector3();
    loaded.root.updateMatrixWorld(true);
    bones.pelvis.getWorldPosition(pPos);
    loaded.root.getWorldPosition(gPos);
    restPelvisHeight = Math.max(0.7, Math.min(1.1, pPos.y - gPos.y));
  }
  return { root: loaded.root, mixer, bones, restPelvisHeight, clips };
}

export async function loadExplorerSkinRig(
  assetLoader: ModelAssetLoader,
  skinId: PlayerSkinId
): Promise<LoadedSkinRig | null> {
  const height = PLAYER_SKIN_CATALOG.find((s) => s.id === skinId)?.heightM ?? 1.76;
  const actor = await loadHumanGlbActor(assetLoader, skinId, height);
  return actor ? { skinId, ...actor } : null;
}

export function disposeSkinRig(skin: LoadedSkinRig): void {
  skin.mixer.stopAllAction();
  skin.mixer.uncacheRoot(skin.root);
}

export function selectLocoSlot(
  snap: WorldSnapshot,
  prevSlot: string,
  rig: LoadedSkinRig
): { slot: string; act: THREE.AnimationAction | null; scale: number } {
  if (snap.flying || !snap.explorerGrounded) {
    if (snap.explorerVy < -3.2 && rig.clips.fall) return { slot: 'fall', act: rig.clips.fall, scale: 1 };
    const airAct = rig.clips.jump ?? rig.clips.fall ?? rig.clips.idle;
    return { slot: rig.clips.jump ? 'jump' : 'idle', act: airAct, scale: 1 };
  }
  if (snap.explorerCrouch > 0.45 && snap.speed < 0.35 && rig.clips.crouch) {
    return { slot: 'crouch', act: rig.clips.crouch, scale: 1 };
  }
  const s = snap.speed;
  const sprintHi = prevSlot === 'sprint' ? 5.9 : 6.7;
  const jogHi = prevSlot === 'jog' ? 2.2 : 2.8;
  const walkHi = prevSlot === 'walk' ? 0.22 : 0.36;

  if (s > sprintHi && rig.clips.sprint) return { slot: 'sprint', act: rig.clips.sprint, scale: Math.max(0.8, s / 8.8) };
  if (s > jogHi && rig.clips.jog) return { slot: 'jog', act: rig.clips.jog, scale: Math.max(0.72, s / 4.8) };
  if (s > walkHi && rig.clips.walk) return { slot: 'walk', act: rig.clips.walk, scale: Math.max(0.65, s / 2.2) };
  return { slot: 'idle', act: rig.clips.idle, scale: 1 };
}
