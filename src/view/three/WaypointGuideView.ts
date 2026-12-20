import * as THREE from 'three';
import { sampleTerrainHeight } from '../../model/world/TerrainSampler.ts';
import type { WorldWaypoint } from '../../model/world/WorldMapPois.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

const SEGS = 40;

export class WaypointGuideView {
  private readonly group = new THREE.Group();
  private readonly ribbonGeo: THREE.BufferGeometry;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly ribbonMat: THREE.MeshBasicMaterial;
  private readonly ribbonMesh: THREE.Mesh;
  private readonly beaconGroup = new THREE.Group();
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly diamondMesh: THREE.Mesh;
  private readonly beamGeo: THREE.CylinderGeometry;
  private readonly ringGeo: THREE.RingGeometry;
  private readonly diamondGeo: THREE.OctahedronGeometry;

  private pulseTime = 0;
  private lastPx = 99999;
  private lastPy = 99999;
  private lastPz = 99999;
  private lastTx = 99999;
  private lastTz = 99999;

  constructor(scene: THREE.Scene) {
    this.group.name = 'waypoint_guide';
    this.group.visible = false;

    const vertCount = (SEGS + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const indices: number[] = [];
    for (let i = 0; i < SEGS; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    this.ribbonGeo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.ribbonGeo.setAttribute('position', this.posAttr);
    this.ribbonGeo.setIndex(indices);

    this.ribbonMat = applyWorldCurvature(new THREE.MeshBasicMaterial({
      color: 0x38bdf8, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false
    }));
    this.ribbonMesh = new THREE.Mesh(this.ribbonGeo, this.ribbonMat);
    this.ribbonMesh.frustumCulled = false;
    this.ribbonMesh.renderOrder = 16;

    this.beamGeo = new THREE.CylinderGeometry(0.45, 0.95, 190, 12, 1, true);
    this.beamGeo.translate(0, 95, 0);
    this.beamMat = applyWorldCurvature(new THREE.MeshBasicMaterial({
      color: 0x38bdf8, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false
    }));
    const beamMesh = new THREE.Mesh(this.beamGeo, this.beamMat);
    beamMesh.frustumCulled = false;
    beamMesh.renderOrder = 16;

    this.ringGeo = new THREE.RingGeometry(1.8, 2.7, 28);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.ringGeo.translate(0, 0.3, 0);
    this.ringMat = applyWorldCurvature(new THREE.MeshBasicMaterial({
      color: 0xfbbf24, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false
    }));
    const ringMesh = new THREE.Mesh(this.ringGeo, this.ringMat);
    ringMesh.frustumCulled = false;
    ringMesh.renderOrder = 16;

    this.diamondGeo = new THREE.OctahedronGeometry(1.15, 0);
    this.diamondMesh = new THREE.Mesh(this.diamondGeo, this.ringMat);
    this.diamondMesh.position.y = 6.0;
    this.diamondMesh.frustumCulled = false;
    this.diamondMesh.renderOrder = 16;

    this.beaconGroup.add(beamMesh, ringMesh, this.diamondMesh);
    this.group.add(this.ribbonMesh, this.beaconGroup);
    scene.add(this.group);
  }

  public update(px: number, py: number, pz: number, wp: WorldWaypoint | null, visible: boolean, dt: number): void {
    if (!wp || !visible) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    this.pulseTime += dt;
    this.beaconGroup.position.set(wp.x, wp.y, wp.z);
    this.diamondMesh.position.y = 6.0 + Math.sin(this.pulseTime * 2.6) * 0.85;
    this.diamondMesh.rotation.y = this.pulseTime * 1.4;
    this.beamMat.opacity = 0.24 + 0.1 * Math.sin(this.pulseTime * 3.0);

    const dx = wp.x - px;
    const dz = wp.z - pz;
    const dist = Math.hypot(dx, dz);
    if (dist < 3.2) {
      this.ribbonMesh.visible = false;
      return;
    }
    this.ribbonMesh.visible = true;

    const moved = Math.hypot(px - this.lastPx, pz - this.lastPz) + Math.abs(py - this.lastPy);
    if (moved < 0.35 && wp.x === this.lastTx && wp.z === this.lastTz) return;
    this.lastPx = px;
    this.lastPy = py;
    this.lastPz = pz;
    this.lastTx = wp.x;
    this.lastTz = wp.z;

    const dirX = dx / dist;
    const dirZ = dz / dist;
    const nx = -dirZ;
    const nz = dirX;
    const lead = Math.min(2.2, dist * 0.25);
    const sx0 = px + dirX * lead;
    const sz0 = pz + dirZ * lead;
    const sy0 = py + 0.85;
    const arr = this.posAttr.array as Float32Array;

    for (let i = 0; i <= SEGS; i++) {
      const t = Math.pow(i / SEGS, 1.3);
      const sx = sx0 + (wp.x - sx0) * t;
      const sz = sz0 + (wp.z - sz0) * t;
      const lineY = sy0 + (wp.y + 1.3 - sy0) * t;
      const groundY = sampleTerrainHeight(sx, sz) + 0.75;
      const sy = Math.max(lineY, groundY);
      const hw = 0.22 + t * 0.48;
      const idx = i * 6;
      arr[idx] = sx - nx * hw;
      arr[idx + 1] = sy;
      arr[idx + 2] = sz - nz * hw;
      arr[idx + 3] = sx + nx * hw;
      arr[idx + 4] = sy;
      arr[idx + 5] = sz + nz * hw;
    }
    this.posAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.group.removeFromParent();
    this.ribbonGeo.dispose();
    this.ribbonMat.dispose();
    this.beamGeo.dispose();
    this.beamMat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
    this.diamondGeo.dispose();
  }
}