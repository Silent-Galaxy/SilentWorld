import * as THREE from 'three';
import { IRANIAN_CAR_PRESETS } from '../../model/entities/vehicle/IranianCarPresets.ts';
import type { VehicleSnapshot } from '../../model/entities/vehicle/VehicleTypes.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import { buildSculptedCarBody, createAlloyWheelMesh, getCarPresetGeos } from './CarSculptBuilder.ts';
import type { MountSocketRefs } from './RigSockets.ts';
import type { ModelAssetLoader } from './ModelAssetLoader.ts';

export interface VehicleVisual {
  readonly group: THREE.Group;
  getSockets(): MountSocketRefs;
  update(snap: VehicleSnapshot, isOccupied?: boolean, dt?: number, frustum?: THREE.Frustum): void;
  dispose(): void;
}

export function createVehicleVisual(
  snap: VehicleSnapshot,
  assetLoader: ModelAssetLoader,
  onAttachCsm?: (obj: THREE.Object3D) => void
): VehicleVisual {
  const spec = IRANIAN_CAR_PRESETS[snap.presetId];
  const group = new THREE.Group();
  const res = new DisposableGroup();
  const trackMat = res.trackMat;

  // Orient -Z modeled nose toward Rapier's +Z forward axis
  const bodyPivot = new THREE.Group();
  bodyPivot.rotation.y = Math.PI;
  const sculpted = buildSculptedCarBody(spec, trackMat);
  const fallbackRoot = sculpted.body;
  fallbackRoot.position.y = -0.58;
  bodyPivot.add(fallbackRoot);
  group.add(bodyPivot);

  const presetGeos = getCarPresetGeos(spec);
  const headMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef08a, emissiveIntensity: 1.5 }));
  const tailMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.5 }));
  fallbackRoot.add(new THREE.Mesh(presetGeos.headGeo, headMat), new THREE.Mesh(presetGeos.tailGeo, tailMat));

  // 4 wheels in Rapier chassis local frame (+Z forward, +X left)
  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Object3D[] = [];
  const wx = spec.width * 0.44;
  const wz = spec.length * 0.31;
  const coords: readonly [number, number][] = [[wx, wz], [-wx, wz], [wx, -wz], [-wx, -wz]];

  for (const [x, z] of coords) {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.38, z);
    const w = createAlloyWheelMesh(trackMat);
    pivot.add(w);
    group.add(pivot);
    wheelPivots.push(pivot);
    wheelMeshes.push(w);
  }
  onAttachCsm?.(group);

  const sockets: { seat: THREE.Object3D; barrelHalfWidth: number; opaqueCabin: boolean } = {
    seat: sculpted.driverSeat,
    barrelHalfWidth: 0.24,
    opaqueCabin: false
  };
  let glbLoaded = false;
  let glbWheels: THREE.Object3D[] = [];
  let glbSteerPivots: THREE.Group[] = [];
  let glbSteeringWheels: THREE.Object3D[] = [];
  void assetLoader.tryLoadNormalized(snap.presetId, spec.length).then((loaded) => {
    if (!loaded) return;
    glbLoaded = true;
    bodyPivot.remove(fallbackRoot);
    for (const p of wheelPivots) group.remove(p);
    res.dispose();
    loaded.root.position.y = -0.62;
    bodyPivot.add(loaded.root);
    const glbSeat = new THREE.Object3D();
    glbSeat.position.copy(loaded.cabinSeatLocal);
    loaded.root.add(glbSeat);
    sockets.seat = glbSeat;
    sockets.opaqueCabin = loaded.opaqueCabin;
    glbWheels = loaded.wheels;
    glbSteerPivots = loaded.frontSteerPivots;
    glbSteeringWheels = loaded.steeringWheels;
    onAttachCsm?.(loaded.root);
  });

  let wasOccupied = false;
  let doorTimer = 0;
  let doorAngle = 0;
  const cullSphere = new THREE.Sphere(new THREE.Vector3(), 3.4);

  return {
    group,
    getSockets(): MountSocketRefs {
      return sockets;
    },
    update(next: VehicleSnapshot, isOccupied = false, dt = 0.016, frustum?: THREE.Frustum): void {
      group.position.set(next.x, next.y, next.z);
      if (!isOccupied && frustum) {
        cullSphere.center.set(next.x, next.y + 0.6, next.z);
        group.visible = frustum.intersectsSphere(cullSphere);
        if (!group.visible) return;
      } else {
        group.visible = true;
      }

      group.quaternion.set(next.qx, next.qy, next.qz, next.qw);
      const frontSteer = next.wheels[0]?.steering ?? 0;
      const rollAngle = next.wheels[0]?.rotation ?? 0;

      if (glbLoaded) {
        for (const p of glbSteerPivots) p.rotation.y = frontSteer;
        for (const w of glbWheels) w.rotation.x = -rollAngle;
        for (const sw of glbSteeringWheels) sw.rotation.z = frontSteer * 4.2;
        return;
      }

      if (isOccupied !== wasOccupied) {
        wasOccupied = isOccupied;
        doorTimer = 0.65;
      }
      if (doorTimer > 0) doorTimer = Math.max(0, doorTimer - dt);
      const targetDoor = doorTimer > 0 ? -1.02 : 0;
      doorAngle += (targetDoor - doorAngle) * Math.min(1, dt * 12);
      sculpted.driverDoor.rotation.y = doorAngle;

      for (let i = 0; i < 4; i++) {
        const wt = next.wheels[i];
        if (!wt) continue;
        wheelPivots[i].position.y = -0.02 - wt.suspensionLength;
        wheelPivots[i].rotation.y = wt.steering;
        wheelMeshes[i].rotation.x = wt.rotation;
      }
      sculpted.steeringWheel.rotation.z = frontSteer * 4.2;
      headMat.emissiveIntensity = next.headlightsOn ? 2.4 : 0.05;
      tailMat.emissiveIntensity = next.braking ? 2.8 : next.reversing ? 1.8 : next.headlightsOn ? 0.8 : 0.15;
    },
    dispose(): void {
      res.dispose();
    }
  };
}