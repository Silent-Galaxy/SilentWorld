import * as THREE from 'three';
import type { CarSpec } from '../../model/entities/vehicle/VehicleTypes.ts';
import { mergeNormalizedGeos } from './DisposableGroup.ts';

export interface SharedWheelGeos {
  readonly tireGeo: THREE.BufferGeometry;
  readonly rimGeo: THREE.BufferGeometry;
}

let cachedWheelGeos: SharedWheelGeos | null = null;

export function boxPart(
  w: number, h: number, d: number,
  x: number, y: number, z: number,
  rx = 0, ry = 0
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

export function buildLowerBodyGeo(spec: CarSpec): THREE.BufferGeometry {
  const hl = spec.length * 0.49;
  const s = new THREE.Shape();
  s.moveTo(-hl, 0.24);
  s.lineTo(hl, 0.24);
  s.lineTo(hl, 0.58);
  s.lineTo(hl * 0.86, 0.72);
  s.lineTo(hl * 0.34, 0.76);
  s.lineTo(-hl * 0.58, 0.76);
  s.lineTo(-hl, spec.style === 'pickup' ? 0.86 : 0.72);
  s.closePath();
  const lowerW = spec.width * 0.78;
  const g = new THREE.ExtrudeGeometry(s, {
    depth: lowerW, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04, bevelSegments: 3
  });
  g.translate(0, 0, -lowerW * 0.5);
  g.rotateY(Math.PI / 2);
  return g;
}

export function buildSteerGeo(): THREE.BufferGeometry {
  const col = new THREE.CylinderGeometry(0.024, 0.028, 0.18, 8);
  col.rotateX(Math.PI / 2);
  col.translate(0, 0, -0.09);
  const rim = new THREE.TorusGeometry(0.155, 0.018, 8, 20);
  const hub = new THREE.CylinderGeometry(0.04, 0.04, 0.03, 10);
  hub.rotateX(Math.PI / 2);
  return mergeNormalizedGeos([col, rim, boxPart(0.28, 0.024, 0.018, 0, 0, 0), hub]);
}

export function getSharedWheelGeos(): SharedWheelGeos {
  if (cachedWheelGeos) return cachedWheelGeos;
  const tire = new THREE.CylinderGeometry(0.34, 0.34, 0.23, 20);
  tire.rotateZ(Math.PI / 2);
  const parts: THREE.BufferGeometry[] = [tire];
  for (let i = 0; i < 3; i++) parts.push(boxPart(0.25, 0.38, 0.045, 0, 0, 0, (i * Math.PI) / 3));
  const rim = new THREE.CylinderGeometry(0.22, 0.22, 0.24, 14);
  rim.rotateZ(Math.PI / 2);
  cachedWheelGeos = { tireGeo: mergeNormalizedGeos(parts), rimGeo: mergeNormalizedGeos([rim]) };
  return cachedWheelGeos;
}