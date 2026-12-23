import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import type { ShadowQuality } from '../../core/GameSettingsDefaults.ts';
import type { WaterKind } from '../../model/world/WaterZones.ts';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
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
  private viewDistance = 440;
  private lastFogBase = 0.001;
  private budgetFogBoost = 1.0;
  private shadowsActive = false;
  private readonly isMobile = isMobileDevice();
  private underwaterActive = false;
  private underwaterKind: WaterKind = 'none';
  private underwaterDepth = 0;
  private planetCustomSky = false;
  private lastPlanetThemeKey = '';
  private readonly planetSkyTint = new THREE.Color(0x7cc0ff);
  private readonly planetFogTint = new THREE.Color(0xb8d7ee);
  private readonly planetZenithTmp = new THREE.Color();
  private readonly uwFogColor = new THREE.Color();
  private readonly uwZenith = new THREE.Color();
  private readonly uwMid = new THREE.Color();
  private readonly uwHorizon = new THREE.Color();

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.cloudTex = createSkyCloudTexture();
    this.skyDome = createSkyDome(450, this.cloudTex);
    this.skyDome.mesh.userData.csmStatic = true;
    this.skyDome.uniforms.uSimpleClouds.value = this.isMobile ? 1 : 0;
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
    this.shadowsActive = quality !== 'off';
    configureCsmQuality(this.csm, quality);
    this.csm.update();
  }

  public setBrightness(dayMul: number, nightMul: number): void {
    this.brightnessMul = dayMul;
    this.nightBrightnessMul = nightMul;
  }

  public setViewDistance(dist: number): void {
    this.viewDistance = Math.max(260, dist);
    this.applyFogDensity();
  }

  public setSimpleClouds(simple: boolean): void {
    this.skyDome.uniforms.uSimpleClouds.value = simple ? 1 : 0;
  }

  public setPlanetTheme(custom: boolean, skyHex: string, fogHex: string): void {
    const key = `${custom}:${skyHex}:${fogHex}`;
    if (key === this.lastPlanetThemeKey) return;
    this.lastPlanetThemeKey = key;
    this.planetCustomSky = custom;
    this.planetSkyTint.set(skyHex);
    this.planetFogTint.set(fogHex);
    this.lastSampleHour = -999;
  }

  public setBudgetFogBoost(boost: number): void {
    const next = Math.max(1.0, Math.min(1.55, boost));
    if (Math.abs(next - this.budgetFogBoost) < 0.02) return;
    this.budgetFogBoost = next;
    this.applyFogDensity();
  }

  public setUnderwaterState(active: boolean, kind: WaterKind, subDepth: number): void {
    const wasActive = this.underwaterActive;
    this.underwaterActive = active;
    this.underwaterKind = kind;
    this.underwaterDepth = subDepth;
    if (wasActive && !active) {
      this.skyDome.uniforms.uUnderwater.value = 0;
      this.lastSampleHour = -999;
      this.applyFogDensity();
    }
  }

  private applyFogDensity(): void {
    if (!(this.scene.fog instanceof THREE.FogExp2)) return;
    const spaceBlend = this.skyDome.uniforms.uSpaceBlend.value;
    const fogScale = Math.max(0.75, Math.min(1.55, 440 / this.viewDistance)) * this.budgetFogBoost;
    this.scene.fog.density = this.lastFogBase * fogScale * (1 - spaceBlend * 0.94);
  }

  public getExposure(): number {
    const nightBoost = 1 + (this.nightBrightnessMul - 1) * this.isNightFactor;
    return this.lastExposure * this.brightnessMul * nightBoost;
  }

  public getBloomStrength(): number {
    return this.lastBloom;
  }

  public getCloudTexture(): THREE.Texture {
    return this.cloudTex;
  }

  public fillMountainSkyParams(out: {
    readonly uSunDir: { value: THREE.Vector3 };
    readonly uSunColor: { value: THREE.Color };
    readonly uCloudColor: { value: THREE.Color };
    readonly uCloudShade: { value: THREE.Color };
    readonly uFogColor: { value: THREE.Color };
    readonly uFogDensity: { value: number };
    readonly uSunVis: { value: number };
  }): void {
    out.uSunDir.value.copy(this.skyDome.uniforms.uSunDir.value);
    out.uSunColor.value.copy(this.skyDome.uniforms.uSunColor.value);
    out.uCloudColor.value.copy(this.skyDome.uniforms.uCloudColor.value);
    out.uCloudShade.value.copy(this.skyDome.uniforms.uCloudShade.value);
    if (this.scene.fog instanceof THREE.FogExp2) {
      out.uFogColor.value.copy(this.scene.fog.color);
      out.uFogDensity.value = this.scene.fog.density;
    }
    const sy = out.uSunDir.value.y;
    out.uSunVis.value = Math.max(0, Math.min(1, (sy + 0.14) / 0.26));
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
    this.csm.updateFrustums(); this.csm.update();
  }

  private applySample(p: AtmosphereSample, timeHours: number, forceIbl: boolean): void {
    this.baseHorizon.setHex(p.horizon);
    if (this.planetCustomSky) {
      this.planetZenithTmp.copy(this.planetFogTint).multiplyScalar(1 - p.starIntensity * 0.85);
      this.baseHorizon.lerp(this.planetZenithTmp, 0.72 * (1 - p.starIntensity * 0.85));
    }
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

    const dayScale = 1 - p.starIntensity * 0.85;
    for (const u of [this.skyDome.uniforms, this.iblDome.uniforms]) {
      u.uSunDir.value.set(p.sunDir[0], p.sunDir[1], p.sunDir[2]);
      u.uMoonDir.value.set(p.moonDir[0], p.moonDir[1], p.moonDir[2]);
      if (this.planetCustomSky) {
        this.planetZenithTmp.copy(this.planetSkyTint).multiplyScalar(0.45 * dayScale);
        u.uZenithColor.value.setHex(p.zenith).lerp(this.planetZenithTmp, 0.72 * dayScale);
        this.planetZenithTmp.copy(this.planetSkyTint).multiplyScalar(0.88 * dayScale);
        u.uMidSkyColor.value.setHex(p.midSky).lerp(this.planetZenithTmp, 0.75 * dayScale);
        this.planetZenithTmp.copy(this.planetFogTint).multiplyScalar(dayScale);
        u.uHorizonColor.value.setHex(p.horizon).lerp(this.planetZenithTmp, 0.75 * dayScale);
      } else {
        u.uZenithColor.value.setHex(p.zenith);
        u.uMidSkyColor.value.setHex(p.midSky);
        u.uHorizonColor.value.setHex(p.horizon);
      }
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
    if (forceIbl || (hourDelta >= (this.isMobile ? 4.2 : 1.2) && nowMs - this.lastIblMs >= (this.isMobile ? 8000 : 1600))) {
      this.lastIblHour = timeHours;
      this.lastIblMs = nowMs;
      this.envRT?.dispose();
      this.envRT = this.pmrem.fromScene(this.iblScene, 0.03);
      this.scene.environment = this.envRT.texture;
    }
    this.scene.environmentIntensity = p.envIntensity;

    this.lastFogBase = p.fogDensity;
    this.applyFogDensity();
    if (this.scene.fog instanceof THREE.FogExp2) {
      const spaceBlend = this.skyDome.uniforms.uSpaceBlend.value;
      this.scene.fog.color.copy(this.baseHorizon).lerp(SPACE_COLOR, spaceBlend);
    }
  }

  public updateFollow(camX: number, camY: number, camZ: number, timeHours: number, dt = 0.016): void {
    this.skyDome.mesh.position.set(camX, camY, camZ);
    this.skyDome.uniforms.uTime.value += dt;

    let needCsm = this.shadowsActive;
    const spaceBlend = Math.max(0, Math.min(1, (camY - 920) / 860));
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
      needCsm = true;
    }
    if (this.underwaterActive) {
      const isMarsh = this.underwaterKind === 'marsh';
      const isAq = this.underwaterKind === 'aquarium' || this.underwaterKind === 'stream';
      const uwBlend = Math.min(1, Math.max(0.2, (this.underwaterDepth - 0.01) / 0.14));
      this.uwFogColor.setHex(isMarsh ? 0x203114 : isAq ? 0x076796 : 0x045b91);
      this.uwZenith.setHex(isMarsh ? 0x45602c : isAq ? 0x3cc6e6 : 0x2cb8df);
      this.uwMid.setHex(isMarsh ? 0x263817 : isAq ? 0x087ab0 : 0x066da8);
      this.uwHorizon.setHex(isMarsh ? 0x141f0b : isAq ? 0x044b73 : 0x024470);
      this.skyDome.uniforms.uZenithColor.value.lerp(this.uwZenith, uwBlend);
      this.skyDome.uniforms.uMidSkyColor.value.lerp(this.uwMid, uwBlend);
      this.skyDome.uniforms.uHorizonColor.value.lerp(this.uwHorizon, uwBlend);
      this.skyDome.uniforms.uUnderwater.value = uwBlend;
      this.skyDome.uniforms.uUnderwaterTint.value.setHex(isMarsh ? 0x243616 : isAq ? 0x087ca8 : 0x046ba6);
      this.skyDome.uniforms.uStarIntensity.value *= 1 - uwBlend;
      this.scene.environmentIntensity = isMarsh ? 0.28 : 0.56;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.lerp(this.uwFogColor, uwBlend);
        const depthMul = 1 + Math.min(0.45, Math.max(0, this.underwaterDepth) * 0.12);
        const targetDen = (isMarsh ? 0.095 : isAq ? 0.036 : 0.038) * depthMul;
        this.scene.fog.density += (targetDen - this.scene.fog.density) * uwBlend;
      }
    }
    if (needCsm && this.shadowsActive) this.csm.update();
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