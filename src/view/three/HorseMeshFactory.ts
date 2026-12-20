import { damp } from '../../core/MathUtils.ts';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import * as THREE from 'three';
import type { HorseSnapshot } from '../../model/entities/horse/HorseModel.ts';
import type { HorseWasteSpotSnapshot } from '../../model/world/WorldTypes.ts';
import { sampleWorldGroundHeight } from '../../model/world/data/MilitaryBaseLayout.ts';
import { createAnimal } from 'procedural-animals';
import { HorseBioEffects } from './HorseBioEffects.ts';
import { animateSculptedHorse, createProceduralHorseSockets, readProceduralMouthPose, type ProceduralHorseSocketRig } from './HorseGaitHelper.ts';
import { buildSculptedHorse } from './HorseSculptBuilder.ts';
import type { ModelAssetLoader } from './ModelAssetLoader.ts';
import type { MountSocketRefs } from './RigSockets.ts';
import type { TexturePack } from './TextureLibrary.ts';

type ProceduralAnimal = Awaited<ReturnType<typeof createAnimal>>;

export interface HorseVisual {
  readonly group: THREE.Group;
  getSockets(): MountSocketRefs;
  getMouthPose(posOut: THREE.Vector3, quatOut: THREE.Quaternion): boolean;
  whenReady(): Promise<void>;
  setWarmupMode(active: boolean): void;
  update(snap: HorseSnapshot, dt?: number, frustum?: THREE.Frustum, wasteSpots?: readonly HorseWasteSpotSnapshot[], camX?: number, camZ?: number): void;
  dispose(): void;
}

export function createHorseVisual(
  assetLoader: ModelAssetLoader,
  onAttachCsm?: (obj: THREE.Object3D) => void,
  variant = 'darkbay',
  seed = 7,
  textures?: TexturePack
): HorseVisual {
  const res = new DisposableGroup();
  const rig = buildSculptedHorse(res.trackMat, res.trackGeo, textures);
  rig.group.rotation.order = 'YXZ';
  const bioFx = new HorseBioEffects();
  const procPivot = new THREE.Group();
  const group = new THREE.Group();
  group.add(rig.group, procPivot, bioFx.group);
  onAttachCsm?.(group);

  let activeSockets: MountSocketRefs = rig.sockets;
  let procAnimal: ProceduralAnimal | null = null;
  let socketRig: ProceduralHorseSocketRig | null = null;
  let procStarted = false;
  let disposed = false;
  let latestSnap: HorseSnapshot | null = null;
  let lastRearCounter = 0;
  let resolveReady: (() => void) | null = null;
  const readyPromise = new Promise<void>((res) => { resolveReady = res; });
  const doneReady = (): void => { resolveReady?.(); resolveReady = null; };

  let mixer: THREE.AnimationMixer | null = null;
  let activeAction: THREE.AnimationAction | null = null;
  const clipActions = new Map<string, THREE.AnimationAction>();

  void assetLoader.tryLoadNormalized('horse_kurd', 2.35).then((loaded) => {
    if (disposed || !loaded || loaded.animations.length === 0) return;
    rig.group.visible = false;
    rig.group.add(loaded.root);
    onAttachCsm?.(loaded.root);
    const m = new THREE.AnimationMixer(loaded.root);
    mixer = m;
    for (const clip of loaded.animations) clipActions.set(clip.name.toLowerCase(), m.clipAction(clip));
    activeAction = m.clipAction(loaded.animations[0]);
    activeAction.play();
  });

  const targetPos = new THREE.Vector3();
  const targetVel = new THREE.Vector3();
  const petTargetVec = new THREE.Vector3();
  const cullSphere = new THREE.Sphere(new THREE.Vector3(), 2.6);
  let idleClock = 0;
  let idleAccum = 0;
  let hadLookAt = false;
  let wasGrazing = false;
  let coveringsOn = true;
  let currentLod: 0 | 1 | 2 = 0;
  let cachedTerrX = Number.NaN;
  let cachedTerrZ = Number.NaN;
  let cachedTerrY = 0;
  let shadowOn = true;
  const procMeshes: THREE.Mesh[] = [];
  let warmupMode = false;
  let wasHidden = false;
  let procFailed = false;
  const isMobile = isMobileDevice();

  const initProceduralHorse = (next: HorseSnapshot): void => {
    procStarted = true;
    void createAnimal('horse', {
      seed: next.seed || seed,
      quality: isMobile ? 'low' : (next.id === 'horse_kurd' || next.occupied ? 'medium' : 'low'),
      variant: next.variant || variant,
      position: new THREE.Vector3(next.x, next.y, next.z),
      heading: next.yaw,
      ground: (x: number, z: number) => sampleWorldGroundHeight(x, z)
    })
      .then((animal) => {
        if (disposed || mixer) {
          animal.dispose();
          return;
        }
        procAnimal = animal;
        group.remove(rig.group);
        res.dispose();
        procMeshes.length = 0;
        animal.object.traverse((o) => {
          if (o instanceof THREE.Mesh) { o.frustumCulled = false; procMeshes.push(o); }
        });
        procPivot.add(animal.object);
        onAttachCsm?.(animal.object);
        socketRig = createProceduralHorseSockets(animal.attachments, rig.sockets);
        activeSockets = socketRig.sockets;
        const cur = latestSnap ?? next;
        const gy = sampleWorldGroundHeight(cur.x, cur.z, cur.y);
        targetPos.set(cur.x, gy, cur.z);
        targetVel.set(Math.sin(cur.yaw) * cur.speedMs, 0, Math.cos(cur.yaw) * cur.speedMs);
        animal.follow(targetPos, targetVel, { heading: cur.yaw });
        animal.update(0.016);
        socketRig.update(cur.bankTilt, cur.gait === 'gallop' ? 1 : 0, cur.grounded ? 0 : 1, 0, cur.rearTimer > 0 ? 1 : 0);
        group.updateMatrixWorld(true);
        doneReady();
      })
      .catch((err) => {
        console.warn('[HorseMeshFactory] procedural-animals fallback active:', err);
        procFailed = true;
        doneReady();
      });
  };

  return {
    group,
    getSockets(): MountSocketRefs {
      return activeSockets;
    },
    getMouthPose(posOut: THREE.Vector3, quatOut: THREE.Quaternion): boolean {
      if (procAnimal) return readProceduralMouthPose(procAnimal.attachments, posOut, quatOut);
      rig.group.updateMatrixWorld(true);
      rig.leftBit.getWorldPosition(posOut);
      rig.leftBit.getWorldQuaternion(quatOut);
      return true;
    },
    whenReady(): Promise<void> {
      return readyPromise;
    },
    setWarmupMode(active: boolean): void {
      warmupMode = active;
    },
    update(next: HorseSnapshot, dt = 0.016, frustum?: THREE.Frustum, wasteSpots?: readonly HorseWasteSpotSnapshot[], camX?: number, camZ?: number): void {
      idleClock += dt;
      latestSnap = next;
      if (next.sheltered) {
        group.visible = false;
        wasHidden = true;
        doneReady();
        return;
      }
      if (!warmupMode && !next.occupied && frustum) {
        cullSphere.center.set(next.x, next.y + 1.1, next.z);
        group.visible = frustum.intersectsSphere(cullSphere);
      } else {
        group.visible = true;
      }

      if (!procStarted && !mixer) initProceduralHorse(next);
      if (!procAnimal && !mixer && !procFailed) {
        group.visible = false;
        wasHidden = true;
        return;
      }

      if (procAnimal) {
        bioFx.update(next.urinating, next.poopCounter, next.id, next.x, next.y, next.z, next.yaw, next.speedMs, dt, wasteSpots);
        if (!group.visible) { wasHidden = true; return; }
        if (next.rearCounter !== lastRearCounter) {
          lastRearCounter = next.rearCounter;
          void procAnimal.play('attack', { kick: 'rear' });
        }
        if (next.grazing && !wasGrazing && !next.occupied && !next.eating && !next.urinating) {
          void procAnimal.play('eat');
        }
        wasGrazing = next.grazing;

        if (Math.abs(next.x - cachedTerrX) + Math.abs(next.z - cachedTerrZ) > 0.03) {
          cachedTerrX = next.x;
          cachedTerrZ = next.z;
          cachedTerrY = sampleWorldGroundHeight(next.x, next.z, next.y);
        }
        const terrainY = cachedTerrY;
        const camD = next.occupied || camX === undefined || camZ === undefined ? 0 : Math.hypot(next.x - camX, next.z - camZ);
        bioFx.group.visible = next.occupied || camD <= 40;
        if (!warmupMode && !next.occupied && camD > (isMobile ? 34 : 62)) { group.visible = false; wasHidden = true; return; }
        const wantCov = warmupMode || (isMobile ? next.occupied || camD < 4.5 : next.occupied || camD < 9);
        if (coveringsOn !== wantCov) {
          coveringsOn = wantCov;
          procAnimal.setCoverings(wantCov);
        }
        const wantLod: 0 | 1 | 2 = warmupMode || next.occupied || camD < (isMobile ? 4 : 8) ? 0 : camD < (isMobile ? 12 : 20) ? 1 : 2;
        if (currentLod !== wantLod) {
          currentLod = wantLod;
          procAnimal.setLod(wantLod);
        }
        const wantShadow = !isMobile && (warmupMode || next.occupied || camD < 11);
        if (shadowOn !== wantShadow) {
          shadowOn = wantShadow;
          for (const m of procMeshes) m.castShadow = wantShadow;
        }
        if (next.postEatSnort && !next.occupied) {
          const nodY = Math.sin(idleClock * 11) * 0.14;
          const swayX = Math.sin(idleClock * 6.5) * 0.24;
          petTargetVec.set(
            next.x + Math.sin(next.yaw) * 2.0 + Math.cos(next.yaw) * swayX,
            terrainY + 1.72 + nodY,
            next.z + Math.cos(next.yaw) * 2.0 - Math.sin(next.yaw) * swayX
          );
          procAnimal.lookAt(petTargetVec);
          hadLookAt = true;
        } else if (next.petLookX !== null && next.petLookZ !== null && !next.occupied) {
          const nibble = next.eating ? Math.sin(idleClock * 16) * 0.075 : 0;
          const lookY = next.carrotStage === 'chewing' ? terrainY + 1.52 + nibble : terrainY + 1.42 + nibble;
          petTargetVec.set(next.petLookX, lookY, next.petLookZ);
          procAnimal.lookAt(petTargetVec);
          hadLookAt = true;
        } else if (next.urinating && !next.occupied) {
          petTargetVec.set(next.x + Math.sin(next.yaw) * 1.6, terrainY + 0.72, next.z + Math.cos(next.yaw) * 1.6);
          procAnimal.lookAt(petTargetVec);
          hadLookAt = true;
        } else if (hadLookAt) {
          hadLookAt = false;
          procAnimal.lookAt(null);
        }

        if (wasHidden) {
          wasHidden = false;
          if ((procAnimal.position.x - next.x) ** 2 + (procAnimal.position.z - next.z) ** 2 > 9) {
            procAnimal.stop();
            procAnimal.position.set(next.x, terrainY, next.z);
          }
        }
        const isIdleStanding = !warmupMode && !next.occupied && !next.eating && !next.grazing && !next.postEatSnort && !next.urinating && !hadLookAt && Math.abs(next.speedMs) < 0.15;
        if (isIdleStanding) {
          idleAccum += dt;
          if (idleAccum < 0.042) return;
        }

        const jumpLift = next.grounded ? 0 : Math.max(0, next.y - terrainY);
        group.position.y = damp(group.position.y, jumpLift, 22, dt);
        const wantDip = next.urinating ? -0.055 : next.pooping ? -0.024 : next.eating ? Math.sin(idleClock * 16) * 0.008 : 0;
        procPivot.position.y = damp(procPivot.position.y, wantDip, 10, dt);

        targetPos.set(next.x, terrainY, next.z);
        targetVel.set(Math.sin(next.yaw) * next.speedMs, 0, Math.cos(next.yaw) * next.speedMs);
        procAnimal.follow(targetPos, targetVel, { heading: next.yaw });

        if (isIdleStanding) {
          const step = idleAccum;
          idleAccum = 0;
          procAnimal.update(step);
        } else {
          idleAccum = 0;
          procAnimal.update(dt);
        }
        const jumpMix = next.grounded ? 0 : 1;
        const highJump = jumpMix * Math.max(0, Math.min(1, (Math.abs(next.speedMs) - 6.0) / 8.0));
        const rearMix = next.rearTimer > 0 ? Math.sin(Math.PI * Math.max(0, 1 - next.rearTimer / 1.85)) : 0;
        socketRig?.update(next.bankTilt, next.gait === 'gallop' ? 1 : 0, jumpMix, highJump, rearMix);
        if (next.occupied) group.updateMatrixWorld(true);
        return;
      }

      bioFx.update(next.urinating, next.poopCounter, next.id, next.x, next.y, next.z, next.yaw, next.speedMs, dt, wasteSpots);
      rig.group.position.set(next.x, next.y, next.z);
      rig.group.rotation.set(next.pitchTilt, next.yaw, next.bankTilt, 'YXZ');

      if (mixer) {
        const key = !next.grounded ? 'jump' : next.gait === 'gallop' ? 'gallop' : next.gait === 'trot' ? 'trot' : next.gait === 'walk' ? 'walk' : 'idle';
        for (const [name, act] of clipActions) {
          if (name.includes(key) && act !== activeAction) {
            act.reset().play();
            activeAction?.crossFadeTo(act, 0.18, false);
            activeAction = act;
            break;
          }
        }
        if (activeAction) activeAction.timeScale = next.gait === 'idle' ? 1 : Math.max(0.7, Math.abs(next.speedMs) / 8);
        mixer.update(dt);
        return;
      }

      animateSculptedHorse(rig, next, idleClock, dt);
    },
    dispose(): void {
      disposed = true;
      bioFx.dispose();
      socketRig = null;
      procAnimal?.dispose();
      procAnimal = null;
      res.dispose();
    }
  };
}