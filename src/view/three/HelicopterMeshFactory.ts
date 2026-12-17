import * as THREE from 'three';
import type { HelicopterSnapshot } from '../../model/entities/helicopter/HelicopterModel.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import { buildArmyHeliFrame } from './HeliSculptBuilder.ts';
import type { MountSocketRefs } from './RigSockets.ts';
import type { ModelAssetLoader } from './ModelAssetLoader.ts';

export interface HelicopterVisual {
  readonly group: THREE.Group;
  getSockets(): MountSocketRefs;
  update(snap: HelicopterSnapshot, dt?: number, frustum?: THREE.Frustum): void;
  dispose(): void;
}

export function createHelicopterVisual(
  assetLoader: ModelAssetLoader,
  onAttachCsm?: (obj: THREE.Object3D) => void
): HelicopterVisual {
  const res = new DisposableGroup();
  const built = buildArmyHeliFrame(res.trackMat, res.trackGeo);
  const group = new THREE.Group();
  group.add(built.group);
  onAttachCsm?.(group);

  const sockets: { seat: THREE.Object3D; barrelHalfWidth: number; opaqueCabin: boolean } = {
    seat: built.pilotSeat,
    barrelHalfWidth: 0.24,
    opaqueCabin: false
  };
  let glbMainRotors: THREE.Object3D[] = [];
  let glbTailRotors: THREE.Object3D[] = [];
  let glbMixer: THREE.AnimationMixer | null = null;
  let disposed = false;

  let glbLoaded = false;
  const cullSphere = new THREE.Sphere(new THREE.Vector3(), 5.5);

  void assetLoader.tryLoadNormalized('army_heli', 9.2).then((loaded) => {
    if (disposed || !loaded) return;
    glbLoaded = true;
    group.remove(built.group);
    res.dispose();
    group.add(loaded.root);
    const glbSeat = new THREE.Object3D();
    glbSeat.position.copy(loaded.cabinSeatLocal);
    loaded.root.add(glbSeat);
    sockets.seat = glbSeat;
    sockets.opaqueCabin = loaded.opaqueCabin;
    glbMainRotors = loaded.mainRotors;
    glbTailRotors = loaded.tailRotors;
    if (loaded.animations.length > 0 && glbMainRotors.length === 0) {
      glbMixer = new THREE.AnimationMixer(loaded.root);
      for (const clip of loaded.animations) glbMixer.clipAction(clip).play();
    }
    onAttachCsm?.(loaded.root);
  });

  return {
    group,
    getSockets(): MountSocketRefs {
      return sockets;
    },
    update(next: HelicopterSnapshot, dt = 0.016, frustum?: THREE.Frustum): void {
      group.position.set(next.x, next.y, next.z);
      if (!next.occupied && frustum) {
        cullSphere.center.set(next.x, next.y + 1.5, next.z);
        group.visible = frustum.intersectsSphere(cullSphere);
        if (!group.visible) return;
      } else {
        group.visible = true;
      }
      group.quaternion.set(next.qx, next.qy, next.qz, next.qw);
      if (!glbLoaded) {
        built.mainRotor.rotation.y = next.rotorAngle;
        built.tailRotor.rotation.x = next.rotorAngle * 1.8;
        built.lightMat.emissiveIntensity = next.lightsOn ? 2.4 : 0.1;
      }
      for (const r of glbMainRotors) r.rotation.y = next.rotorAngle;
      for (const r of glbTailRotors) {
        const ax = (r.userData.spinAxis as 'x' | 'y' | 'z' | undefined) ?? 'x';
        r.rotation[ax] = next.rotorAngle * 1.8;
      }
      if (glbMixer && next.rotorRpm > 0.01) glbMixer.update(dt * next.rotorRpm * 2.2);
    },
    dispose(): void {
      disposed = true;
      glbMixer?.stopAllAction();
      res.dispose();
    }
  };
}