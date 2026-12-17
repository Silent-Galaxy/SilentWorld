import * as THREE from 'three';
import { IRANIAN_CAR_PRESETS } from '../../model/entities/vehicle/IranianCarPresets.ts';
import type { PlayerSkinId } from '../../model/world/data/WardrobeConfig.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import { applyFootPostureLayer } from './ExplorerAirPosture.ts';
import { disposeSkinRig, loadExplorerSkinRig, selectLocoSlot, transitionClipAction, type LoadedSkinRig } from './ExplorerClipLoader.ts';
import { applyHumanProceduralGait } from './ExplorerGaitSolver.ts';
import { applyMountedSkinnedPose } from './ExplorerPoseBinder.ts';
import { buildSculptedExplorer } from './ExplorerSculptBuilder.ts';
import type { ModelAssetLoader } from './ModelAssetLoader.ts';
import type { MountSocketRefs } from './RigSockets.ts';

export interface ExplorerVisual {
  readonly group: THREE.Group;
  whenReady(): Promise<void>;
  update(
    snap: WorldSnapshot,
    horseSockets?: MountSocketRefs,
    carSockets?: MountSocketRefs,
    heliSockets?: MountSocketRefs,
    dt?: number
  ): void;
  dispose(): void;
}

const MAX_CACHED_SKINS = 3;


function placeMountedRider(
  group: THREE.Group,
  sockets: MountSocketRefs | undefined,
  mountQ: THREE.Quaternion,
  pelvisOffset: number,
  fallbackLocal: THREE.Vector3,
  worldBaseX: number,
  worldBaseY: number,
  worldBaseZ: number,
  seatWorldPos: THREE.Vector3,
  localSeat: THREE.Vector3,
  flipYQ: THREE.Quaternion
): void {
  if (sockets) {
    sockets.seat.getWorldPosition(seatWorldPos);
    localSeat.set(0, -pelvisOffset, 0).applyQuaternion(mountQ);
    group.position.set(seatWorldPos.x + localSeat.x, seatWorldPos.y + localSeat.y, seatWorldPos.z + localSeat.z);
  } else {
    fallbackLocal.applyQuaternion(mountQ);
    group.position.set(worldBaseX + fallbackLocal.x, worldBaseY + fallbackLocal.y, worldBaseZ + fallbackLocal.z);
  }
  group.quaternion.copy(mountQ).multiply(flipYQ);
}

export function createExplorerVisual(
  assetLoader: ModelAssetLoader,
  onAttachCsm?: (obj: THREE.Object3D) => void
): ExplorerVisual {
  const res = new DisposableGroup();
  const rig = buildSculptedExplorer(res.trackMat, res.trackGeo);
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  group.add(rig.group);
  onAttachCsm?.(group);

  const skinCache = new Map<PlayerSkinId, LoadedSkinRig>();
  const loadingSkins = new Set<PlayerSkinId>();
  let desiredSkinId: PlayerSkinId = 'explorer';
  let activeSkin: LoadedSkinRig | null = null;
  let activeAct: THREE.AnimationAction | null = null;
  let activeSlot = 'idle';
  let disposed = false;
  let resolveInit: (() => void) | null = null;
  const initPromise = new Promise<void>((r) => { resolveInit = r; });

  let fallbackDisposed = false;
  const activateSkin = (next: LoadedSkinRig): void => {
    if (activeSkin && activeSkin !== next) activeSkin.root.visible = false;
    if (!fallbackDisposed) {
      fallbackDisposed = true;
      group.remove(rig.group);
      res.dispose();
    }
    next.root.visible = true;
    activeSkin = next;
    activeSlot = 'idle';
    activeAct = next.clips.idle;
    activeAct?.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    // Refresh LRU order & evict stale skins beyond cache limit.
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

  let idleClock = 0;
  const mountQ = new THREE.Quaternion();
  const flipYQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const horseEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const localSeat = new THREE.Vector3();
  const seatWorldPos = new THREE.Vector3();

  return {
    group,
    whenReady(): Promise<void> {
      return initPromise;
    },
    update(
      snap: WorldSnapshot,
      horseSockets?: MountSocketRefs,
      carSockets?: MountSocketRefs,
      heliSockets?: MountSocketRefs,
      dt = 0.016
    ): void {
      idleClock += dt;
      if (snap.playerSkinId !== desiredSkinId) requestSkin(snap.playerSkinId);

      const hiddenInOpaqueCabin =
        (snap.mountKind === 'car' && Boolean(carSockets?.opaqueCabin)) ||
        (snap.mountKind === 'heli' && Boolean(heliSockets?.opaqueCabin));
      group.visible = snap.thirdPerson && !hiddenInOpaqueCabin;
      if (!group.visible) return;

      const mounted = snap.mountKind !== 'foot';
      const seatScale = snap.mountKind === 'car' ? 0.84 : snap.mountKind === 'heli' ? 0.86 : 1.0;
      group.scale.setScalar(seatScale);
      const pelvisOffset = (activeSkin ? activeSkin.restPelvisHeight : 0) * seatScale;

      if (snap.mountKind === 'horse') {
        const h = snap.horse;
        horseEuler.set(h.pitchTilt * 0.4, h.yaw, h.bankTilt * 0.45, 'YXZ');
        mountQ.setFromEuler(horseEuler);
        if (horseSockets) {
          horseSockets.seat.getWorldPosition(seatWorldPos);
          group.position.set(seatWorldPos.x, seatWorldPos.y - pelvisOffset + 0.03, seatWorldPos.z);
        } else {
          localSeat.set(0, 1.59 - pelvisOffset, 0.04).applyQuaternion(mountQ);
          group.position.set(h.x + localSeat.x, h.y + localSeat.y, h.z + localSeat.z);
        }
        group.quaternion.copy(mountQ).multiply(flipYQ);
      } else if (snap.mountKind === 'car' && snap.activeVehicle) {
        const v = snap.activeVehicle;
        const spec = IRANIAN_CAR_PRESETS[v.presetId];
        mountQ.set(v.qx, v.qy, v.qz, v.qw);
        localSeat.set(spec.width * 0.19, -0.04 - pelvisOffset, spec.style === 'pickup' ? 0.04 : -0.06);
        placeMountedRider(group, carSockets, mountQ, pelvisOffset, localSeat, v.x, v.y, v.z, seatWorldPos, localSeat, flipYQ);
      } else if (snap.mountKind === 'heli') {
        const h = snap.heli;
        mountQ.set(h.qx, h.qy, h.qz, h.qw);
        localSeat.set(0.24, 1.06 - pelvisOffset, -0.72);
        placeMountedRider(group, heliSockets, mountQ, pelvisOffset, localSeat, h.x, h.y, h.z, seatWorldPos, localSeat, flipYQ);
      } else {
        const landSink = activeSkin && snap.explorerGrounded ? snap.explorerLandImpact * 0.14 : 0;
        const crouchSink = activeSkin ? snap.explorerCrouch * 0.24 + snap.explorerSlide * 0.46 + landSink : 0;
        group.position.set(snap.x, snap.y - crouchSink, snap.z);
        const moveLean = snap.explorerGrounded ? -Math.min(0.14, snap.speed * 0.012) : 0;
        const fallLean = !snap.explorerGrounded && !snap.flying ? Math.max(0, Math.min(0.28, (-snap.explorerVy - 3) / 35)) : 0;
        const tuckPitch = !snap.explorerGrounded ? -Math.sin(snap.explorerDoubleJump * Math.PI) * 0.45 + fallLean : 0;
        group.rotation.set(snap.explorerSlopePitch * 0.38 + moveLean + tuckPitch, snap.explorerYaw, snap.explorerBank, 'YXZ');
      }

      if (activeSkin) {
        const next = mounted ? { slot: 'idle', act: activeSkin.clips.idle, scale: 1 } : selectLocoSlot(snap, activeSlot, activeSkin);
        activeAct = transitionClipAction(activeAct, activeSlot, next.act, next.slot, next.scale);
        activeSlot = next.slot;
        activeSkin.mixer.update(dt);
        if (mounted && (snap.mountKind === 'horse' || snap.mountKind === 'car' || snap.mountKind === 'heli')) {
          const steer = snap.activeVehicle ? (snap.activeVehicle.wheels[0]?.steering ?? 0) : snap.mountKind === 'horse' ? snap.horse.bankTilt * 1.6 : 0;
          applyMountedSkinnedPose(activeSkin.bones, group, snap.mountKind, steer, snap.horse.gaitPhase, snap.horse.gait === 'gallop');
        } else {
          applyFootPostureLayer(
            activeSkin.bones, group, snap.explorerGrounded, snap.flying, snap.explorerVy,
            snap.explorerCrouch, snap.explorerSlide, snap.explorerLandImpact, snap.explorerDoubleJump,
            Boolean(activeSkin.clips.crouch), Boolean(activeSkin.clips.fall), idleClock
          );
        }
        return;
      }

      const headRelYaw = mounted ? 0 : Math.max(-0.52, Math.min(0.52, Math.atan2(Math.sin(snap.camYaw - snap.explorerYaw), Math.cos(snap.camYaw - snap.explorerYaw))));
      const headRelPitch = mounted ? 0 : Math.max(-0.35, Math.min(0.4, snap.camPitch));
      applyHumanProceduralGait(rig, snap, idleClock, headRelYaw, headRelPitch, dt);
    },
    dispose(): void {
      disposed = true;
      for (const s of skinCache.values()) disposeSkinRig(s);
      skinCache.clear();
      res.dispose();
    }
  };
}
