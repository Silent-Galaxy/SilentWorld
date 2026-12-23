import * as THREE from 'three';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';

interface ReflectiveZone {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly waterY: number;
  readonly maxDist: number;
  readonly maxMix: number;
  readonly meshName: string;
}

const REFLECTIVE_ZONES: readonly ReflectiveZone[] = [
  { id: 'city_marsh_lagoon', x: -58, z: -71, waterY: -0.15, maxDist: 155, maxMix: 0.88, meshName: 'city_marsh_water' },
  { id: 'oasis_lake', x: -340, z: -110, waterY: -0.35, maxDist: 138, maxMix: 0.88, meshName: 'oasis_lake_water' },
  { id: 'alpine_marsh', x: -152, z: -660, waterY: 13.6, maxDist: 132, maxMix: 0.72, meshName: 'alpine_marsh_water' }
];

const UP_NORMAL = new THREE.Vector3(0, 1, 0);

export const SHARED_LAKE_REFLECTION = {
  uReflTex: { value: null as THREE.Texture | null },
  uReflMatrix: { value: new THREE.Matrix4() },
  uReflMix: { value: 0.0 }
};

export class WaterPlanarReflection {
  private rt: THREE.WebGLRenderTarget | null = null;
  private rtW = 0;
  private rtH = 0;
  private readonly reflCam: THREE.PerspectiveCamera;
  private readonly worldPlane = new THREE.Plane(UP_NORMAL, 0.39);
  private readonly clipPlane = new THREE.Plane();
  private readonly clipVec = new THREE.Vector4();
  private readonly qVec = new THREE.Vector4();
  private readonly meshCache = new Map<string, THREE.Object3D | null>();

  constructor() {
    this.reflCam = new THREE.PerspectiveCamera(72, 16 / 9, 0.1, 600);
    this.reflCam.rotation.order = 'YXZ';
  }

  private ensureTarget(w: number, h: number): THREE.WebGLRenderTarget {
    if (this.rt && this.rtW === w && this.rtH === h) return this.rt;
    this.rt?.dispose();
    this.rtW = w;
    this.rtH = h;
    this.rt = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true
    });
    SHARED_LAKE_REFLECTION.uReflTex.value = this.rt.texture;
    return this.rt;
  }

  public update(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    mainCam: THREE.PerspectiveCamera,
    snap: WorldSnapshot,
    budget: number,
    disabled: boolean,
    isMobile = false
  ): void {
    if (disabled || budget < 0.36) {
      SHARED_LAKE_REFLECTION.uReflMix.value = 0.0;
      return;
    }

    let bestZone: ReflectiveZone | null = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < REFLECTIVE_ZONES.length; i++) {
      const z = REFLECTIVE_ZONES[i];
      const maxD = isMobile ? Math.min(92, z.maxDist) : z.maxDist;
      const dSq = (snap.camX - z.x) ** 2 + (snap.camZ - z.z) ** 2;
      if (dSq <= maxD * maxD && snap.camY > z.waterY + 0.05 && dSq < bestDistSq) {
        bestDistSq = dSq;
        bestZone = z;
      }
    }
    if (!bestZone) {
      SHARED_LAKE_REFLECTION.uReflMix.value = 0.0;
      return;
    }

    const maxD = isMobile ? Math.min(92, bestZone.maxDist) : bestZone.maxDist;
    const distFade = 1 - Math.max(0, Math.min(1, (Math.sqrt(bestDistSq) - (maxD - 28)) / 28));
    const budgetFade = Math.max(0, Math.min(1, (budget - 0.36) / 0.24));
    SHARED_LAKE_REFLECTION.uReflMix.value = bestZone.maxMix * distFade * budgetFade;

    const rw = isMobile ? 240 : budget >= 0.84 ? 384 : 320;
    const rh = isMobile ? 136 : budget >= 0.84 ? 216 : 180;
    const rt = this.ensureTarget(rw, rh);

    let waterObj = this.meshCache.get(bestZone.meshName);
    if (waterObj === undefined) {
      waterObj = scene.getObjectByName(bestZone.meshName) ?? null;
      if (waterObj) this.meshCache.set(bestZone.meshName, waterObj);
    }

    this.worldPlane.set(UP_NORMAL, -(bestZone.waterY - 0.04));
    this.reflCam.fov = mainCam.fov;
    this.reflCam.aspect = mainCam.aspect;
    this.reflCam.near = mainCam.near;
    this.reflCam.far = Math.min(mainCam.far, isMobile ? 380 : 540);
    this.reflCam.position.set(mainCam.position.x, 2 * bestZone.waterY - mainCam.position.y, mainCam.position.z);
    this.reflCam.rotation.set(-snap.camPitch, snap.camYaw, 0, 'YXZ');
    this.reflCam.updateMatrixWorld();
    this.reflCam.updateProjectionMatrix();

    // Oblique near-plane clipping keeps underwater lake bed out of reflection without shader recompiles.
    this.clipPlane.copy(this.worldPlane).applyMatrix4(this.reflCam.matrixWorldInverse);
    const e = this.reflCam.projectionMatrix.elements;
    this.qVec.set(
      (Math.sign(this.clipPlane.normal.x) + e[8]) / e[0],
      (Math.sign(this.clipPlane.normal.y) + e[9]) / e[5],
      -1.0,
      (1.0 + e[10]) / e[14]
    );
    this.clipVec.set(
      this.clipPlane.normal.x,
      this.clipPlane.normal.y,
      this.clipPlane.normal.z,
      this.clipPlane.constant
    );
    const denom = this.clipVec.dot(this.qVec);
    if (Math.abs(denom) > 0.0001) {
      const sc = 2.0 / denom;
      e[2] = this.clipVec.x * sc;
      e[6] = this.clipVec.y * sc;
      e[10] = this.clipVec.z * sc + 1.0;
      e[14] = this.clipVec.w * sc;
    }

    SHARED_LAKE_REFLECTION.uReflMatrix.value.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    ).multiply(this.reflCam.projectionMatrix).multiply(this.reflCam.matrixWorldInverse);

    const prevRT = renderer.getRenderTarget();
    const prevAutoShadow = renderer.shadowMap.autoUpdate;
    const prevWaterVis = waterObj?.visible ?? true;
    if (waterObj) waterObj.visible = false;
    renderer.shadowMap.autoUpdate = false;
    try {
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, this.reflCam);
    } finally {
      if (waterObj) waterObj.visible = prevWaterVis;
      renderer.shadowMap.autoUpdate = prevAutoShadow;
      renderer.setRenderTarget(prevRT);
    }
  }

  public dispose(): void {
    SHARED_LAKE_REFLECTION.uReflTex.value = null;
    SHARED_LAKE_REFLECTION.uReflMix.value = 0.0;
    this.rt?.dispose(); this.rt = null;
  }
}