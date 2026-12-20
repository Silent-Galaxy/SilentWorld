import * as THREE from 'three';
import { HELI_COMPARTMENTS } from '../../model/entities/helicopter/HeliCompartments.ts';

export function buildArmyHeliFrame(
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): {
  group: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  lightMat: THREE.MeshStandardMaterial;
  pilotSeat: THREE.Object3D;
} {
  const group = new THREE.Group();

  const armyOlive = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0x3b4932, roughness: 0.42, metalness: 0.32, clearcoat: 0.28
  }));
  const darkMetal = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.28 }));
  const canopyMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0x0f1f36, roughness: 0.06, metalness: 0.1, clearcoat: 1.0, transparent: true, opacity: 0.34, depthWrite: false
  }));
  const lightMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xfffbeb, emissive: 0x38bdf8, emissiveIntensity: 2.2
  }));

  // Smooth aerodynamic pod fuselage (no boxy shapes!)
  const fuselageGeo = trackGeo(new THREE.SphereGeometry(1.0, 24, 18));
  fuselageGeo.scale(0.95, 0.88, 2.1);
  const fuselage = new THREE.Mesh(fuselageGeo, armyOlive);
  fuselage.position.set(0, 1.38, -0.2);
  fuselage.castShadow = true;
  group.add(fuselage);

  // Wraparound bubble cockpit glass dome
  const canopyGeo = trackGeo(new THREE.SphereGeometry(0.9, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5));
  canopyGeo.scale(0.9, 0.78, 1.75);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 1.46, -0.58);
  canopy.rotation.x = -0.18;
  const pilotSeat = new THREE.Object3D();
  pilotSeat.name = 'socket_pilot_seat';
  pilotSeat.position.set(...HELI_COMPARTMENTS.pilotSeatLocal);
  group.add(canopy, pilotSeat);

  // Twin turbine engine nacelles
  for (const sx of [-0.46, 0.46]) {
    const pod = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.24, 1.4, 8, 12)), darkMetal);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(sx, 2.22, 0.35);
    group.add(pod);
  }

  // Tapered tail boom & swept stabilizers
  const boomGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.32, 4.7, 14));
  boomGeo.rotateX(Math.PI / 2);
  const boom = new THREE.Mesh(boomGeo, armyOlive);
  boom.position.set(0, 1.56, 3.65);
  boom.castShadow = true;

  const vFin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 1.15, 0.65)), armyOlive);
  vFin.position.set(0, 2.05, 5.85);
  vFin.rotation.x = -0.32;

  const hStab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.06, 0.45)), armyOlive);
  hStab.position.set(0, 1.56, 5.15);
  group.add(boom, vFin, hStab);

  // Weapon stub wings + missile pods
  const wing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.1, 0.68)), armyOlive);
  wing.position.set(0, 1.28, -0.1);
  wing.castShadow = true;
  group.add(wing);
  for (const sx of [-1.62, 1.62]) {
    const pod = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.18, 0.95, 6, 10)), darkMetal);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(sx, 1.06, -0.18);
    group.add(pod);
  }

  // Tubular skids
  for (const sx of [-0.9, 0.9]) {
    const skid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 3.8, 10)), darkMetal);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, 0.06, -0.25);
    group.add(skid);
    for (const sz of [-1.15, 0.75]) {
      const strut = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8)), darkMetal);
      strut.position.set(sx * 0.8, 0.46, sz);
      strut.rotation.z = sx * -0.32;
      group.add(strut);
    }
  }

  // 4-blade main rotor + tail rotor
  const mainRotor = new THREE.Group();
  mainRotor.position.set(...HELI_COMPARTMENTS.mainRotorCenter);
  mainRotor.add(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.24, 0.34, 14)), darkMetal));
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.6, 0.035, 0.22)), darkMetal);
    blade.position.set(2.35, 0.08, 0);
    const holder = new THREE.Group();
    holder.rotation.y = (b * Math.PI) / 2;
    holder.add(blade);
    mainRotor.add(holder);
  }
  group.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(...HELI_COMPARTMENTS.tailRotorCenter);
  tailRotor.add(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 1.5, 0.12)), darkMetal),
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.12, 1.5)), darkMetal)
  );
  group.add(tailRotor);

  const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 10, 8)), lightMat);
  beacon.position.set(...HELI_COMPARTMENTS.beaconLocal);
  group.add(beacon);

  return { group, mainRotor, tailRotor, lightMat, pilotSeat };
}