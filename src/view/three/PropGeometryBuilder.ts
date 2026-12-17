import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = BufferGeometryUtils.mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged ?? new THREE.BoxGeometry(1, 1, 1);
}


export function buildLampPoleGeo(): THREE.BufferGeometry {
  const plinth = new THREE.CylinderGeometry(0.2, 0.27, 0.65, 8);
  plinth.translate(0, 0.325, 0);

  const shaft = new THREE.CylinderGeometry(0.075, 0.13, 5.05, 8);
  shaft.translate(0, 3.15, 0);

  const arm = new THREE.BoxGeometry(0.11, 0.11, 1.25);
  arm.rotateX(-0.18);
  arm.translate(0, 5.66, 0.56);

  const hood = new THREE.BoxGeometry(0.52, 0.12, 0.34);
  hood.translate(0, 5.75, 1.12);

  return mergeParts([plinth, shaft, arm, hood]);
}

export function buildLampBulbGeo(): THREE.BufferGeometry {
  const lens = new THREE.BoxGeometry(0.42, 0.06, 0.24);
  lens.translate(0, 5.66, 1.12);
  return lens;
}

export function buildLampHaloGeo(): THREE.BufferGeometry {
  const halo = new THREE.PlaneGeometry(11, 11);
  halo.rotateX(-Math.PI / 2);
  halo.translate(0, 0.04, 2.1);
  return halo;
}