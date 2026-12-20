import * as THREE from 'three';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';

const REFL_SIZE = 256;
const LAKE_WATER_Y = -0.35;

export const SHARED_LAKE_REFLECTION = {
  uReflTex: { value: null as THREE.Texture | null },
  uReflMatrix: { value: new THREE.Matrix4() },
  uReflMix: { value: 0.0 }
};

export class WaterPlanarReflection {
  private rt: THREE.WebGLRenderTarget | null = null;
  private readonly reflCam: THREE.PerspectiveCamera;
  private readonly worldPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LAKE_WATER_Y);
  private readonly clipPlane = new THREE.Plane();
  private readonly clipVec = new THREE.Vector4();
  private readonly qVec = new THREE.Vector4();
  private lakeWaterObj: THREE.Object3D | null = null;
  private frameToggle = 0;

  constructor() {
    this.reflCam = new THREE.PerspectiveCamera(72, 1, 0.1, 1200);
    this.reflCam.rotation.order = 'YXZ';
  }

  private ensureTarget(): THREE.WebGLRenderTarget {
    if (this.rt) return this.rt;
    this.rt = new THREE.WebGLRenderTarget(REFL_SIZE, REFL_SIZE, {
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
    disabled: boolean
  ): void {
    const distSq = (snap.camX + 340) ** 2 + (snap.camZ + 110) ** 2;
    const active = !disabled && budget >= 0.5 && snap.camY > LAKE_WATER_Y + 0.06 && distSq <= 112 * 112;
    if (!active) {
      SHARED_LAKE_REFLECTION.uReflMix.value = 0.0;
      return;
    }

    SHARED_LAKE_REFLECTION.uReflMix.value = 0.86;
    if (this.frameToggle++ % 2 !== 0) return;
    const rt = this.ensureTarget();

    if (!this.lakeWaterObj) this.lakeWaterObj = scene.getObjectByName('oasis_lake_water') ?? null;

    this.reflCam.fov = mainCam.fov;
    this.reflCam.aspect = mainCam.aspect;
    this.reflCam.near = mainCam.near;
    this.reflCam.far = Math.min(mainCam.far, 1400);
    this.reflCam.position.set(mainCam.position.x, 2 * LAKE_WATER_Y - mainCam.position.y, mainCam.position.z);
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
    const prevWaterVis = this.lakeWaterObj?.visible ?? true;
    if (this.lakeWaterObj) this.lakeWaterObj.visible = false;
    renderer.shadowMap.autoUpdate = false;
    try {
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, this.reflCam);
    } finally {
      if (this.lakeWaterObj) this.lakeWaterObj.visible = prevWaterVis;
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