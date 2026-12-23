import * as THREE from 'three';
import { sampleTerrainHeight } from '../../model/world/TerrainSampler.ts';
import { PLANET_RADIUS } from './WorldCurveShader.ts';

const RING_SEGS = 40;

export class CreatorSceneHelper {
  private readonly ringLine: THREE.LineLoop;
  private readonly ringPos: Float32Array;
  private readonly ringMat: THREE.LineBasicMaterial;
  private readonly dotMesh: THREE.Mesh;
  private readonly dotMat: THREE.MeshBasicMaterial;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly terrainTargets: THREE.Object3D[] = [];

  constructor(scene: THREE.Scene) {
    this.ringPos = new Float32Array(RING_SEGS * 3);
    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute('position', new THREE.BufferAttribute(this.ringPos, 3));
    this.ringMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.95,
      depthTest: false
    });
    this.ringLine = new THREE.LineLoop(ringGeo, this.ringMat);
    this.ringLine.renderOrder = 61;
    this.ringLine.visible = false;
    this.ringLine.frustumCulled = false;
    scene.add(this.ringLine);

    const dotGeo = new THREE.SphereGeometry(0.45, 12, 8);
    this.dotMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, depthTest: false, transparent: true, opacity: 0.9 });
    this.dotMesh = new THREE.Mesh(dotGeo, this.dotMat);
    this.dotMesh.renderOrder = 62;
    this.dotMesh.visible = false;
    this.dotMesh.frustumCulled = false;
    scene.add(this.dotMesh);
  }

  public pickTerrain(
    clientX: number,
    clientY: number,
    camera: THREE.Camera,
    dom: HTMLElement,
    chunkGroups: ReadonlyMap<string, THREE.Group>,
    out: { x: number; y: number; z: number }
  ): boolean {
    const rect = dom.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, camera);

    this.terrainTargets.length = 0;
    for (const grp of chunkGroups.values()) {
      const terrain = grp.children[0];
      if (terrain && grp.visible) this.terrainTargets.push(terrain);
    }
    const hits = this.raycaster.intersectObjects(this.terrainTargets, false);
    if (hits.length === 0) return false;
    const p = hits[0].point;
    out.x = p.x;
    out.y = p.y;
    out.z = p.z;
    return true;
  }

  public syncGizmo(
    visible: boolean,
    x: number,
    y: number,
    z: number,
    radius: number,
    colorHex: number,
    camX = 0,
    camZ = 0
  ): void {
    this.ringLine.visible = visible;
    this.dotMesh.visible = visible;
    if (!visible) return;

    this.ringMat.color.setHex(colorHex);
    this.dotMat.color.setHex(colorHex);
    const cdx = x - camX;
    const cdz = z - camZ;
    const centerCurve = (cdx * cdx + cdz * cdz) / (2 * PLANET_RADIUS);
    this.dotMesh.position.set(x, y + 0.28 - centerCurve, z);
    const dotS = Math.max(0.5, Math.min(2.6, radius * 0.04));
    this.dotMesh.scale.setScalar(dotS);

    for (let i = 0; i < RING_SEGS; i++) {
      const ang = (i / RING_SEGS) * Math.PI * 2;
      const wx = x + Math.cos(ang) * radius;
      const wz = z + Math.sin(ang) * radius;
      const dx = wx - camX;
      const dz = wz - camZ;
      const curve = (dx * dx + dz * dz) / (2 * PLANET_RADIUS);
      const wy = sampleTerrainHeight(wx, wz) + 0.22 - curve;
      const k = i * 3;
      this.ringPos[k] = wx;
      this.ringPos[k + 1] = wy;
      this.ringPos[k + 2] = wz;
    }
    (this.ringLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.ringLine.geometry.dispose();
    this.ringMat.dispose();
    this.dotMesh.geometry.dispose();
    this.dotMat.dispose();
  }
}
