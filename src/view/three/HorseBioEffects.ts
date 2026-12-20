import * as THREE from 'three';
import { sampleWorldGroundHeight } from '../../model/world/data/MilitaryBaseLayout.ts';
import { pushOutStableObstacles } from '../../model/world/data/StableLayout.ts';
import type { HorseWasteSpotSnapshot } from '../../model/world/WorldTypes.ts';
import { HorseManureSystem } from './HorseManureSystem.ts';

export class HorseBioEffects {
  public readonly group = new THREE.Group();
  private readonly manure = new HorseManureSystem();
  private readonly streamMesh: THREE.Mesh;
  private readonly puddleMesh: THREE.Mesh;
  private readonly rippleMesh: THREE.Mesh;
  private readonly dropletMesh: THREE.InstancedMesh;
  private readonly streamMat: THREE.MeshStandardMaterial;
  private readonly puddleMat: THREE.MeshStandardMaterial;
  private readonly rippleMat: THREE.MeshBasicMaterial;
  private readonly dropletMat: THREE.MeshStandardMaterial;
  private readonly streamGeo: THREE.BufferGeometry;
  private readonly puddleGeo: THREE.BufferGeometry;
  private readonly rippleGeo: THREE.BufferGeometry;
  private readonly dropletGeo: THREE.BufferGeometry;
  private readonly curve: THREE.CatmullRomCurve3;
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpDummy = new THREE.Object3D();
  private readonly puddleClamp = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };

  private puddleTimer = 0;
  private puddleLife = 0;
  private clock = 0;

  constructor() {
    this.streamMat = new THREE.MeshStandardMaterial({
      color: 0xf1d464, emissive: 0x453508, emissiveIntensity: 0.28,
      roughness: 0.1, metalness: 0.0, transparent: true, opacity: 0.82, depthWrite: false
    });
    this.puddleMat = new THREE.MeshStandardMaterial({
      color: 0x5c4616, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    this.rippleMat = new THREE.MeshBasicMaterial({
      color: 0xf6e38f, transparent: true, opacity: 0, depthWrite: false
    });
    this.dropletMat = new THREE.MeshStandardMaterial({
      color: 0xf7df76, emissive: 0x4a3808, emissiveIntensity: 0.3,
      roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.88, depthWrite: false
    });

    this.curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.88, -0.42),
      new THREE.Vector3(0, 0.6, -0.64),
      new THREE.Vector3(0, 0.26, -0.79),
      new THREE.Vector3(0, 0.02, -0.86)
    ]);
    this.streamGeo = new THREE.TubeGeometry(this.curve, 14, 0.024, 7, false);
    this.streamMesh = new THREE.Mesh(this.streamGeo, this.streamMat);
    this.streamMesh.visible = false;

    this.puddleGeo = new THREE.CircleGeometry(1, 20);
    this.puddleGeo.rotateX(-Math.PI * 0.5);
    this.puddleMesh = new THREE.Mesh(this.puddleGeo, this.puddleMat);
    this.puddleMesh.visible = false;

    this.rippleGeo = new THREE.RingGeometry(0.76, 1.0, 22);
    this.rippleGeo.rotateX(-Math.PI * 0.5);
    this.rippleMesh = new THREE.Mesh(this.rippleGeo, this.rippleMat);
    this.rippleMesh.visible = false;

    this.dropletGeo = new THREE.SphereGeometry(0.018, 6, 5);
    this.dropletMesh = new THREE.InstancedMesh(this.dropletGeo, this.dropletMat, 10);
    this.dropletMesh.frustumCulled = false;
    this.dropletMesh.visible = false;

    this.group.add(this.streamMesh, this.puddleMesh, this.rippleMesh, this.dropletMesh, this.manure.mesh);
  }

  public update(
    urinating: boolean, poopCounter: number, horseId: string,
    x: number, y: number, z: number, yaw: number, speedMs: number,
    dt: number, wasteSpots?: readonly HorseWasteSpotSnapshot[]
  ): void {
    this.clock += dt;
    this.manure.update(poopCounter, horseId, x, y, z, yaw, speedMs, dt, wasteSpots);

    if (urinating) {
      const gy = sampleWorldGroundHeight(x, z);
      const sx = Math.sin(yaw);
      const sz = Math.cos(yaw);
      this.streamMesh.visible = true;
      this.streamMesh.position.set(x, gy, z);
      this.streamMesh.rotation.set(0, yaw, 0);
      this.streamMesh.scale.set(1 + Math.sin(this.clock * 28) * 0.14, 1, 1 + Math.cos(this.clock * 24) * 0.1);
      this.streamMat.opacity = 0.72 + Math.sin(this.clock * 19) * 0.1;

      this.puddleClamp.x = x - sx * 0.86;
      this.puddleClamp.y = gy;
      this.puddleClamp.z = z - sz * 0.86;
      this.puddleClamp.vx = 0;
      this.puddleClamp.vz = 0;
      pushOutStableObstacles(this.puddleClamp, 0.34);
      const px = this.puddleClamp.x;
      const pz = this.puddleClamp.z;
      const pgy = sampleWorldGroundHeight(px, pz);
      this.puddleTimer = Math.min(4.0, this.puddleTimer + dt);
      this.puddleLife = 60.0;
      const rad = 0.12 + Math.min(1, this.puddleTimer / 3.2) * 0.36;
      this.puddleMesh.visible = true;
      this.puddleMesh.position.set(px, pgy + 0.028, pz);
      this.puddleMesh.scale.set(rad * 1.18, 1, rad);
      this.puddleMat.opacity = Math.min(0.74, this.puddleTimer * 0.34);

      const rp = (this.clock * 2.2) % 1;
      const rRad = 0.05 + rp * rad * 0.92;
      this.rippleMesh.visible = true;
      this.rippleMesh.position.set(px, pgy + 0.032, pz);
      this.rippleMesh.scale.setScalar(rRad);
      this.rippleMat.opacity = (1 - rp) * 0.42;

      this.dropletMesh.visible = true;
      for (let i = 0; i < 6; i++) {
        const t = (this.clock * 2.8 + i / 6) % 1;
        this.curve.getPoint(t, this.tmpPos);
        const wx = x + this.tmpPos.x * sz + this.tmpPos.z * sx;
        const wz = z - this.tmpPos.x * sx + this.tmpPos.z * sz;
        this.tmpDummy.position.set(wx, gy + this.tmpPos.y, wz);
        this.tmpDummy.scale.setScalar(0.95 + Math.sin(t * Math.PI) * 0.45);
        this.tmpDummy.updateMatrix();
        this.dropletMesh.setMatrixAt(i, this.tmpDummy.matrix);
      }
      for (let i = 6; i < 10; i++) {
        const s = (this.clock * 3.4 + i * 0.25) % 1;
        const ang = i * 1.57 + this.clock * 1.8;
        const spr = s * 0.16;
        this.tmpDummy.position.set(px + Math.cos(ang) * spr, pgy + 0.025 + Math.sin(s * Math.PI) * 0.09, pz + Math.sin(ang) * spr);
        this.tmpDummy.scale.setScalar((1 - s * 0.5) * 0.72);
        this.tmpDummy.updateMatrix();
        this.dropletMesh.setMatrixAt(i, this.tmpDummy.matrix);
      }
      this.dropletMesh.instanceMatrix.needsUpdate = true;
      return;
    }

    this.streamMesh.visible = false;
    this.rippleMesh.visible = false;
    this.dropletMesh.visible = false;
    this.puddleTimer = 0;
    if (this.puddleLife > 0) {
      let cleanRatio = 1.0;
      if (wasteSpots) {
        let latestUrine: HorseWasteSpotSnapshot | undefined;
        for (const ws of wasteSpots) {
          if (ws.kind === 'urine' && ws.horseId === horseId) latestUrine = ws;
        }
        if (latestUrine) cleanRatio = Math.max(0, 1 - latestUrine.cleanProgress);
        else if (this.puddleLife < 59.5) this.puddleLife = Math.min(this.puddleLife, 0.35);
      }
      this.puddleLife = Math.max(0, this.puddleLife - dt);
      this.puddleMesh.visible = this.puddleLife > 0.02 && cleanRatio > 0.02;
      this.puddleMat.opacity = 0.62 * Math.min(1, this.puddleLife / 10.0) * cleanRatio;
    } else {
      this.puddleMesh.visible = false;
    }
  }

  public dispose(): void {
    this.manure.dispose();
    this.streamGeo.dispose();
    this.puddleGeo.dispose();
    this.rippleGeo.dispose();
    this.dropletGeo.dispose();
    this.streamMat.dispose();
    this.puddleMat.dispose();
    this.rippleMat.dispose();
    this.dropletMat.dispose();
  }
}