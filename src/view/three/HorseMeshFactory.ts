import { damp } from '../../core/MathUtils.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import * as THREE from 'three';
import type { HorseSnapshot } from '../../model/entities/horse/HorseModel.ts';
import { sampleTerrainHeight } from '../../model/world/TerrainSampler.ts';
import { createAnimal } from 'procedural-animals';
import { animateSculptedHorse, extractProceduralHorseSockets } from './HorseGaitHelper.ts';
import { buildSculptedHorse } from './HorseSculptBuilder.ts';
import type { ModelAssetLoader } from './ModelAssetLoader.ts';
import type { MountSocketRefs } from './RigSockets.ts';

type ProceduralAnimal = Awaited<ReturnType<typeof createAnimal>>;

export interface HorseVisual {
  readonly group: THREE.Group;
  getSockets(): MountSocketRefs;
  whenReady(): Promise<void>;
  update(snap: HorseSnapshot, dt?: number, frustum?: THREE.Frustum): void;
  dispose(): void;
}

export function createHorseVisual(
  assetLoader: ModelAssetLoader,
  onAttachCsm?: (obj: THREE.Object3D) => void
): HorseVisual {
  const res = new DisposableGroup();
  const rig = buildSculptedHorse(res.trackMat, res.trackGeo);
  rig.group.rotation.order = 'YXZ';
  const group = new THREE.Group();
  group.add(rig.group);
  onAttachCsm?.(group);

  let activeSockets: MountSocketRefs = rig.sockets;
  let procAnimal: ProceduralAnimal | null = null;
  let procStarted = false;
  let disposed = false;
  let resolveReady: (() => void) | null = null;
  const readyPromise = new Promise<void>((res) => { resolveReady = res; });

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
  const cullSphere = new THREE.Sphere(new THREE.Vector3(), 2.6);
  let idleClock = 0;
  let idleAccum = 0;

  const initProceduralHorse = (next: HorseSnapshot): void => {
    procStarted = true;
    void createAnimal('horse', {
      seed: 7,
      quality: 'medium',
      variant: 'darkbay',
      position: new THREE.Vector3(next.x, next.y, next.z),
      heading: next.yaw,
      ground: (x: number, z: number) => sampleTerrainHeight(x, z)
    })
      .then((animal) => {
        if (disposed || mixer) {
          animal.dispose();
          return;
        }
        procAnimal = animal;
        activeSockets = extractProceduralHorseSockets(animal.attachments, rig.sockets);
        group.remove(rig.group);
        res.dispose();
        animal.object.traverse((o) => { if (o instanceof THREE.Mesh) o.frustumCulled = false; });
        animal.update(0.016);
        group.add(animal.object);
        onAttachCsm?.(animal.object);
        resolveReady?.();
      })
      .catch((err) => {
        console.warn('[HorseMeshFactory] procedural-animals fallback active:', err);
        resolveReady?.();
      });
  };

  return {
    group,
    getSockets(): MountSocketRefs {
      return activeSockets;
    },
    whenReady(): Promise<void> {
      return readyPromise;
    },
    update(next: HorseSnapshot, dt = 0.016, frustum?: THREE.Frustum): void {
      idleClock += dt;
      if (!next.occupied && frustum) {
        cullSphere.center.set(next.x, next.y + 1.1, next.z);
        group.visible = frustum.intersectsSphere(cullSphere);
      } else {
        group.visible = true;
      }

      if (!procStarted && !mixer) initProceduralHorse(next);

      if (procAnimal) {
        if (!group.visible) return;
        const terrainY = sampleTerrainHeight(next.x, next.z);
        const jumpLift = next.grounded ? 0 : Math.max(0, next.y - terrainY);
        group.position.y = damp(group.position.y, jumpLift, 22, dt);

        const dist = Math.hypot(next.x - procAnimal.position.x, next.z - procAnimal.position.z);
        if (!next.grounded) {
          targetPos.set(next.x, terrainY, next.z);
          targetVel.set(Math.sin(next.yaw) * next.speedMs, 0, Math.cos(next.yaw) * next.speedMs);
          if (Math.abs(next.speedMs) > 0.25) procAnimal.follow(targetPos, targetVel);
          else {
            procAnimal.position.set(next.x, terrainY, next.z);
            procAnimal.move({ speed: 0, heading: next.yaw });
          }
        } else if (dist > 2.2) {
          targetPos.set(next.x, terrainY, next.z);
          procAnimal.moveTo(targetPos, { speed: Math.max(6, Math.abs(next.speedMs) + dist * 4) });
        } else if (Math.abs(next.speedMs) > 0.2) {
          targetPos.set(next.x, terrainY, next.z);
          targetVel.set(Math.sin(next.yaw) * next.speedMs, 0, Math.cos(next.yaw) * next.speedMs);
          procAnimal.follow(targetPos, targetVel);
        } else if (dist > 0.45) {
          targetPos.set(next.x, terrainY, next.z);
          procAnimal.moveTo(targetPos, { speed: Math.min(3.5, dist * 1.8) });
        } else {
          if (!next.occupied) {
            idleAccum += dt;
            if (idleAccum < 0.042) return;
            const step = idleAccum;
            idleAccum = 0;
            procAnimal.move({ speed: 0, heading: next.yaw });
            procAnimal.update(step);
            return;
          }
          procAnimal.move({ speed: 0, heading: next.yaw });
        }
        idleAccum = 0;
        procAnimal.update(dt);
        return;
      }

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
      procAnimal?.dispose();
      procAnimal = null;
      res.dispose();
    }
  };
}