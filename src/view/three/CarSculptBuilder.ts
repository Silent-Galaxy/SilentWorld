import * as THREE from 'three';
import { getVehicleCompartments } from '../../model/entities/vehicle/VehicleCompartments.ts';
import type { CarPresetId, CarSpec } from '../../model/entities/vehicle/VehicleTypes.ts';
import { boxPart, buildLowerBodyGeo, buildSteerGeo, getSharedWheelGeos, type SharedWheelGeos } from './CarPartGeos.ts';
import { mergeNormalizedGeos } from './DisposableGroup.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

export { getSharedWheelGeos, type SharedWheelGeos };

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

export interface SculptedCarParts {
  readonly body: THREE.Group;
  readonly steeringWheel: THREE.Group;
  readonly driverDoor: THREE.Group;
  readonly driverSeat: THREE.Object3D;
}

const PRESET_CACHE = new Map<CarPresetId, MergedCarPresetGeos>();

export function getCarPresetGeos(spec: CarSpec): MergedCarPresetGeos {
  const hit = PRESET_CACHE.get(spec.presetId);
  if (hit) return hit;

  const comp = getVehicleCompartments(spec);
  const isPickup = spec.style === 'pickup';
  const lowerW = spec.width * 0.78;
  const cabW = spec.width * 0.74;
  const roofH = comp.chassis.maxY;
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
  const seatZ = comp.driverSeatLocal[2];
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
  const doorPos = new THREE.Vector3(...comp.doorLocal);
  const doorPaintParts = [boxPart(0.055, 0.46, doorLen, 0, 0.02, doorLen * 0.5)];
  const doorTrimParts = [
    boxPart(0.03, 0.035, 0.14, -0.032, 0.14, doorLen * 0.78),
    boxPart(0.16, 0.08, 0.1, -0.07, 0.32, 0.1)
  ];

  const paintGeo = mergeNormalizedGeos(paintParts);
  const trimGeo = mergeNormalizedGeos(trimParts);
  const doorPaintGeo = mergeNormalizedGeos(doorPaintParts);
  const doorTrimGeo = mergeNormalizedGeos(doorTrimParts);
  const hl = comp.headlightL;
  const hr = comp.headlightR;
  const tl = comp.taillightL;
  const tr = comp.taillightR;

  const bundle: MergedCarPresetGeos = {
    paintGeo,
    trimGeo,
    interiorGeo: mergeNormalizedGeos(interiorParts),
    glassGeo: mergeNormalizedGeos([ws, rg]),
    doorPaintGeo,
    doorTrimGeo,
    fullPaintGeo: mergeNormalizedGeos([paintGeo.clone(), doorPaintGeo.clone().translate(doorPos.x, doorPos.y, doorPos.z)]),
    fullTrimGeo: mergeNormalizedGeos([trimGeo.clone(), doorTrimGeo.clone().translate(doorPos.x, doorPos.y, doorPos.z)]),
    steerGeo: buildSteerGeo(),
    steerPos: new THREE.Vector3(...comp.steerLocal),
    steerRotX: comp.steerRotX,
    headGeo: mergeNormalizedGeos([
      boxPart(hl.size[0], hl.size[1], hl.size[2], hl.center[0], hl.center[1], hl.center[2]),
      boxPart(hr.size[0], hr.size[1], hr.size[2], hr.center[0], hr.center[1], hr.center[2])
    ]),
    tailGeo: mergeNormalizedGeos([
      boxPart(tl.size[0], tl.size[1], tl.size[2], tl.center[0], tl.center[1], tl.center[2]),
      boxPart(tr.size[0], tr.size[1], tr.size[2], tr.center[0], tr.center[1], tr.center[2])
    ]),
    driverSeatPos: new THREE.Vector3(...comp.driverSeatLocal),
    doorPos
  };
  PRESET_CACHE.set(spec.presetId, bundle);
  return bundle;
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