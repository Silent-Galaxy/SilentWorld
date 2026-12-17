import * as THREE from 'three';
import type { CarPresetId, CarSpec } from '../../model/entities/vehicle/VehicleTypes.ts';
import { mergeNormalizedGeos } from './DisposableGroup.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

export interface MergedCarPresetGeos {
  readonly paintGeo: THREE.BufferGeometry;
  readonly trimGeo: THREE.BufferGeometry;
  readonly interiorGeo: THREE.BufferGeometry;
  readonly glassGeo: THREE.BufferGeometry;
  readonly doorPaintGeo: THREE.BufferGeometry;
  readonly doorTrimGeo: THREE.BufferGeometry;
  readonly fullPaintGeo: THREE.BufferGeometry;
  readonly fullTrimGeo: THREE.BufferGeometry;
  readonly steerGeo: THREE.BufferGeometry;
  readonly steerPos: THREE.Vector3;
  readonly steerRotX: number;
  readonly headGeo: THREE.BufferGeometry;
  readonly tailGeo: THREE.BufferGeometry;
  readonly driverSeatPos: THREE.Vector3;
  readonly doorPos: THREE.Vector3;
}

export interface SharedWheelGeos {
  readonly tireGeo: THREE.BufferGeometry;
  readonly rimGeo: THREE.BufferGeometry;
}

export interface SculptedCarParts {
  readonly body: THREE.Group;
  readonly steeringWheel: THREE.Group;
  readonly driverDoor: THREE.Group;
  readonly driverSeat: THREE.Object3D;
}

const PRESET_CACHE = new Map<CarPresetId, MergedCarPresetGeos>();
let cachedWheelGeos: SharedWheelGeos | null = null;

function boxPart(w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

function buildLowerBodyGeo(spec: CarSpec): THREE.BufferGeometry {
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

export function getCarPresetGeos(spec: CarSpec): MergedCarPresetGeos {
  const hit = PRESET_CACHE.get(spec.presetId);
  if (hit) return hit;

  const isPickup = spec.style === 'pickup';
  const lowerW = spec.width * 0.78;
  const cabW = spec.width * 0.74;
  const roofH = isPickup ? 1.56 : 1.42;
  const roofFrontZ = isPickup ? -spec.length * 0.14 : -spec.length * 0.1;
  const roofRearZ = isPickup ? spec.length * 0.04 : spec.length * 0.26;
  const aBottomZ = isPickup ? -spec.length * 0.22 : -spec.length * 0.24;
  const cBottomZ = isPickup ? spec.length * 0.06 : spec.length * 0.36;

  const paintParts: THREE.BufferGeometry[] = [
    buildLowerBodyGeo(spec),
    boxPart(cabW, 0.06, roofRearZ - roofFrontZ, 0, roofH, (roofFrontZ + roofRearZ) * 0.5)
  ];
  for (const sx of [-1, 1]) {
    const px = sx * (cabW * 0.47);
    paintParts.push(
      boxPart(0.055, roofH - 0.74, 0.065, px, (0.76 + roofH) * 0.5, (aBottomZ + roofFrontZ) * 0.5, Math.atan2(aBottomZ - roofFrontZ, roofH - 0.76)),
      boxPart(0.055, roofH - 0.74, 0.065, px, (0.76 + roofH) * 0.5, (cBottomZ + roofRearZ) * 0.5, Math.atan2(cBottomZ - roofRearZ, roofH - 0.76))
    );
  }

  const interiorParts: THREE.BufferGeometry[] = [boxPart(cabW * 0.94, 0.22, 0.28, 0, 0.76, aBottomZ + 0.14)];
  const seatZ = isPickup ? -0.04 : 0.06;
  for (const sx of [-1, 1]) {
    interiorParts.push(
      boxPart(0.42, 0.09, 0.44, sx * spec.width * 0.19, 0.48, seatZ),
      boxPart(0.4, 0.5, 0.1, sx * spec.width * 0.19, 0.75, seatZ + 0.18, 0.18)
    );
  }

  const wsLen = Math.hypot(roofFrontZ - aBottomZ, roofH - 0.76);
  const rgLen = Math.hypot(cBottomZ - roofRearZ, roofH - 0.76);
  const ws = new THREE.PlaneGeometry(cabW * 0.9, wsLen);
  ws.rotateX(-Math.atan2(roofFrontZ - aBottomZ, roofH - 0.76));
  ws.translate(0, (0.76 + roofH) * 0.5, (aBottomZ + roofFrontZ) * 0.5);
  const rg = new THREE.PlaneGeometry(cabW * 0.88, rgLen);
  rg.rotateY(Math.PI);
  rg.rotateX(Math.atan2(cBottomZ - roofRearZ, roofH - 0.76));
  rg.translate(0, (0.76 + roofH) * 0.5, (cBottomZ + roofRearZ) * 0.5);

  const trimParts: THREE.BufferGeometry[] = [
    boxPart(lowerW * 0.56, 0.18, 0.06, 0, 0.46, -spec.length * 0.51),
    boxPart(spec.width * 0.95, 0.13, 0.14, 0, 0.3, -spec.length * 0.51),
    boxPart(spec.width * 0.95, 0.13, 0.14, 0, 0.3, spec.length * 0.51),
    boxPart(0.46, 0.11, 0.03, 0, 0.43, spec.length * 0.52),
    boxPart(0.16, 0.08, 0.1, lowerW * 0.54, 0.84, -spec.length * 0.16)
  ];

  const doorLen = Math.max(0.82, cBottomZ - aBottomZ - 0.12) * 0.52;
  const doorPos = new THREE.Vector3(-lowerW * 0.51, 0.52, aBottomZ);
  const doorPaintParts = [boxPart(0.055, 0.46, doorLen, 0, 0.02, doorLen * 0.5)];
  const doorTrimParts = [
    boxPart(0.03, 0.035, 0.14, -0.032, 0.14, doorLen * 0.78),
    boxPart(0.16, 0.08, 0.1, -0.07, 0.32, 0.1)
  ];

  const col = new THREE.CylinderGeometry(0.024, 0.028, 0.18, 8);
  col.rotateX(Math.PI / 2);
  col.translate(0, 0, -0.09);
  const rim = new THREE.TorusGeometry(0.155, 0.018, 8, 20);
  const hub = new THREE.CylinderGeometry(0.04, 0.04, 0.03, 10);
  hub.rotateX(Math.PI / 2);
  const steerGeo = mergeNormalizedGeos([col, rim, boxPart(0.28, 0.024, 0.018, 0, 0, 0), hub]);

  const paintGeo = mergeNormalizedGeos(paintParts);
  const trimGeo = mergeNormalizedGeos(trimParts);
  const doorPaintGeo = mergeNormalizedGeos(doorPaintParts);
  const doorTrimGeo = mergeNormalizedGeos(doorTrimParts);
  const bundle: MergedCarPresetGeos = {
    paintGeo,
    trimGeo,
    interiorGeo: mergeNormalizedGeos(interiorParts),
    glassGeo: mergeNormalizedGeos([ws, rg]),
    doorPaintGeo,
    doorTrimGeo,
    fullPaintGeo: mergeNormalizedGeos([paintGeo.clone(), doorPaintGeo.clone().translate(doorPos.x, doorPos.y, doorPos.z)]),
    fullTrimGeo: mergeNormalizedGeos([trimGeo.clone(), doorTrimGeo.clone().translate(doorPos.x, doorPos.y, doorPos.z)]),
    steerGeo,
    steerPos: new THREE.Vector3(-spec.width * 0.19, 0.86, aBottomZ + 0.34),
    steerRotX: 0.42,
    headGeo: mergeNormalizedGeos([
      boxPart(0.32, 0.12, 0.08, -spec.width * 0.32, 0.54, -spec.length * 0.51),
      boxPart(0.32, 0.12, 0.08, spec.width * 0.32, 0.54, -spec.length * 0.51)
    ]),
    tailGeo: mergeNormalizedGeos([
      boxPart(0.32, 0.12, 0.08, -spec.width * 0.32, 0.54, spec.length * 0.51),
      boxPart(0.32, 0.12, 0.08, spec.width * 0.32, 0.54, spec.length * 0.51)
    ]),
    driverSeatPos: new THREE.Vector3(-spec.width * 0.19, 0.53, seatZ),
    doorPos
  };
  PRESET_CACHE.set(spec.presetId, bundle);
  return bundle;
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

export function buildSculptedCarBody(spec: CarSpec, trackMat: <T extends THREE.Material>(m: T) => T): SculptedCarParts {
  const g = getCarPresetGeos(spec);
  const body = new THREE.Group();
  const paintMat = trackMat(new THREE.MeshPhysicalMaterial({ color: spec.bodyColor, roughness: 0.2, metalness: 0.38, clearcoat: 1.0, clearcoatRoughness: 0.08 }));
  const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.45, metalness: 0.5 }));
  const interiorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.88, metalness: 0.0 }));
  const glassMat = trackMat(new THREE.MeshPhysicalMaterial({ color: 0x12263d, roughness: 0.06, metalness: 0.0, clearcoat: 1.0, transparent: true, opacity: 0.26, depthWrite: false }));

  const paintMesh = new THREE.Mesh(g.paintGeo, paintMat);
  paintMesh.castShadow = true;
  paintMesh.receiveShadow = true;
  const trimMesh = new THREE.Mesh(g.trimGeo, trimMat);
  trimMesh.receiveShadow = true;
  const driverSeat = new THREE.Object3D();
  driverSeat.name = 'socket_driver_seat';
  driverSeat.position.copy(g.driverSeatPos);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.copy(g.steerPos);
  steeringWheel.rotation.x = g.steerRotX;
  steeringWheel.add(new THREE.Mesh(g.steerGeo, interiorMat));

  const driverDoor = new THREE.Group();
  driverDoor.position.copy(g.doorPos);
  const doorPaint = new THREE.Mesh(g.doorPaintGeo, paintMat);
  doorPaint.castShadow = true;
  driverDoor.add(doorPaint, new THREE.Mesh(g.doorTrimGeo, trimMat));

  body.add(paintMesh, trimMesh, new THREE.Mesh(g.interiorGeo, interiorMat), new THREE.Mesh(g.glassGeo, glassMat), driverSeat, steeringWheel, driverDoor);
  return { body, steeringWheel, driverDoor, driverSeat };
}

export function createAlloyWheelMesh(trackMat: <T extends THREE.Material>(m: T) => T): THREE.Group {
  const wg = getSharedWheelGeos();
  const wheel = new THREE.Group();
  const tireMat = trackMat(applyWorldCurvature(new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.9 })));
  const rimMat = trackMat(applyWorldCurvature(new THREE.MeshStandardMaterial({ color: 0xdbe3ec, metalness: 0.9, roughness: 0.18 })));
  const tire = new THREE.Mesh(wg.tireGeo, tireMat);
  tire.castShadow = true;
  wheel.add(tire, new THREE.Mesh(wg.rimGeo, rimMat));
  return wheel;
}