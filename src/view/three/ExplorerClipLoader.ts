import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import * as THREE from 'three';
import { PLAYER_SKIN_CATALOG, type PlayerSkinId } from '../../model/world/data/WardrobeConfig.ts';
import {
  groundActorIdleRoot,
  measureHumanCrouchMetrics,
  sampleBindFootMetrics,
  type HumanCrouchMetrics
} from './ExplorerCrouchSolver.ts';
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
  readonly swim: THREE.AnimationAction | null;
}

export interface HumanGlbActor {
  readonly root: THREE.Group;
  readonly mixer: THREE.AnimationMixer;
  readonly bones: HumanBoneSet;
  readonly restPelvisHeight: number;
  readonly restSeatHeight: number;
  readonly pelvisRestPos: THREE.Vector3;
  readonly footRestL: THREE.Vector3;
  readonly footRestR: THREE.Vector3;
  readonly crouch: HumanCrouchMetrics;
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
  let swim: THREE.AnimationAction | null = null;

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
    else if (k.includes('swim') && !swim) swim = mixer.clipAction(clip);
  }
  if (!idle && clips.length > 0) {
    idle = mixer.clipAction(clips.find((c) => normClipName(c.name).includes('idle')) ?? clips[0]);
  }
  if (!sprint) sprint = jog;
  return { idle, walk, jog, sprint, jump, fall, crouch, wave, chat, swim };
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
  const bindFoot = sampleBindFootMetrics(loaded.root, bones, height);

  const mixer = new THREE.AnimationMixer(loaded.root);
  const clips = resolveHumanClipSet(mixer, loaded.animations);
  clips.idle?.play();
  mixer.update(0);
  groundActorIdleRoot(loaded.root);

  let restPelvisHeight = 0.9;
  let restSeatHeight = 0.81;
  const gPos = new THREE.Vector3();
  loaded.root.updateMatrixWorld(true);
  loaded.root.getWorldPosition(gPos);
  const pelvisRestPos = new THREE.Vector3(0, restPelvisHeight, 0);
  if (bones.pelvis) {
    const pPos = new THREE.Vector3();
    bones.pelvis.getWorldPosition(pPos);
    restPelvisHeight = Math.max(0.68, Math.min(1.1, pPos.y - gPos.y));
    restSeatHeight = restPelvisHeight - 0.085 * (height / 1.76);
    pelvisRestPos.set(pPos.x - gPos.x, restPelvisHeight, pPos.z - gPos.z);
  }
  const footRestL = new THREE.Vector3(pelvisRestPos.x - 0.1, bindFoot.bindFootY, pelvisRestPos.z);
  const footRestR = new THREE.Vector3(pelvisRestPos.x + 0.1, bindFoot.bindFootY, pelvisRestPos.z);
  if (bones.footL && bones.footR) {
    const fL = new THREE.Vector3();
    const fR = new THREE.Vector3();
    bones.footL.getWorldPosition(fL);
    bones.footR.getWorldPosition(fR);
    const halfW = Math.max(0.09, Math.min(0.15, Math.abs(fR.x - fL.x) * 0.5));
    const footY = Math.max(0.04, Math.min(0.16, Math.min(fL.y, fR.y) - gPos.y));
    const footZL = Math.max(-0.12, Math.min(0.12, fL.z - gPos.z));
    const footZR = Math.max(-0.12, Math.min(0.12, fR.z - gPos.z));
    footRestL.set(pelvisRestPos.x - halfW, footY, footZL);
    footRestR.set(pelvisRestPos.x + halfW, footY, footZR);
  }
  if (bones.thighL && bones.thighR) {
    const lPos = new THREE.Vector3();
    const rPos = new THREE.Vector3();
    bones.thighL.getWorldPosition(lPos);
    bones.thighR.getWorldPosition(rPos);
    const thighMidY = (lPos.y + rPos.y) * 0.5 - gPos.y;
    restSeatHeight = Math.max(0.55, Math.min(1.0, thighMidY - 0.056 * (height / 1.76)));
  }
  const crouch = measureHumanCrouchMetrics(loaded.root, bones, pelvisRestPos, height, bindFoot);
  return { root: loaded.root, mixer, bones, restPelvisHeight, restSeatHeight, pelvisRestPos, footRestL, footRestR, crouch, clips };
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
  rig: LoadedSkinRig,
  reverse = false
): { slot: string; act: THREE.AnimationAction | null; scale: number } {
  if (snap.explorerPosture === 'swim') {
    return { slot: rig.clips.swim ? 'swim' : 'idle', act: rig.clips.swim ?? rig.clips.idle, scale: Math.max(0.75, snap.speed / 3.0) };
  }
  if (snap.flying || !snap.explorerGrounded) {
    if (snap.explorerVy < -3.2 && rig.clips.fall) return { slot: 'fall', act: rig.clips.fall, scale: 1 };
    const airAct = rig.clips.jump ?? rig.clips.fall ?? rig.clips.idle;
    return { slot: rig.clips.jump ? 'jump' : 'idle', act: airAct, scale: 1 };
  }
  const s = snap.speed;
  const dir = reverse ? -1 : 1;
  const sprintHi = prevSlot === 'sprint' ? 5.9 : 6.7;
  const jogHi = prevSlot === 'jog' ? 2.2 : 2.8;
  const walkHi = prevSlot === 'walk' ? 0.22 : 0.36;

  if (s > sprintHi && rig.clips.sprint) return { slot: 'sprint', act: rig.clips.sprint, scale: dir * Math.max(0.8, s / 7.8) };
  if (s > jogHi && rig.clips.jog) return { slot: 'jog', act: rig.clips.jog, scale: dir * Math.max(0.72, s / 4.2) };
  if (s > walkHi && rig.clips.walk) return { slot: 'walk', act: rig.clips.walk, scale: dir * Math.max(0.65, s / 1.85) };
  return { slot: 'idle', act: rig.clips.idle, scale: 1 };
}
