import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = BufferGeometryUtils.mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged ?? new THREE.BoxGeometry(1, 1, 1);
}

function hashRock3(x: number, y: number, z: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453;
  return n - Math.floor(n);
}

function buildCraggyRockGeo(rx: number, ry: number, rz: number, seed: number, tileM = 1.6): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, 1);
  const g = base.toNonIndexed();
  base.dispose();
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    let px = pos.getX(i);
    let py = pos.getY(i);
    let pz = pos.getZ(i);
    const qx = Math.round(px * 100);
    const qy = Math.round(py * 100);
    const qz = Math.round(pz * 100);
    const n1 = hashRock3(qx, qy, qz, seed);
    const n2 = hashRock3(Math.round(px * 45), Math.round(py * 45), Math.round(pz * 45), seed + 7);
    const crag = 0.76 + n1 * 0.28 + (n2 > 0.65 ? 0.14 : 0);
    px *= crag * rx;
    pz *= crag * rz;
    py = py < 0 ? py * 0.42 * ry : py * (0.82 + n1 * 0.34) * ry;
    pos.setXYZ(i, px, py, pz);
    if (uv) uv.setXY(i, (px + pz * 0.7) / tileM, (py + pz * 0.35) / tileM);
  }
  pos.needsUpdate = true;
  if (uv) uv.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

export function pushNaturalBoulderCluster(
  arr: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  scale: number,
  seed: number
): void {
  const main = buildCraggyRockGeo(scale * 1.12, scale * 0.68, scale * 0.96, seed);
  main.rotateY(seed * 0.42);
  main.translate(x, y + scale * 0.24, z);

  const shoulder = buildCraggyRockGeo(scale * 0.64, scale * 0.46, scale * 0.6, seed + 13);
  shoulder.rotateY(seed * 1.1 + 0.9);
  shoulder.translate(x + scale * 0.52, y + scale * 0.15, z - scale * 0.32);

  const pebble = buildCraggyRockGeo(scale * 0.42, scale * 0.3, scale * 0.4, seed + 29);
  pebble.rotateY(seed * 2.1);
  pebble.translate(x - scale * 0.48, y + scale * 0.1, z + scale * 0.36);

  arr.push(main, shoulder, pebble);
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