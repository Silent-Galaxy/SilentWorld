import * as THREE from 'three';
import { damp } from '../../core/MathUtils.ts';
import type { NpcPersonSnapshot } from '../../model/world/TrafficAndNpcModel.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import { loadHumanGlbActor, transitionClipAction, type HumanClipSet, type HumanGlbActor } from './ExplorerClipLoader.ts';
import { aimBone } from './ExplorerPoseBinder.ts';
import { buildSculptedExplorer, type SculptedExplorerRig } from './ExplorerSculptBuilder.ts';
import type { ModelAssetLoader } from './ModelAssetLoader.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

type SkinKey = 'explorer' | 'npc_casual' | 'npc_hoodie' | 'npc_worker' | 'npc_man' | 'npc_woman_casual' | 'npc_woman_dress';

const NPC_SKINS: Record<string, { key: SkinKey; height: number }> = {
  npc_jog_1: { key: 'npc_hoodie', height: 1.76 }, npc_jog_2: { key: 'npc_casual', height: 1.76 },
  npc_plaza_walk: { key: 'npc_woman_casual', height: 1.68 }, npc_walk_1: { key: 'npc_man', height: 1.77 },
  npc_walk_2: { key: 'npc_woman_dress', height: 1.67 }, npc_cross_n: { key: 'npc_casual', height: 1.75 },
  npc_cross_s: { key: 'npc_woman_casual', height: 1.68 }, npc_stable_hand: { key: 'npc_worker', height: 1.78 },
  npc_chat_a: { key: 'npc_woman_dress', height: 1.67 }, npc_chat_b: { key: 'npc_man', height: 1.76 },
  npc_chat_c: { key: 'npc_hoodie', height: 1.75 }, npc_chat_d: { key: 'npc_casual', height: 1.76 },
  npc_lake_watch: { key: 'npc_worker', height: 1.76 }, npc_zoo_keeper: { key: 'npc_worker', height: 1.78 },
  npc_zoo_visitor_1: { key: 'npc_woman_casual', height: 1.68 }, npc_zoo_visitor_2: { key: 'npc_casual', height: 1.76 }
};

interface NpcGlbActor extends HumanGlbActor {
  activeAction: THREE.AnimationAction | null;
  activeSlot: string;
}

interface NpcHumanEntry {
  readonly group: THREE.Group;
  rig: SculptedExplorerRig | null;
  glb: NpcGlbActor | null;
  loading: boolean;
  shadowOn: boolean;
  accumDt: number;
  waveW: number;
  chatW: number;
  watchW: number;
}

export class NpcHumanViews {
  public readonly group = new THREE.Group();
  private readonly entries = new Map<string, NpcHumanEntry>();
  private readonly res = new DisposableGroup();
  private readonly assetLoader?: ModelAssetLoader;
  private readonly onAttachCsm?: (obj: THREE.Object3D) => void;
  private readonly cullSphere = new THREE.Sphere(new THREE.Vector3(), 1.5);
  private disposed = false;

  constructor(assetLoader?: ModelAssetLoader, onAttachCsm?: (obj: THREE.Object3D) => void) {
    this.group.name = 'npc_pedestrians';
    this.assetLoader = assetLoader;
    this.onAttachCsm = onAttachCsm;
  }

  private attachFallbackRig(entry: NpcHumanEntry, npc: NpcPersonSnapshot): void {
    let idx = 0;
    const trackMat = <T extends THREE.Material>(m: T): T => {
      if (m instanceof THREE.MeshPhysicalMaterial || m instanceof THREE.MeshStandardMaterial) {
        if (idx === 0) m.color.setHex(npc.jacketHex);
        else if (idx === 2) m.color.setHex(npc.pantsHex);
        else if (idx === 3) m.color.setHex(npc.skinHex);
        else if (idx === 4) m.color.setHex(npc.hairHex);
      }
      idx++;
      applyWorldCurvature(m);
      this.res.materials.push(m);
      return m;
    };
    const rig = buildSculptedExplorer(trackMat, this.res.trackGeo);
    entry.rig = rig;
    entry.group.add(rig.group);
    this.onAttachCsm?.(rig.group);
    this.setShadowCast(entry, entry.shadowOn);
  }

  private loadSkinForEntry(entry: NpcHumanEntry, npc: NpcPersonSnapshot, skinKey: SkinKey, height: number): void {
    if (!this.assetLoader || entry.loading || entry.glb || this.disposed) {
      if (!this.assetLoader && !entry.rig) this.attachFallbackRig(entry, npc);
      return;
    }
    entry.loading = true;
    void loadHumanGlbActor(this.assetLoader, skinKey, height).then((actor) => {
      if (this.disposed) return;
      if (!actor && skinKey !== 'explorer') {
        entry.loading = false;
        this.loadSkinForEntry(entry, npc, 'explorer', 1.76);
        return;
      }
      if (!actor) {
        this.attachFallbackRig(entry, npc);
        return;
      }
      entry.glb = { ...actor, activeAction: actor.clips.idle, activeSlot: 'idle' };
      entry.group.add(actor.root);
      this.onAttachCsm?.(actor.root);
      this.setShadowCast(entry, entry.shadowOn);
    });
  }

  private setShadowCast(entry: NpcHumanEntry, cast: boolean): void {
    entry.shadowOn = cast;
    entry.group.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = cast; });
  }

  private createEntry(npc: NpcPersonSnapshot): NpcHumanEntry {
    const group = new THREE.Group();
    group.rotation.order = 'YXZ';
    this.group.add(group);
    const entry: NpcHumanEntry = { group, rig: null, glb: null, loading: false, shadowOn: false, accumDt: 0, waveW: 0, chatW: 0, watchW: 0 };
    const cfg = NPC_SKINS[npc.id] ?? { key: 'npc_casual', height: 1.76 };
    this.loadSkinForEntry(entry, npc, cfg.key, cfg.height);
    return entry;
  }

  private animateGlb(entry: NpcHumanEntry, actor: NpcGlbActor, npc: NpcPersonSnapshot, dt: number, dist: number): void {
    let nextSlot = 'idle';
    let speedScale = 1;
    if (npc.speed > 3.2 && (actor.clips.sprint || actor.clips.jog)) {
      nextSlot = actor.clips.sprint ? 'sprint' : 'jog';
      speedScale = Math.max(0.8, npc.speed / 4.8);
    } else if (npc.speed > 2.2 && actor.clips.jog) {
      nextSlot = 'jog';
      speedScale = Math.max(0.72, npc.speed / 4.4);
    } else if (npc.speed > 0.35 && actor.clips.walk) {
      nextSlot = 'walk';
      speedScale = Math.max(0.7, npc.speed / 1.85);
    } else if (npc.activity === 'wave' && actor.clips.wave) nextSlot = 'wave';
    else if (npc.activity === 'chat' && actor.clips.chat) nextSlot = 'chat';
    else if (npc.activity === 'tend' && actor.clips.crouch) nextSlot = 'crouch';

    const nextAct = actor.clips[nextSlot as keyof HumanClipSet] ?? actor.clips.idle;
    actor.activeAction = transitionClipAction(actor.activeAction, actor.activeSlot, nextAct, nextSlot, speedScale);
    actor.activeSlot = nextSlot;
    actor.mixer.update(dt);

    entry.waveW = damp(entry.waveW, npc.activity === 'wave' && !actor.clips.wave ? 1 : 0, 8, dt);
    entry.chatW = damp(entry.chatW, npc.activity === 'chat' && !actor.clips.chat ? 1 : 0, 6, dt);
    entry.watchW = damp(entry.watchW, npc.activity === 'watch' ? 1 : 0, 6, dt);

    if (dist > 20) return;
    const t = npc.phaseClock;
    if (entry.waveW > 0.02 || entry.chatW > 0.02 || entry.watchW > 0.02) {
      entry.group.updateMatrixWorld(true);
      if (entry.waveW > 0.02) {
        aimBone(actor.bones.upperArmR, actor.bones.lowerArmR, 0.76, 0.36, -0.54, entry.group, entry.waveW);
        aimBone(actor.bones.lowerArmR, actor.bones.handR, 0.18 + Math.sin(t * 7.0) * 0.38, 0.92, -0.34, entry.group, entry.waveW);
      }
      if (entry.chatW > 0.02) {
        aimBone(actor.bones.upperArmR, actor.bones.lowerArmR, 0.18, -0.58, -0.78, entry.group, entry.chatW);
        aimBone(actor.bones.lowerArmR, actor.bones.handR, -0.06, 0.28 + Math.sin(t * 3.4) * 0.22, -0.92, entry.group, entry.chatW);
      }
      if (entry.watchW > 0.02) {
        aimBone(actor.bones.upperArmR, actor.bones.lowerArmR, 0.34, 0.22, -0.86, entry.group, entry.watchW);
        aimBone(actor.bones.lowerArmR, actor.bones.handR, -0.22, 0.72, -0.55, entry.group, entry.watchW);
      }
    }
  }

  public update(humans: readonly NpcPersonSnapshot[], px: number, pz: number, dt = 0.016, frustum?: THREE.Frustum): void {
    for (const h of humans) {
      let entry = this.entries.get(h.id);
      if (!entry) {
        entry = this.createEntry(h);
        this.entries.set(h.id, entry);
      }
      const dist = Math.hypot(h.x - px, h.z - pz);
      const inRange = dist <= 40;
      const inView = !frustum || dist <= 10 || frustum.intersectsSphere(this.cullSphere.set(this.cullSphere.center.set(h.x, h.y + 0.9, h.z), 1.5));
      entry.group.visible = inRange && inView;
      if (!entry.group.visible) continue;

      const wantShadow = dist <= 12;
      if (entry.shadowOn !== wantShadow) this.setShadowCast(entry, wantShadow);

      entry.group.position.set(h.x, h.y, h.z);
      entry.group.rotation.set(0, h.yaw, 0, 'YXZ');

      entry.accumDt += dt;
      const minInterval = dist <= 14 ? 0.025 : dist <= 28 ? 0.05 : 0.1;
      if (entry.accumDt < minInterval) continue;
      const stepDt = entry.accumDt;
      entry.accumDt = 0;

      if (entry.glb) this.animateGlb(entry, entry.glb, h, stepDt, dist);
      else if (entry.rig) {
        const mv = h.speed > 0.25 ? 1 : 0;
        const amp = h.speed > 2.2 ? 0.6 : 0.35;
        entry.rig.leftLeg.upper.rotation.x = Math.sin(h.stridePhase) * amp * mv;
        entry.rig.rightLeg.upper.rotation.x = -Math.sin(h.stridePhase) * amp * mv;
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (const entry of this.entries.values()) entry.glb?.mixer.stopAllAction();
    this.res.dispose();
  }
}
