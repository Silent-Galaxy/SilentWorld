import * as THREE from 'three';
import type { MountSocketRefs } from './RigSockets.ts';
import { buildHorseNeckAndHead } from './HorseHeadBuilder.ts';

export interface HorseLegRig {
  readonly upper: THREE.Group;
  readonly lower: THREE.Group;
}

export interface HorseRig {
  readonly group: THREE.Group;
  readonly torso: THREE.Group;
  readonly neck: THREE.Group;
  readonly tail: THREE.Group;
  readonly frontLeft: HorseLegRig;
  readonly frontRight: HorseLegRig;
  readonly backLeft: HorseLegRig;
  readonly backRight: HorseLegRig;
  readonly leftBit: THREE.Object3D;
  readonly rightBit: THREE.Object3D;
  readonly sockets: MountSocketRefs;
}

function buildLeg(
  x: number,
  y: number,
  z: number,
  isHind: boolean,
  coatMat: THREE.Material,
  hoofMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): HorseLegRig {
  const upper = new THREE.Group();
  upper.position.set(x, y, z);

  const upperLen = isHind ? 0.56 : 0.54;
  const upperGeo = trackGeo(new THREE.CylinderGeometry(isHind ? 0.125 : 0.095, 0.068, upperLen, 10));
  const upperMesh = new THREE.Mesh(upperGeo, coatMat);
  upperMesh.position.y = -upperLen * 0.5;
  upperMesh.castShadow = true;
  upper.add(upperMesh);

  const lower = new THREE.Group();
  lower.position.set(0, -upperLen, 0);
  const shinMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.048, 0.48, 10)), coatMat);
  shinMesh.position.y = -0.24;
  shinMesh.castShadow = true;
  const hoofMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.056, 0.072, 0.1, 10)), hoofMat);
  hoofMesh.position.set(0, -0.49, 0.01);
  hoofMesh.castShadow = true;
  lower.add(shinMesh, hoofMesh);
  upper.add(lower);

  return { upper, lower };
}

export function buildSculptedHorse(
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): HorseRig {
  const group = new THREE.Group();
  // Dielectric horsehair PBR: metalness=0, clearcoat=0, soft coat sheen.
  const coatMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0x6b361c, roughness: 0.74, metalness: 0.0, sheen: 0.58, sheenRoughness: 0.68, sheenColor: new THREE.Color(0x9e5c36)
  }));
  const darkHairMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.9, metalness: 0.0 }));
  const saddleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b1f10, roughness: 0.58, metalness: 0.0 }));
  const silverMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd2db, metalness: 0.9, roughness: 0.24 }));
  const blazeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.76, metalness: 0.0 }));

  const torso = new THREE.Group();
  torso.position.set(0, 1.18, 0);
  group.add(torso);

  const barrelGeo = trackGeo(new THREE.CapsuleGeometry(0.32, 0.96, 8, 16));
  barrelGeo.rotateX(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, coatMat);
  barrel.castShadow = true;
  barrel.receiveShadow = true;

  const chestGeo = trackGeo(new THREE.SphereGeometry(0.34, 14, 12));
  chestGeo.scale(0.96, 1.05, 1.05);
  const chest = new THREE.Mesh(chestGeo, coatMat);
  chest.position.set(0, 0.02, 0.56);
  chest.castShadow = true;

  const rumpGeo = trackGeo(new THREE.SphereGeometry(0.35, 14, 12));
  rumpGeo.scale(0.98, 1.06, 1.05);
  const rump = new THREE.Mesh(rumpGeo, coatMat);
  rump.position.set(0, 0.03, -0.56);
  rump.castShadow = true;

  const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.06, 0.7)), blazeMat);
  pad.position.set(0, 0.3, 0.04);
  const saddle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 0.1, 0.54)), saddleMat);
  saddle.position.set(0, 0.35, 0.02);
  saddle.castShadow = true;
  const cantle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, 0.12, 0.12)), saddleMat);
  cantle.position.set(0, 0.42, -0.2);
  torso.add(barrel, chest, rump, pad, saddle, cantle);

  const stirrupPegs: THREE.Object3D[] = [];
  for (const sx of [0.35, -0.35]) {
    const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.4, 0.05)), saddleMat);
    strap.position.set(sx, 0.12, 0.08);
    const stirrup = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.06, 0.015, 6, 12)), silverMat);
    stirrup.position.set(sx, -0.1, 0.08);
    stirrup.rotation.y = Math.PI / 2;
    const peg = new THREE.Object3D();
    peg.position.set(sx, -0.1, 0.08);
    torso.add(strap, stirrup, peg);
    stirrupPegs.push(peg);
  }

  const seatSocket = new THREE.Object3D();
  seatSocket.name = 'socket_seat';
  seatSocket.position.set(0, 0.41, 0.04);
  const leftGrip = new THREE.Object3D();
  leftGrip.name = 'socket_rein_grip_l';
  leftGrip.position.set(0.14, 0.62, 0.34);
  const rightGrip = new THREE.Object3D();
  rightGrip.name = 'socket_rein_grip_r';
  rightGrip.position.set(-0.14, 0.62, 0.34);
  torso.add(seatSocket, leftGrip, rightGrip);

  const { neck, leftBit, rightBit } = buildHorseNeckAndHead(coatMat, darkHairMat, saddleMat, silverMat, blazeMat, trackGeo);

  const tail = new THREE.Group();
  tail.position.set(0, 0.18, -0.82);
  const tailGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.85, 10));
  tailGeo.rotateX(Math.PI);
  const tailMesh = new THREE.Mesh(tailGeo, darkHairMat);
  tailMesh.position.set(0, -0.38, -0.08);
  tailMesh.rotation.x = 0.28;
  tailMesh.castShadow = true;
  tail.add(tailMesh);
  torso.add(tail);

  const frontLeft = buildLeg(0.21, -0.1, 0.58, false, coatMat, darkHairMat, trackGeo);
  const frontRight = buildLeg(-0.21, -0.1, 0.58, false, coatMat, darkHairMat, trackGeo);
  const backLeft = buildLeg(0.22, -0.08, -0.58, true, coatMat, darkHairMat, trackGeo);
  const backRight = buildLeg(-0.22, -0.08, -0.58, true, coatMat, darkHairMat, trackGeo);
  torso.add(frontLeft.upper, frontRight.upper, backLeft.upper, backRight.upper);

  const sockets: MountSocketRefs = {
    seat: seatSocket,
    barrelHalfWidth: 0.34,
    leftFootPeg: stirrupPegs[0],
    rightFootPeg: stirrupPegs[1],
    leftGrip,
    rightGrip
  };
  return { group, torso, neck, tail, frontLeft, frontRight, backLeft, backRight, leftBit, rightBit, sockets };
}