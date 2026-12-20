import * as THREE from 'three';
import type { TexturePack } from './TextureLibrary.ts';

export interface HumanLimbRig {
  readonly upper: THREE.Group;
  readonly lower: THREE.Group;
  readonly end: THREE.Group;
}

export interface SculptedExplorerRig {
  readonly group: THREE.Group;
  readonly pelvis: THREE.Group;
  readonly torso: THREE.Group;
  readonly head: THREE.Group;
  readonly leftArm: HumanLimbRig;
  readonly rightArm: HumanLimbRig;
  readonly leftLeg: HumanLimbRig;
  readonly rightLeg: HumanLimbRig;
}

type MatTracker = <T extends THREE.Material>(m: T) => T;
type GeoTracker = <T extends THREE.BufferGeometry>(g: T) => T;

function shadowMesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function createArm(
  xOffset: number,
  jacketMat: THREE.Material,
  skinMat: THREE.Material,
  trackGeo: GeoTracker
): HumanLimbRig {
  const upper = new THREE.Group();
  upper.position.set(xOffset, 0.4, 0);

  const shoulder = shadowMesh(trackGeo(new THREE.SphereGeometry(0.06, 10, 8)), jacketMat);
  const sleeve = shadowMesh(trackGeo(new THREE.CylinderGeometry(0.056, 0.044, 0.27, 10)), jacketMat);
  sleeve.position.y = -0.135;
  upper.add(shoulder, sleeve);

  const lower = new THREE.Group();
  lower.position.set(0, -0.27, 0);
  const elbow = shadowMesh(trackGeo(new THREE.SphereGeometry(0.043, 8, 8)), skinMat);
  const forearm = shadowMesh(trackGeo(new THREE.CylinderGeometry(0.043, 0.033, 0.24, 10)), skinMat);
  forearm.position.y = -0.12;
  lower.add(elbow, forearm);

  const end = new THREE.Group();
  end.position.set(0, -0.24, 0);
  const palm = shadowMesh(trackGeo(new THREE.BoxGeometry(0.046, 0.088, 0.072)), skinMat);
  palm.position.set(0, -0.04, -0.01);
  end.add(palm);

  lower.add(end);
  upper.add(lower);
  return { upper, lower, end };
}

function createLeg(
  xOffset: number,
  pantsMat: THREE.Material,
  bootMat: THREE.Material,
  trackGeo: GeoTracker
): HumanLimbRig {
  const upper = new THREE.Group();
  upper.position.set(xOffset, 0, 0);

  const thigh = shadowMesh(trackGeo(new THREE.CylinderGeometry(0.086, 0.062, 0.4, 10)), pantsMat);
  thigh.position.y = -0.2;
  upper.add(thigh);

  const lower = new THREE.Group();
  lower.position.set(0, -0.4, 0);
  const knee = shadowMesh(trackGeo(new THREE.SphereGeometry(0.061, 10, 8)), pantsMat);
  const shin = shadowMesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.042, 0.4, 10)), pantsMat);
  shin.position.y = -0.2;
  lower.add(knee, shin);

  const end = new THREE.Group();
  end.position.set(0, -0.4, 0);
  const ankle = shadowMesh(trackGeo(new THREE.SphereGeometry(0.043, 8, 8)), bootMat);
  const heel = shadowMesh(trackGeo(new THREE.BoxGeometry(0.096, 0.076, 0.115)), bootMat);
  heel.position.set(0, -0.056, 0.014);
  const toeBox = shadowMesh(trackGeo(new THREE.BoxGeometry(0.102, 0.052, 0.155)), bootMat);
  toeBox.position.set(0, -0.068, -0.082);
  const sole = shadowMesh(trackGeo(new THREE.BoxGeometry(0.108, 0.016, 0.255)), bootMat);
  sole.position.set(0, -0.092, -0.036);
  end.add(ankle, heel, toeBox, sole);

  lower.add(end);
  upper.add(lower);
  return { upper, lower, end };
}

export function buildSculptedExplorer(
  trackMat: MatTracker,
  trackGeo: GeoTracker,
  textures?: TexturePack
): SculptedExplorerRig {
  // glTF 2.0 + Disney Principled PBR: dielectrics metalness=0, calibrated roughness, cloth/skin sheen + micro-maps.
  const clothMap = textures?.fleece.diff ?? textures?.clothWeave.diff;
  const clothNor = textures?.fleece.nor ?? textures?.clothWeave.nor;
  const clothScale = new THREE.Vector2(0.45, 0.45);
  const jacketMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0x3b5c7a, map: clothMap, normalMap: clothNor, normalScale: clothScale,
    roughness: 0.88, metalness: 0.0, sheen: 0.45, sheenRoughness: 0.85, sheenColor: new THREE.Color(0x6b8dab)
  }));
  const shirtMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0xd4cfc4, map: textures?.clothWeave.diff, normalMap: textures?.clothWeave.nor, normalScale: clothScale,
    roughness: 0.9, metalness: 0.0, sheen: 0.35, sheenRoughness: 0.9
  }));
  const pantsMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0x3f4c5e, map: textures?.denim.diff ?? clothMap, normalMap: textures?.denim.nor ?? clothNor, normalScale: clothScale,
    roughness: 0.9, metalness: 0.0, sheen: 0.25, sheenRoughness: 0.9
  }));
  const skinMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0xd29978, normalMap: textures?.skinNor, normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.56, metalness: 0.0, sheen: 0.24, sheenRoughness: 0.7, sheenColor: new THREE.Color(0xffb48e)
  }));
  const hairMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0x241b15, normalMap: textures?.furNor, normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.78, metalness: 0.0, sheen: 0.22, sheenRoughness: 0.65
  }));
  const bootMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x5c3c28, map: textures?.leather.diff, normalMap: textures?.leather.nor,
    normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.52, metalness: 0.0
  }));
  const packMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0x7c5a3c, map: textures?.denim.diff ?? clothMap, normalMap: textures?.denim.nor ?? clothNor, normalScale: clothScale,
    roughness: 0.88, metalness: 0.0, sheen: 0.3, sheenRoughness: 0.9
  }));
  const buckleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb8bec7, roughness: 0.28, metalness: 0.92 }));

  const group = new THREE.Group();
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.9, 0);
  group.add(pelvis);

  const hips = shadowMesh(trackGeo(new THREE.BoxGeometry(0.31, 0.15, 0.195)), pantsMat);
  hips.position.y = 0.04;
  const belt = shadowMesh(trackGeo(new THREE.BoxGeometry(0.32, 0.035, 0.205)), bootMat);
  belt.position.y = 0.095;
  const buckle = shadowMesh(trackGeo(new THREE.BoxGeometry(0.055, 0.04, 0.02)), buckleMat);
  buckle.position.set(0, 0.095, -0.105);
  pelvis.add(hips, belt, buckle);

  const torso = new THREE.Group();
  torso.position.set(0, 0.09, 0);
  pelvis.add(torso);

  const chest = shadowMesh(trackGeo(new THREE.CylinderGeometry(0.178, 0.142, 0.41, 12)), jacketMat);
  chest.scale.set(1.12, 1, 0.68);
  chest.position.y = 0.21;
  const collar = shadowMesh(trackGeo(new THREE.CylinderGeometry(0.082, 0.11, 0.07, 10)), shirtMat);
  collar.position.y = 0.415;
  const pack = shadowMesh(trackGeo(new THREE.BoxGeometry(0.23, 0.3, 0.095)), packMat);
  pack.position.set(0, 0.24, 0.145);
  torso.add(chest, collar, pack);

  const head = new THREE.Group();
  head.position.set(0, 0.44, 0);
  torso.add(head);

  const neck = shadowMesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10)), skinMat);
  neck.position.y = 0.03;
  const skull = shadowMesh(trackGeo(new THREE.SphereGeometry(0.115, 14, 12)), skinMat);
  skull.scale.set(0.88, 1.06, 0.96);
  skull.position.y = 0.185;
  const jaw = shadowMesh(trackGeo(new THREE.BoxGeometry(0.115, 0.085, 0.115)), skinMat);
  jaw.position.set(0, 0.125, -0.02);
  const nose = shadowMesh(trackGeo(new THREE.BoxGeometry(0.026, 0.045, 0.034)), skinMat);
  nose.position.set(0, 0.175, -0.108);
  const hair = shadowMesh(trackGeo(new THREE.SphereGeometry(0.122, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)), hairMat);
  hair.scale.set(0.92, 1.04, 1.02);
  hair.position.set(0, 0.2, 0.015);
  hair.rotation.x = 0.24;
  head.add(neck, skull, jaw, nose, hair);

  const leftArm = createArm(-0.225, jacketMat, skinMat, trackGeo);
  const rightArm = createArm(0.225, jacketMat, skinMat, trackGeo);
  torso.add(leftArm.upper, rightArm.upper);

  const leftLeg = createLeg(-0.096, pantsMat, bootMat, trackGeo);
  const rightLeg = createLeg(0.096, pantsMat, bootMat, trackGeo);
  pelvis.add(leftLeg.upper, rightLeg.upper);

  return { group, pelvis, torso, head, leftArm, rightArm, leftLeg, rightLeg };
}