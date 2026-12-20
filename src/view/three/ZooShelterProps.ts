import * as THREE from 'three';
import { ZOO_SHELTERS, zooGroundHeight, type ZooShelterDef } from '../../model/world/data/ZooLayout.ts';
import { pushTiledBox } from './DisposableGroup.ts';

function pushRoofSlope(
  arr: THREE.BufferGeometry[],
  w: number, d: number, cx: number, y: number, cz: number,
  rx: number, rz: number
): void {
  pushTiledBox(arr, w, 0.14, d, cx, y, cz, 1.8, rx, 0, rz);
}

function buildGroundShelter(
  s: ZooShelterDef,
  woodParts: THREE.BufferGeometry[],
  stoneParts: THREE.BufferGeometry[],
  darkParts: THREE.BufferGeometry[]
): void {
  const gy = zooGroundHeight(s.cx, s.cz);
  const wallMatParts = s.style === 'stone_den' ? stoneParts : woodParts;
  const hw = s.w * 0.5;
  const hd = s.d * 0.5;
  const t = 0.22;

  pushTiledBox(wallMatParts, s.w, 0.08, s.d, s.cx, gy + 0.04, s.cz, 1.6);

  if (s.facing === 'e') {
    pushTiledBox(wallMatParts, t, s.h, s.d, s.cx - hw + t * 0.5, gy + s.h * 0.5, s.cz, 1.5);
    pushTiledBox(wallMatParts, s.w, s.h, t, s.cx, gy + s.h * 0.5, s.cz - hd + t * 0.5, 1.5);
    pushTiledBox(wallMatParts, s.w, s.h, t, s.cx, gy + s.h * 0.5, s.cz + hd - t * 0.5, 1.5);
    pushTiledBox(darkParts, 0.06, s.h - 0.18, s.d - t * 2.2, s.cx - hw + t + 0.04, gy + s.h * 0.5, s.cz, 1.0);
    pushTiledBox(woodParts, 0.18, s.h + 0.08, 0.18, s.cx + hw - 0.1, gy + s.h * 0.5, s.cz - hd + 0.1, 1.2);
    pushTiledBox(woodParts, 0.18, s.h + 0.08, 0.18, s.cx + hw - 0.1, gy + s.h * 0.5, s.cz + hd - 0.1, 1.2);
    pushRoofSlope(woodParts, s.w + 0.42, s.d * 0.58 + 0.26, s.cx, gy + s.h + 0.24, s.cz - s.d * 0.25, 0.28, 0);
    pushRoofSlope(woodParts, s.w + 0.42, s.d * 0.58 + 0.26, s.cx, gy + s.h + 0.24, s.cz + s.d * 0.25, -0.28, 0);
    return;
  }

  pushTiledBox(wallMatParts, s.w, s.h, t, s.cx, gy + s.h * 0.5, s.cz - hd + t * 0.5, 1.5);
  pushTiledBox(wallMatParts, t, s.h, s.d, s.cx - hw + t * 0.5, gy + s.h * 0.5, s.cz, 1.5);
  pushTiledBox(wallMatParts, t, s.h, s.d, s.cx + hw - t * 0.5, gy + s.h * 0.5, s.cz, 1.5);
  pushTiledBox(darkParts, s.w - t * 2.2, s.h - 0.18, 0.06, s.cx, gy + s.h * 0.5, s.cz - hd + t + 0.04, 1.0);
  pushTiledBox(woodParts, 0.18, s.h + 0.08, 0.18, s.cx - hw + 0.1, gy + s.h * 0.5, s.cz + hd - 0.1, 1.2);
  pushTiledBox(woodParts, 0.18, s.h + 0.08, 0.18, s.cx + hw - 0.1, gy + s.h * 0.5, s.cz + hd - 0.1, 1.2);

  if (s.style === 'stone_den') {
    pushTiledBox(stoneParts, s.w + 0.28, 0.26, s.d + 0.34, s.cx, gy + s.h + 0.1, s.cz + 0.06, 1.8);
    pushTiledBox(woodParts, s.w + 0.14, 0.14, 0.24, s.cx, gy + s.h - 0.04, s.cz + hd, 1.5);
  } else {
    pushRoofSlope(woodParts, s.w * 0.58 + 0.28, s.d + 0.42, s.cx - s.w * 0.25, gy + s.h + 0.24, s.cz, 0, 0.28);
    pushRoofSlope(woodParts, s.w * 0.58 + 0.28, s.d + 0.42, s.cx + s.w * 0.25, gy + s.h + 0.24, s.cz, 0, -0.28);
  }
}

function buildAviaryHouse(
  s: ZooShelterDef,
  woodParts: THREE.BufferGeometry[],
  darkParts: THREE.BufferGeometry[]
): void {
  const hw = s.w * 0.5;
  const hd = s.d * 0.5;
  const baseY = s.cy;
  const t = 0.14;

  pushTiledBox(woodParts, 0.26, baseY, 0.26, s.cx, baseY * 0.5, s.cz, 1.5);
  pushTiledBox(woodParts, s.w + 0.2, 0.12, s.d + 0.55, s.cx, baseY, s.cz + 0.18, 1.5);
  pushTiledBox(woodParts, s.w, s.h, t, s.cx, baseY + s.h * 0.5, s.cz - hd + t * 0.5, 1.4);
  pushTiledBox(woodParts, t, s.h, s.d, s.cx - hw + t * 0.5, baseY + s.h * 0.5, s.cz, 1.4);
  pushTiledBox(woodParts, t, s.h, s.d, s.cx + hw - t * 0.5, baseY + s.h * 0.5, s.cz, 1.4);
  pushTiledBox(darkParts, s.w - t * 2.2, s.h - 0.2, 0.06, s.cx, baseY + s.h * 0.5, s.cz - hd + t + 0.04, 1.0);
  pushTiledBox(woodParts, s.w + 0.25, 0.1, 0.14, s.cx, baseY + 0.16, s.cz + hd + 0.34, 1.2);
  pushRoofSlope(woodParts, s.w * 0.58 + 0.25, s.d + 0.65, s.cx - s.w * 0.25, baseY + s.h + 0.18, s.cz + 0.12, 0, 0.3);
  pushRoofSlope(woodParts, s.w * 0.58 + 0.25, s.d + 0.65, s.cx + s.w * 0.25, baseY + s.h + 0.18, s.cz + 0.12, 0, -0.3);
}

export function populateZooShelters(
  woodParts: THREE.BufferGeometry[],
  stoneParts: THREE.BufferGeometry[],
  darkParts: THREE.BufferGeometry[]
): void {
  for (const s of Object.values(ZOO_SHELTERS)) {
    if (s.style === 'aviary_house') buildAviaryHouse(s, woodParts, darkParts);
    else buildGroundShelter(s, woodParts, stoneParts, darkParts);
  }
}