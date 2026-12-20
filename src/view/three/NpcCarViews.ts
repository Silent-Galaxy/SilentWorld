import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { IRANIAN_CAR_PRESETS } from '../../model/entities/vehicle/IranianCarPresets.ts';
import type { CarPresetId } from '../../model/entities/vehicle/VehicleTypes.ts';
import type { NpcCarSnapshot } from '../../model/world/TrafficAndNpcModel.ts';
import { getCarPresetGeos, getSharedWheelGeos } from './CarSculptBuilder.ts';
import { DisposableGroup } from './DisposableGroup.ts';

interface NpcCarEntry {
  readonly group: THREE.Group;
  readonly paintMesh: THREE.Mesh;
  readonly interiorMesh: THREE.Mesh;
  readonly rimMeshes: THREE.Mesh[];
  readonly wheelPivots: THREE.Group[];
  readonly wheelMeshes: THREE.Object3D[];
  readonly steeringWheel: THREE.Mesh;
  readonly headMesh: THREE.Mesh;
  readonly tailMesh: THREE.Mesh;
  shadowOn: boolean;
}

export class NpcCarViews {
  public readonly group = new THREE.Group();
  private readonly entries = new Map<string, NpcCarEntry>();
  private readonly res = new DisposableGroup();
  private readonly paintMats = new Map<number, THREE.MeshStandardMaterial>();
  private readonly sharedTrimMat: THREE.MeshStandardMaterial;
  private readonly sharedInteriorMat: THREE.MeshStandardMaterial;
  private readonly sharedGlassMat: THREE.MeshStandardMaterial;
  private readonly sharedTireMat: THREE.MeshStandardMaterial;
  private readonly sharedRimMat: THREE.MeshStandardMaterial;
  private readonly headOnMat: THREE.MeshStandardMaterial;
  private readonly headOffMat: THREE.MeshStandardMaterial;
  private readonly tailBrakeMat: THREE.MeshStandardMaterial;
  private readonly tailOnMat: THREE.MeshStandardMaterial;
  private readonly tailOffMat: THREE.MeshStandardMaterial;
  private readonly cullSphere = new THREE.Sphere(new THREE.Vector3(), 3.2);
  private readonly isMobile = isMobileDevice();

  constructor(private readonly onAttachCsm?: (obj: THREE.Object3D) => void) {
    this.group.name = 'npc_traffic_cars';
    this.sharedTrimMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.35 }));
    this.sharedInteriorMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.88, metalness: 0.0 }));
    this.sharedGlassMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x12263d, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.3, depthWrite: false }));
    this.sharedTireMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.9 }));
    this.sharedRimMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xdbe3ec, metalness: 0.9, roughness: 0.18 }));
    this.headOnMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef08a, emissiveIntensity: 2.4 }));
    this.headOffMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef08a, emissiveIntensity: 0.08 }));
    this.tailBrakeMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 3.2 }));
    this.tailOnMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.9 }));
    this.tailOffMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.15 }));
  }

  private createEntry(presetId: CarPresetId, colorHex: number): NpcCarEntry {
    const spec = IRANIAN_CAR_PRESETS[presetId];
    const pg = getCarPresetGeos(spec);
    const wg = getSharedWheelGeos();
    let paintMat = this.paintMats.get(colorHex);
    if (!paintMat) {
      paintMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.22, metalness: 0.08, envMapIntensity: 1.25 }));
      this.paintMats.set(colorHex, paintMat);
    }

    const carGroup = new THREE.Group();
    carGroup.rotation.order = 'YXZ';
    const bodyPivot = new THREE.Group();
    bodyPivot.rotation.y = Math.PI;
    bodyPivot.position.y = -0.58;

    const paintMesh = new THREE.Mesh(pg.fullPaintGeo, paintMat);
    paintMesh.castShadow = true;
    paintMesh.receiveShadow = true;
    const steeringWheel = new THREE.Mesh(pg.steerGeo, this.sharedInteriorMat);
    steeringWheel.position.copy(pg.steerPos);
    steeringWheel.rotation.x = pg.steerRotX;
    const interiorMesh = new THREE.Mesh(pg.interiorGeo, this.sharedInteriorMat);
    const headMesh = new THREE.Mesh(pg.headGeo, this.headOffMat);
    const tailMesh = new THREE.Mesh(pg.tailGeo, this.tailOffMat);

    bodyPivot.add(paintMesh, new THREE.Mesh(pg.fullTrimGeo, this.sharedTrimMat), interiorMesh, new THREE.Mesh(pg.glassGeo, this.sharedGlassMat), steeringWheel, headMesh, tailMesh);
    carGroup.add(bodyPivot);

    const wheelPivots: THREE.Group[] = [];
    const wheelMeshes: THREE.Object3D[] = [];
    const rimMeshes: THREE.Mesh[] = [];
    const wx = spec.width * 0.44;
    const wz = spec.length * 0.31;
    for (const [x, z] of [[wx, wz], [-wx, wz], [wx, -wz], [-wx, -wz]] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(x, -0.24, z);
      const wheel = new THREE.Group();
      const rim = new THREE.Mesh(wg.rimGeo, this.sharedRimMat);
      wheel.add(new THREE.Mesh(wg.tireGeo, this.sharedTireMat), rim);
      pivot.add(wheel);
      carGroup.add(pivot);
      wheelPivots.push(pivot);
      wheelMeshes.push(wheel);
      rimMeshes.push(rim);
    }

    this.group.add(carGroup);
    this.onAttachCsm?.(carGroup);
    return { group: carGroup, paintMesh, interiorMesh, rimMeshes, wheelPivots, wheelMeshes, steeringWheel, headMesh, tailMesh, shadowOn: true };
  }

  public update(cars: readonly NpcCarSnapshot[], px: number, pz: number, frustum?: THREE.Frustum, budget = 1.0): void {
    const maxR = (this.isMobile ? 48 : 78) * (0.55 + 0.45 * budget);
    const maxRSq = maxR * maxR;
    for (const c of cars) {
      let entry = this.entries.get(c.id);
      if (!entry) {
        entry = this.createEntry(c.presetId, c.colorHex);
        this.entries.set(c.id, entry);
      }
      const dSq = (c.x - px) ** 2 + (c.z - pz) ** 2;
      const inRange = dSq <= maxRSq;
      const inView = !frustum || dSq <= 25 || frustum.intersectsSphere(this.cullSphere.set(this.cullSphere.center.set(c.x, c.y + 0.6, c.z), 3.2));
      entry.group.visible = inRange && inView;
      if (!entry.group.visible) continue;

      const showDetail = !this.isMobile && budget >= 0.6 && dSq <= 784;
      entry.steeringWheel.visible = showDetail;
      entry.interiorMesh.visible = showDetail;
      for (let i = 0; i < entry.rimMeshes.length; i++) entry.rimMeshes[i].visible = showDetail || (this.isMobile && dSq <= 324);
      const wantShadow = !this.isMobile && budget >= 0.55 && dSq <= 324;
      if (entry.shadowOn !== wantShadow) {
        entry.shadowOn = wantShadow;
        entry.paintMesh.castShadow = wantShadow;
      }

      entry.group.position.set(c.x, c.y, c.z);
      entry.group.rotation.set(c.pitch, c.yaw, 0, 'YXZ');
      for (let i = 0; i < 4; i++) {
        if (i < 2) entry.wheelPivots[i].rotation.y = c.steerAngle;
        entry.wheelMeshes[i].rotation.x = c.wheelRot;
      }
      entry.steeringWheel.rotation.z = c.steerAngle * 4.2;
      entry.headMesh.material = c.headlightsOn ? this.headOnMat : this.headOffMat;
      entry.tailMesh.material = c.braking ? this.tailBrakeMat : c.headlightsOn ? this.tailOnMat : this.tailOffMat;
    }
  }

  public dispose(): void {
    this.res.dispose();
  }
}