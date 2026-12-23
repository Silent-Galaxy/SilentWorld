import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { clamp, damp, normAngle } from '../../core/MathUtils.ts';
import type { NpcPersonSnapshot } from '../../model/world/TrafficAndNpcModel.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import { loadHumanGlbActor, transitionClipAction, type HumanClipSet, type HumanGlbActor } from './ExplorerClipLoader.ts';
import { buildSculptedExplorer, type SculptedExplorerRig } from './ExplorerSculptBuilder.ts';
import type { ModelAssetLoader } from './ModelAssetLoader.ts';
import { applyNpcUpperBodyPoses } from './NpcPropHelper.ts';
import type { TexturePack } from './TextureLibrary.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

type SkinKey = 'explorer' | 'npc_casual' | 'npc_hoodie' | 'npc_worker' | 'npc_man' | 'npc_woman_casual' | 'npc_woman_dress';

const NPC_SKINS: Record<string, { key: SkinKey; height: number }> = {
  npc_jog_1: { key: 'npc_hoodie', height: 1.76 }, npc_jog_2: { key: 'npc_casual', height: 1.76 },
  npc_plaza_walk: { key: 'npc_woman_casual', height: 1.68 }, npc_plaza_stroll: { key: 'npc_casual', height: 1.75 },
  npc_sweeper: { key: 'npc_worker', height: 1.78 },
  npc_walk_1: { key: 'npc_man', height: 1.77 }, npc_walk_2: { key: 'npc_woman_dress', height: 1.67 },
  npc_cross_n: { key: 'npc_casual', height: 1.75 }, npc_cross_s: { key: 'npc_woman_casual', height: 1.68 },
  npc_stable_hand: { key: 'npc_worker', height: 1.78 }, npc_ranch_visitor: { key: 'npc_woman_dress', height: 1.67 },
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
  meshes: THREE.Mesh[];
  shadowOn: boolean;
  accumDt: number;
  headYaw: number;
  waveW: number;
  chatW: number;
  watchW: number;
  petW: number;
  feedW: number;
  sweepW: number;
  carryBroomW: number;
}

export class NpcHumanViews {
  public readonly group = new THREE.Group();
  private readonly entries = new Map<string, NpcHumanEntry>();
  private readonly res = new DisposableGroup();
  private readonly assetLoader?: ModelAssetLoader;
  private readonly onAttachCsm?: (obj: THREE.Object3D) => void;
  private readonly cullSphere = new THREE.Sphere(new THREE.Vector3(), 1.5);
  private disposed = false;
  private readonly isMobile = isMobileDevice();
  private readonly pendingLoads: Promise<void>[] = [];
  private warmupMode = false;

  constructor(
    assetLoader?: ModelAssetLoader,
    onAttachCsm?: (obj: THREE.Object3D) => void,
    private readonly textures?: TexturePack
  ) {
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
    const rig = buildSculptedExplorer(trackMat, this.res.trackGeo, this.textures);
    entry.rig = rig;
    entry.group.add(rig.group);
    this.onAttachCsm?.(rig.group);
    this.collectMeshes(entry);
    this.setShadowCast(entry, entry.shadowOn);
  }

  public setWarmupMode(active: boolean): void {
    this.warmupMode = active;
  }

  public async whenReady(timeoutMs = 8000): Promise<void> {
    if (this.pendingLoads.length === 0) return;
    const batch = this.pendingLoads.splice(0, this.pendingLoads.length);
    await Promise.race([Promise.all(batch).then(() => undefined), new Promise<void>((r) => setTimeout(r, timeoutMs))]);
  }

  private loadSkinForEntry(entry: NpcHumanEntry, npc: NpcPersonSnapshot, skinKey: SkinKey, height: number): void {
    if (!this.assetLoader || entry.loading || entry.glb || this.disposed) {
      if (!this.assetLoader && !entry.rig) this.attachFallbackRig(entry, npc);
      return;
    }
    entry.loading = true;
    this.pendingLoads.push(this.loadSkinAsync(entry, npc, skinKey, height));
  }

  private async loadSkinAsync(entry: NpcHumanEntry, npc: NpcPersonSnapshot, skinKey: SkinKey, height: number): Promise<void> {
    if (!this.assetLoader || this.disposed) return;
    let actor = await loadHumanGlbActor(this.assetLoader, skinKey, height);
    if (this.disposed) return;
    if (!actor && skinKey !== 'explorer') {
      actor = await loadHumanGlbActor(this.assetLoader, 'explorer', 1.76);
      if (this.disposed) return;
    }
    if (!actor) {
      this.attachFallbackRig(entry, npc);
      return;
    }
    entry.glb = { ...actor, activeAction: actor.clips.idle, activeSlot: 'idle' };
    entry.group.add(actor.root);
    this.onAttachCsm?.(actor.root);
    this.collectMeshes(entry);
    this.setShadowCast(entry, entry.shadowOn);
  }

  private collectMeshes(entry: NpcHumanEntry): void {
    entry.meshes.length = 0;
    entry.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        if (this.isMobile) o.receiveShadow = false;
        entry.meshes.push(o);
      }
    });
  }

  private setShadowCast(entry: NpcHumanEntry, cast: boolean): void {
    entry.shadowOn = cast;
    for (const m of entry.meshes) m.castShadow = cast;
  }

  private createEntry(npc: NpcPersonSnapshot): NpcHumanEntry {
    const group = new THREE.Group();
    group.rotation.order = 'YXZ';
    this.group.add(group);
    const entry: NpcHumanEntry = { group, rig: null, glb: null, meshes: [], loading: false, shadowOn: false, accumDt: (npc.id.length % 4) * 0.011, headYaw: 0, waveW: 0, chatW: 0, watchW: 0, petW: 0, feedW: 0, sweepW: 0, carryBroomW: 0 };
    const sk = npc.skinKey as SkinKey | undefined;
    const isFemale = sk === 'npc_woman_casual' || sk === 'npc_woman_dress';
    const validSk: SkinKey = sk === 'explorer' || sk === 'npc_casual' || sk === 'npc_hoodie' || sk === 'npc_worker' || sk === 'npc_man' || isFemale ? sk : 'npc_casual';
    const cfg = NPC_SKINS[npc.id] ?? { key: validSk, height: isFemale ? 1.68 : 1.76 };
    this.loadSkinForEntry(entry, npc, cfg.key, cfg.height);
    return entry;
  }

  private animateGlb(entry: NpcHumanEntry, actor: NpcGlbActor, npc: NpcPersonSnapshot, dt: number, dist: number, holdingBroom: boolean): void {
    let nextSlot = 'idle';
    let speedScale = 1;
    if (npc.speed > 3.2 && (actor.clips.sprint || actor.clips.jog)) {
      nextSlot = actor.clips.sprint ? 'sprint' : 'jog';
      speedScale = Math.max(0.8, npc.speed / 4.8);
    } else if (npc.speed > 2.2 && actor.clips.jog) {
      nextSlot = 'jog';
      speedScale = Math.max(0.72, npc.speed / 4.4);
    } else if (npc.speed > 0.28 && actor.clips.walk) {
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
    entry.petW = damp(entry.petW, npc.activity === 'pet' ? 1 : 0, 7, dt);
    entry.feedW = damp(entry.feedW, npc.activity === 'feed' ? 1 : 0, 7, dt);
    entry.sweepW = damp(entry.sweepW, npc.activity === 'sweep' ? 1 : 0, 8, dt);
    entry.carryBroomW = damp(entry.carryBroomW, holdingBroom && npc.activity !== 'sweep' ? 1 : 0, 8, dt);

    entry.headYaw = damp(entry.headYaw, clamp(normAngle(npc.lookYaw - npc.yaw), -0.65, 0.65), 8, dt);
    if (dist > (this.isMobile ? 9 : 14)) return;

    applyNpcUpperBodyPoses(
      actor.bones, entry.group, npc.phaseClock, entry.headYaw,
      entry.waveW, entry.chatW, entry.watchW, entry.petW, entry.feedW, entry.sweepW, entry.carryBroomW
    );
  }

  public getRightHandPose(npcId: string, posOut: THREE.Vector3, quatOut: THREE.Quaternion): boolean {
    const entry = this.entries.get(npcId);
    if (!entry) return false;
    const hand = entry.glb?.bones.handR ?? entry.rig?.rightArm.end;
    if (!hand) return false;
    entry.group.updateMatrixWorld(true);
    hand.getWorldPosition(posOut);
    hand.getWorldQuaternion(quatOut);
    return true;
  }

  public update(humans: readonly NpcPersonSnapshot[], px: number, pz: number, dt = 0.016, frustum?: THREE.Frustum, broomHolderId: string | null = null, budget = 1.0): void {
    const scale = this.warmupMode ? 1 : (0.55 + 0.45 * budget);
    const maxDistSq = (this.isMobile ? 225 : 676) * scale * scale;
    for (const h of humans) {
      let entry = this.entries.get(h.id);
      if (h.sheltered) {
        if (entry) entry.group.visible = false;
        continue;
      }
      if (!entry) {
        entry = this.createEntry(h);
        this.entries.set(h.id, entry);
      }
      const dx = h.x - px;
      const dz = h.z - pz;
      const distSq = dx * dx + dz * dz;
      if (!this.warmupMode && distSq > maxDistSq) {
        entry.group.visible = false;
        continue;
      }
      const inView = this.warmupMode || !frustum || distSq <= 4 || frustum.intersectsSphere(this.cullSphere.set(this.cullSphere.center.set(h.x, h.y + 0.9, h.z), 1.5));
      entry.group.visible = inView;
      if (!inView) continue;
      const dist = Math.sqrt(distSq);

      const wantShadow = !this.isMobile && budget >= 0.55 && dist <= 8;
      if (entry.shadowOn !== wantShadow) this.setShadowCast(entry, wantShadow);

      entry.group.position.set(h.x, h.y, h.z);
      entry.group.rotation.set(0, h.yaw, 0, 'YXZ');

      entry.accumDt += dt;
      const minInterval = this.isMobile ? (dist <= 7 ? 0.045 : dist <= 12 ? 0.085 : 0.14) : (dist <= 9 ? 0.016 : dist <= 18 ? 0.048 : 0.095);
      if (entry.accumDt < minInterval) continue;
      const stepDt = entry.accumDt;
      entry.accumDt = 0;

      if (entry.glb) this.animateGlb(entry, entry.glb, h, stepDt, dist, h.id === broomHolderId);
      else if (entry.rig) {
        const mv = h.speed > 0.25 ? 1 : 0;
        const amp = h.speed > 2.2 ? 0.6 : 0.35;
        entry.rig.leftLeg.upper.rotation.x = Math.sin(h.stridePhase) * amp * mv;
        entry.rig.rightLeg.upper.rotation.x = -Math.sin(h.stridePhase) * amp * mv;
        entry.rig.head.rotation.y = clamp(normAngle(h.lookYaw - h.yaw), -0.65, 0.65);
        entry.rig.rightArm.upper.rotation.x = h.activity === 'feed' || h.activity === 'pet'
          ? 0.95 : h.activity === 'wave' ? 2.1 + Math.sin(h.phaseClock * 7) * 0.35 : -Math.sin(h.stridePhase) * amp * 0.7 * mv;
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (const entry of this.entries.values()) entry.glb?.mixer.stopAllAction();
    this.res.dispose();
  }
}
