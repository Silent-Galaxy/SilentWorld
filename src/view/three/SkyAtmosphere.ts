import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import type { ShadowQuality } from '../../core/GameSettingsDefaults.ts';
import { createSkyCloudTexture } from './SkyCloudTexture.ts';
import { createSkyDome, type SkyDomeHandle } from './SkyDomeShader.ts';
import { sampleAtmosphereAtHour, type AtmosphereSample } from './SkyPresets.ts';
import { attachCsmToMaterial, configureCsmQuality } from './WorldCurveShader.ts';

const SPACE_COLOR = new THREE.Color(0x020612);

export class SkyAtmosphere {
  private readonly csm: CSM;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly scene: THREE.Scene;
  private readonly cloudTex: THREE.DataTexture;
  private readonly skyDome: SkyDomeHandle;
  private readonly iblScene: THREE.Scene;
  private readonly iblDome: SkyDomeHandle;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly baseHorizon = new THREE.Color();
  private readonly registeredMats = new WeakSet<THREE.Material>();
  private envRT: THREE.WebGLRenderTarget | null = null;
  private lastIblHour = -999;
  private lastIblMs = -9999;
  private lastSampleHour = -999;
  private lastSpaceBlend = -1;
  private lastExposure = 1.05;
  private lastBloom = 0.02;
  private brightnessMul = 1.0;
  private nightBrightnessMul = 1.05;
  private isNightFactor = 0;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.cloudTex = createSkyCloudTexture();
    this.skyDome = createSkyDome(450, this.cloudTex);
    this.skyDome.mesh.userData.csmStatic = true;
    scene.add(this.skyDome.mesh);

    this.iblScene = new THREE.Scene();
    this.iblDome = createSkyDome(80, this.cloudTex, true);
    this.iblScene.add(this.iblDome.mesh);

    this.hemiLight = new THREE.HemisphereLight(0xd8efff, 0x4b4e3c, 0.84);
    scene.add(this.hemiLight);

    const initAtmo = sampleAtmosphereAtHour(11.5);
    this.csm = new CSM({
      camera,
      parent: scene,
      cascades: 2,
      maxFar: 72,
      mode: 'practical',
      shadowMapSize: 512,
      shadowBias: -0.00035,
      lightDirection: new THREE.Vector3(...initAtmo.shadowDir).negate(),
      lightIntensity: initAtmo.sunIntensity,
      lightNear: 1,
      lightFar: 240,
      lightMargin: 45
    });
    this.csm.fade = false;
    for (const light of this.csm.lights) light.shadow.normalBias = 0.032;

    this.scene.background = null;
    this.scene.fog = new THREE.FogExp2(initAtmo.horizon, initAtmo.fogDensity);
    this.applySample(initAtmo, 11.5, true);
  }

  public setShadowQuality(quality: ShadowQuality): void {
    configureCsmQuality(this.csm, quality);
  }

  public setBrightness(dayMul: number, nightMul: number): void {
    this.brightnessMul = dayMul;
    this.nightBrightnessMul = nightMul;
  }

  public getExposure(): number {
    const nightBoost = 1 + (this.nightBrightnessMul - 1) * this.isNightFactor;
    return this.lastExposure * this.brightnessMul * nightBoost;
  }

  public getBloomStrength(): number {
    return this.lastBloom;
  }

  public registerMaterial(mat: THREE.Material): void {
    if (this.registeredMats.has(mat)) return;
    this.registeredMats.add(mat);
    attachCsmToMaterial(this.csm, mat);
  }

  public registerObjectMaterials(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj.userData.csmReady) return;
      obj.userData.csmReady = true;
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) this.registerMaterial(m);
      } else if (obj.material) {
        this.registerMaterial(obj.material);
      }
    });
  }

  public onProjectionChanged(): void {
    this.csm.updateFrustums();
  }

  private applySample(p: AtmosphereSample, timeHours: number, forceIbl: boolean): void {
    this.baseHorizon.setHex(p.horizon);
    this.isNightFactor = p.starIntensity;
    this.lastExposure = p.exposure;
    this.lastBloom = p.bloomStrength;

    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;

    this.csm.lightDirection.set(p.shadowDir[0], p.shadowDir[1], p.shadowDir[2]).negate();
    this.csm.lightIntensity = p.sunIntensity;
    for (const light of this.csm.lights) {
      light.color.setHex(p.sunColor);
      light.intensity = p.sunIntensity;
    }

    for (const u of [this.skyDome.uniforms, this.iblDome.uniforms]) {
      u.uSunDir.value.set(p.sunDir[0], p.sunDir[1], p.sunDir[2]);
      u.uMoonDir.value.set(p.moonDir[0], p.moonDir[1], p.moonDir[2]);
      u.uZenithColor.value.setHex(p.zenith);
      u.uMidSkyColor.value.setHex(p.midSky);
      u.uHorizonColor.value.setHex(p.horizon);
      u.uSunColor.value.setHex(p.sunColor);
      u.uCloudColor.value.setHex(p.cloudColor);
      u.uCloudShade.value.setHex(p.cloudShade);
      u.uCloudCover.value = p.cloudCover;
      u.uRayleigh.value = p.rayleigh;
      u.uMieCoeff.value = p.mieCoeff;
      u.uSunsetGlow.value = p.sunsetGlow;
    }
    this.skyDome.uniforms.uStarIntensity.value = p.starIntensity;
    this.skyDome.uniforms.uMoonIntensity.value = p.moonIntensity;
    this.iblDome.uniforms.uStarIntensity.value = 0;
    this.iblDome.uniforms.uMoonIntensity.value = 0;

    let hourDelta = Math.abs(timeHours - this.lastIblHour);
    if (hourDelta > 12) hourDelta = 24 - hourDelta;
    const nowMs = performance.now();
    if (forceIbl || (hourDelta >= 1.2 && nowMs - this.lastIblMs >= 1600)) {
      this.lastIblHour = timeHours;
      this.lastIblMs = nowMs;
      this.envRT?.dispose();
      this.envRT = this.pmrem.fromScene(this.iblScene, 0.03);
      this.scene.environment = this.envRT.texture;
    }
    this.scene.environmentIntensity = p.envIntensity;

    if (this.scene.fog instanceof THREE.FogExp2) {
      const spaceBlend = this.skyDome.uniforms.uSpaceBlend.value;
      this.scene.fog.density = p.fogDensity * (1 - spaceBlend * 0.94);
      this.scene.fog.color.copy(this.baseHorizon).lerp(SPACE_COLOR, spaceBlend);
    }
  }

  public updateFollow(camX: number, camY: number, camZ: number, timeHours: number, dt = 0.016): void {
    this.skyDome.mesh.position.set(camX, camY, camZ);
    this.skyDome.uniforms.uTime.value += dt;

    const spaceBlend = Math.max(0, Math.min(1, (camY - 120) / 760));
    if (
      this.lastSampleHour < 0 ||
      Math.abs(timeHours - this.lastSampleHour) >= 0.008 ||
      Math.abs(spaceBlend - this.lastSpaceBlend) >= 0.004
    ) {
      this.lastSampleHour = timeHours;
      this.lastSpaceBlend = spaceBlend;
      const p = sampleAtmosphereAtHour(timeHours);
      this.skyDome.uniforms.uSpaceBlend.value = spaceBlend;
      this.applySample(p, timeHours, false);
      this.skyDome.uniforms.uStarIntensity.value = Math.max(p.starIntensity, spaceBlend);
    }
    this.csm.update();
  }

  public dispose(): void {
    this.csm.remove();
    this.csm.dispose();
    this.skyDome.dispose();
    this.iblDome.dispose();
    this.cloudTex.dispose();
    this.envRT?.dispose();
    this.pmrem.dispose();
  }
}