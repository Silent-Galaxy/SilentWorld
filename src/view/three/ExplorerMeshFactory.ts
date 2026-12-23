import * as THREE from 'three';
import { clamp, normAngle } from '../../core/MathUtils.ts';
import { HELI_COMPARTMENTS } from '../../model/entities/helicopter/HeliCompartments.ts';
import { IRANIAN_CAR_PRESETS } from '../../model/entities/vehicle/IranianCarPresets.ts';
import { getVehicleCompartments } from '../../model/entities/vehicle/VehicleCompartments.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import { applyFootPostureLayer } from './ExplorerAirPosture.ts';
import { ExplorerAfkEffects } from './ExplorerAfkEffects.ts';
import { applyGroundedCrouchPose } from './ExplorerCrouchSolver.ts';
import { applyHumanProceduralGait } from './ExplorerGaitSolver.ts';
import { applyHorseMountedPose, placeRiderOnMount, solveTwoBoneIk } from './ExplorerLimbIk.ts';
import { aimBone, applyMountedSkinnedPose, stabilizeStandingIdle } from './ExplorerPoseBinder.ts';
import { buildSculptedExplorer } from './ExplorerSculptBuilder.ts';
import { attachHeadShadowHooks, createExplorerSkinController } from './ExplorerSkinCache.ts';
import type { ModelAssetLoader } from './ModelAssetLoader.ts';
import type { MountSocketRefs } from './RigSockets.ts';
import type { TexturePack } from './TextureLibrary.ts';

export interface ExplorerVisual {
  readonly group: THREE.Group;
  getEyeWorldPosition(out: THREE.Vector3): boolean;
  getRightHandPose(posOut: THREE.Vector3, quatOut: THREE.Quaternion): boolean;
  whenReady(): Promise<void>;
  update(snap: WorldSnapshot, horseSockets?: MountSocketRefs, carSockets?: MountSocketRefs, heliSockets?: MountSocketRefs, dt?: number): void;
  dispose(): void;
}

export function createExplorerVisual(
  assetLoader: ModelAssetLoader,
  onAttachCsm?: (obj: THREE.Object3D) => void,
  textures?: TexturePack
): ExplorerVisual {
  const res = new DisposableGroup();
  const rig = buildSculptedExplorer(res.trackMat, res.trackGeo, textures);
  const afkFx = new ExplorerAfkEffects();
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  group.add(rig.group);
  onAttachCsm?.(group);
  const skins = createExplorerSkinController(assetLoader, group, rig.group, res, onAttachCsm);
  let fpHideHead = false;
  const rigHeadMeshes: THREE.Mesh[] = [];
  const rigHeadNodes: readonly THREE.Object3D[] = [rig.head];
  rig.head.traverse((o) => { if ((o as THREE.Mesh).isMesh) rigHeadMeshes.push(o as THREE.Mesh); });
  attachHeadShadowHooks(rigHeadMeshes, () => fpHideHead, () => rigHeadNodes);

  let idleClock = 0;
  const mountQ = new THREE.Quaternion();
  const flipYQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const localSeat = new THREE.Vector3();
  const eyeOffset = new THREE.Vector3();

  return {
    group,
    getEyeWorldPosition(out: THREE.Vector3): boolean {
      const headNode = skins.getActive()?.bones.head ?? rig.head;
      group.updateMatrixWorld(true);
      headNode.getWorldPosition(out);
      eyeOffset.set(0, 0.06, -0.17).applyQuaternion(group.quaternion);
      out.add(eyeOffset);
      return true;
    },
    getRightHandPose(posOut: THREE.Vector3, quatOut: THREE.Quaternion): boolean {
      const handNode = skins.getActive()?.bones.handR ?? rig.rightArm.end;
      group.updateMatrixWorld(true);
      handNode.getWorldPosition(posOut);
      handNode.getWorldQuaternion(quatOut);
      return true;
    },
    whenReady: () => skins.whenReady(),
    update(snap: WorldSnapshot, horseSockets?: MountSocketRefs, carSockets?: MountSocketRefs, heliSockets?: MountSocketRefs, dt = 0.016): void {
      idleClock += dt;
      if (afkFx.group.parent !== group.parent && group.parent) group.parent.add(afkFx.group);
      afkFx.updateFlies(snap, idleClock);
      skins.syncSkin(snap.playerSkinId);

      const activeSkin = skins.getActive();
      const hiddenInOpaqueCabin =
        (snap.mountKind === 'car' && Boolean(carSockets?.opaqueCabin)) ||
        (snap.mountKind === 'heli' && Boolean(heliSockets?.opaqueCabin));
      const isFirstPersonCam = !snap.thirdPerson && snap.mountKind !== 'heli';
      const isFirstPersonFoot = isFirstPersonCam && snap.mountKind === 'foot';
      const showFirstPersonHorse = isFirstPersonCam && snap.mountKind === 'horse';
      const hideHead = isFirstPersonCam;
      fpHideHead = hideHead;
      skins.setHeadHidden(hideHead);
      if (activeSkin?.bones.neck) activeSkin.bones.neck.scale.setScalar(1);
      if (activeSkin?.bones.head) activeSkin.bones.head.scale.setScalar(1);
      rig.head.scale.setScalar(1);
      rig.head.visible = true;
      group.visible = !hiddenInOpaqueCabin;
      if (!group.visible) return;

      const mounted = snap.mountKind !== 'foot';
      const relMoveYaw = isFirstPersonFoot ? normAngle(snap.explorerYaw - snap.camYaw) : 0;
      const reverseMove = isFirstPersonFoot && snap.speed > 0.28 && Math.abs(relMoveYaw) > 1.85;
      const seatScale = snap.mountKind === 'car' ? 0.84 : snap.mountKind === 'heli' ? 0.86 : 1.0;
      group.scale.setScalar(seatScale);
      const pelvisOffset = (activeSkin ? activeSkin.restPelvisHeight : 0) * seatScale;

      if (snap.mountKind === 'horse') {
        const seatOffset = (activeSkin ? activeSkin.restSeatHeight : 0) * seatScale;
        placeRiderOnMount(group, snap, horseSockets, seatOffset, localSeat, mountQ, flipYQ, snap.horse.x, snap.horse.y, snap.horse.z);
      } else if (snap.mountKind === 'car' && snap.activeVehicle) {
        const v = snap.activeVehicle;
        const comp = getVehicleCompartments(IRANIAN_CAR_PRESETS[v.presetId]);
        mountQ.set(v.qx, v.qy, v.qz, v.qw);
        localSeat.set(-comp.driverSeatLocal[0], -0.04 - pelvisOffset, -comp.driverSeatLocal[2]);
        placeRiderOnMount(group, snap, carSockets, pelvisOffset, localSeat, mountQ, flipYQ, v.x, v.y, v.z);
      } else if (snap.mountKind === 'heli') {
        const h = snap.heli;
        const ps = HELI_COMPARTMENTS.pilotSeatLocal;
        mountQ.set(h.qx, h.qy, h.qz, h.qw);
        localSeat.set(ps[0], ps[1] - pelvisOffset, ps[2]);
        placeRiderOnMount(group, snap, heliSockets, pelvisOffset, localSeat, mountQ, flipYQ, h.x, h.y, h.z);
      } else {
        const crouchSink = activeSkin ? snap.explorerSlide * 0.42 : 0;
        const isSwim = snap.explorerPosture === 'swim';
        const moveLean = snap.explorerGrounded && !isFirstPersonFoot ? -Math.min(0.14, snap.speed * 0.012) * (1 - snap.explorerCrouch) : 0;
        const slopeLean = isFirstPersonFoot || isSwim ? 0 : snap.explorerSlopePitch * 0.38;
        const fallLean = !snap.explorerGrounded && !snap.flying && !isSwim ? Math.max(0, Math.min(0.28, (-snap.explorerVy - 3) / 35)) : 0;
        const swimPitch = isSwim && !isFirstPersonFoot ? clamp(-0.18 - Math.min(0.42, snap.speed * 0.1) + snap.explorerSlopePitch * 0.72, -0.82, 0.24) : 0;
        const tuckPitch = isFirstPersonFoot || snap.explorerGrounded ? 0 : -Math.sin(snap.explorerDoubleJump * Math.PI) * 0.45 + fallLean + swimPitch;
        let faceYaw = snap.explorerYaw;
        if (isFirstPersonFoot) {
          faceYaw = snap.speed > 0.28 && !reverseMove ? snap.camYaw + clamp(relMoveYaw, -0.5, 0.5) : snap.camYaw;
        } else if (snap.carrot && !snap.carrot.feederNpcId && snap.carrot.offerWeight > 0.05) {
          faceYaw = Math.atan2(-(snap.carrot.handX - snap.x), -(snap.carrot.handZ - snap.z));
        }
        group.position.set(snap.x, snap.y - crouchSink, snap.z);
        group.rotation.set(slopeLean + moveLean + tuckPitch, faceYaw, isFirstPersonFoot ? 0 : snap.explorerBank, 'YXZ');
      }

      if (skins.updateClip(snap, mounted, dt, reverseMove) && activeSkin) {
        if (snap.mountKind === 'horse') {
          const headRelYaw = Math.max(-0.55, Math.min(0.55, Math.atan2(Math.sin(snap.camYaw - (snap.horse.yaw + Math.PI)), Math.cos(snap.camYaw - (snap.horse.yaw + Math.PI)))));
          const headRelPitch = Math.max(-0.35, Math.min(0.35, snap.camPitch));
          applyHorseMountedPose(
            activeSkin.bones, group, snap.horse.bankTilt * 1.6, snap.horse.gaitPhase,
            snap.horse.speedMs, snap.horse.grounded, snap.horse.gait === 'gallop',
            snap.horse.rearTimer, headRelYaw, headRelPitch, horseSockets, showFirstPersonHorse
          );
        } else if (snap.mountKind === 'car' || snap.mountKind === 'heli') {
          const steer = snap.activeVehicle ? (snap.activeVehicle.wheels[0]?.steering ?? 0) : 0;
          applyMountedSkinnedPose(activeSkin.bones, group, snap.mountKind, steer);
        } else {
          const offeringCarrot = Boolean(snap.carrot && !snap.carrot.feederNpcId && snap.carrot.offerWeight > 0.02);
          applyFootPostureLayer(
            activeSkin.bones, group, snap.explorerGrounded, snap.flying, snap.explorerVy,
            snap.explorerSlide, snap.explorerDoubleJump,
            Boolean(activeSkin.clips.fall), idleClock, isFirstPersonFoot,
            snap.explorerPosture === 'swim', snap.explorerStridePhase, snap.speed
          );
          if (snap.explorerGrounded && !snap.flying && (snap.explorerCrouch > 0.02 || snap.explorerLandImpact > 0.02) && snap.explorerSlide < 0.05) {
            applyGroundedCrouchPose(activeSkin, group, snap, idleClock, isFirstPersonFoot, offeringCarrot);
          }
          if (offeringCarrot && snap.carrot) {
            const w = snap.carrot.offerWeight;
            group.updateMatrixWorld(true);
            if (isFirstPersonFoot) {
              aimBone(activeSkin.bones.upperArmR, activeSkin.bones.lowerArmR, -0.1, -0.08, -0.98, group, w);
              aimBone(activeSkin.bones.lowerArmR, activeSkin.bones.handR, -0.22, 0.36, -0.9, group, w, false);
            } else {
              aimBone(activeSkin.bones.upperArmR, activeSkin.bones.lowerArmR, 0.06, -0.02, -0.98, group, w);
              aimBone(activeSkin.bones.lowerArmR, activeSkin.bones.handR, -0.12, 0.46, -0.88, group, w, false);
            }
          } else if (snap.explorerAfkTime > 4.0 && snap.thirdPerson && snap.explorerCrouch <= 0.02 && snap.explorerSlide <= 0.02) {
            afkFx.applyGlbPose(activeSkin.bones, group, snap.explorerAfkTime);
          }
          if (snap.explorerGrounded && snap.explorerPosture !== 'swim' && snap.speed <= 0.22 && snap.explorerCrouch <= 0.02 && snap.explorerSlide <= 0.02 && snap.explorerLandImpact <= 0.02) {
            stabilizeStandingIdle(activeSkin.bones, group, activeSkin.pelvisRestPos, activeSkin.footRestL, activeSkin.footRestR, solveTwoBoneIk);
          }
        }
        return;
      }

      const headRelYaw = mounted ? 0 : Math.max(-0.52, Math.min(0.52, Math.atan2(Math.sin(snap.camYaw - snap.explorerYaw), Math.cos(snap.camYaw - snap.explorerYaw))));
      const headRelPitch = mounted ? 0 : Math.max(-0.35, Math.min(0.4, snap.camPitch));
      applyHumanProceduralGait(rig, snap, idleClock, headRelYaw, headRelPitch, dt);
    },
    dispose(): void {
      afkFx.group.parent?.remove(afkFx.group);
      afkFx.dispose();
      skins.dispose();
      res.dispose();
    }
  };
}
