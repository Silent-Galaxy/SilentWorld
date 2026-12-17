import * as THREE from 'three';

type GeoTracker = <T extends THREE.BufferGeometry>(g: T) => T;

export function buildHorseNeckAndHead(
  coatMat: THREE.Material,
  darkHairMat: THREE.Material,
  saddleMat: THREE.Material,
  silverMat: THREE.Material,
  blazeMat: THREE.Material,
  trackGeo: GeoTracker
): { neck: THREE.Group; leftBit: THREE.Object3D; rightBit: THREE.Object3D } {
  const neck = new THREE.Group();
  neck.position.set(0, 0.18, 0.62);

  const neckMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.15, 0.28, 0.88, 12)), coatMat);
  neckMesh.position.set(0, 0.32, 0.18);
  neckMesh.rotation.x = 0.56;
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const tuft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.2, 0.16)), darkHairMat);
    tuft.position.set(0, 0.16 + t * 0.44, -0.02 + t * 0.28);
    tuft.rotation.x = 0.56;
    neck.add(tuft);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.68, 0.42);
  const cranium = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.165, 12, 10)), coatMat);
  cranium.castShadow = true;
  const snout = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.082, 0.145, 0.48, 12)), coatMat);
  snout.position.set(0, -0.12, 0.2);
  snout.rotation.x = 1.98;
  snout.castShadow = true;
  const blaze = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.03, 0.28)), blazeMat);
  blaze.position.set(0, -0.02, 0.16);
  blaze.rotation.x = 0.42;
  const bridle = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.115, 0.014, 6, 14)), saddleMat);
  bridle.position.set(0, -0.17, 0.31);
  bridle.rotation.x = 0.42;
  head.add(cranium, snout, blaze, bridle);

  const leftBit = new THREE.Object3D();
  leftBit.name = 'socket_bit_l';
  leftBit.position.set(0.115, -0.17, 0.31);
  const rightBit = new THREE.Object3D();
  rightBit.name = 'socket_bit_r';
  rightBit.position.set(-0.115, -0.17, 0.31);
  const bitRingGeo = trackGeo(new THREE.TorusGeometry(0.022, 0.006, 6, 10));
  const lBitRing = new THREE.Mesh(bitRingGeo, silverMat);
  lBitRing.rotation.y = Math.PI / 2;
  const rBitRing = new THREE.Mesh(bitRingGeo, silverMat);
  rBitRing.rotation.y = Math.PI / 2;
  leftBit.add(lBitRing);
  rightBit.add(rBitRing);
  head.add(leftBit, rightBit);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.042, 0.16, 6)), coatMat);
    ear.position.set(sx * 0.09, 0.17, -0.03);
    ear.rotation.x = 0.24;
    const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.026, 8, 8)), darkHairMat);
    eye.position.set(sx * 0.12, 0.03, 0.1);
    head.add(ear, eye);
  }
  neck.add(head);
  return { neck, leftBit, rightBit };
}
