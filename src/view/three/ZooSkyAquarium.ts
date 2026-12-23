import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import type { MaterialPalette } from './MaterialPalette.ts';
import { SkyAquariumAgents } from './SkyAquariumAgents.ts';
import {
  buildSkySupportsAndRibs,
  buildSkyTubeGeo,
  sampleSkyRingY,
  SKY_RING_CX,
  SKY_RING_CZ,
  SKY_RING_RADIUS
} from './SkyAquariumGeo.ts';
import type { TexturePack } from './TextureLibrary.ts';
import { AQUARIUM_FX_UNIFORMS, createWaterGlassMaterial, createWaterVolumeMaterial } from './WaterShaderEffects.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';
import { createBubblePointsMaterial } from './WaterBubblesSystem.ts';

interface BubbleAgent {
  baseTheta: number;
  radOff: number;
  speed: number;
  wobble: number;
  phase: number;
}

export class ZooSkyAquarium {
  public readonly group = new THREE.Group();
  private readonly res = new DisposableGroup();
  private readonly agents: SkyAquariumAgents;
  private readonly bubblePoints: THREE.Points;
  private readonly bubbleGeo: THREE.BufferGeometry;
  private readonly bubbleMat: THREE.ShaderMaterial;
  private readonly bubblePosAttr: THREE.BufferAttribute;
  private readonly bubbleAgents: BubbleAgent[] = [];
  private readonly isMobile = isMobileDevice();
  private bubbleAccum = 0;

  constructor(textures?: TexturePack, palette?: MaterialPalette) {
    this.group.name = 'zoo_sky_aquarium';

    const segs = this.isMobile ? 44 : 56;
    const tubeGeo = this.res.trackGeo(buildSkyTubeGeo(1.0, segs));
    const waterTubeGeo = this.res.trackGeo(buildSkyTubeGeo(0.95, segs));
    const { ironGeo, goldGeo } = buildSkySupportsAndRibs();
    this.res.trackGeo(ironGeo);
    this.res.trackGeo(goldGeo);

    const glassMat = textures
      ? this.res.trackMat(createWaterGlassMaterial(-999, 9999, 0.06), false)
      : this.res.trackMat(applyWorldCurvature(new THREE.MeshStandardMaterial({
        color: 0xd9f4ff, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.18, depthWrite: false
      })), false);

    const aquaBackMat = textures
      ? this.res.trackMat(createWaterVolumeMaterial('sky_tube', textures.waterCaustics, textures.waterNor, this.isMobile ? 0.22 : 0.28, THREE.BackSide), false)
      : this.res.trackMat(applyWorldCurvature(new THREE.MeshStandardMaterial({
        color: 0x168aad, roughness: 0.14, metalness: 0.0, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.BackSide
      })), false);

    const ironMat = palette?.landmarks.metal ?? this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0x334155, map: textures?.metal.diff, normalMap: textures?.metal.nor, roughnessMap: textures?.metal.arm, roughness: 0.45, metalness: 0.85
    }));
    const goldMat = this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0xd97706, map: textures?.metal.diff, normalMap: textures?.metal.nor, roughnessMap: textures?.metal.arm, roughness: 0.34, metalness: 0.85
    }));

    const aquaBackMesh = new THREE.Mesh(waterTubeGeo, aquaBackMat);
    aquaBackMesh.renderOrder = 11;
    aquaBackMesh.userData.csmReady = true;
    const glassMesh = new THREE.Mesh(tubeGeo, glassMat);
    glassMesh.renderOrder = 15;
    glassMesh.userData.csmReady = true;
    const ironMesh = new THREE.Mesh(ironGeo, ironMat);
    ironMesh.castShadow = !this.isMobile;
    const goldMesh = new THREE.Mesh(goldGeo, goldMat);
    this.group.add(ironMesh, goldMesh, aquaBackMesh, glassMesh);
    if (!this.isMobile && textures) {
      const aquaFrontMat = this.res.trackMat(createWaterVolumeMaterial('sky_tube', textures.waterCaustics, textures.waterNor, -0.06, THREE.FrontSide), false);
      const aquaFrontMesh = new THREE.Mesh(waterTubeGeo, aquaFrontMat);
      aquaFrontMesh.renderOrder = 13;
      aquaFrontMesh.userData.csmReady = true;
      this.group.add(aquaFrontMesh);
    }

    const diffusers = 6;
    const perDiff = this.isMobile ? 6 : 16;
    const bubbleCount = diffusers * perDiff;
    const positions = new Float32Array(bubbleCount * 3);
    const sizes = new Float32Array(bubbleCount);
    for (let d = 0; d < diffusers; d++) {
      const diffTheta = (d / diffusers) * Math.PI * 2 + 0.25;
      for (let k = 0; k < perDiff; k++) {
        const idx = d * perDiff + k;
        const sc = (k % 3 === 0 ? 0.52 : 0.78) + ((idx * 17) % 7) * 0.08;
        sizes[idx] = sc * 0.11;
        this.bubbleAgents.push({
          baseTheta: diffTheta + (((k * 5) % 5) - 2) * 0.008,
          radOff: (((k * 7) % 9) / 8 - 0.5) * 1.8,
          speed: 0.34 + (k % 4) * 0.08,
          wobble: 0.055 + (k % 3) * 0.015,
          phase: (d * 0.19 + k * 0.083) % 1
        });
      }
    }
    this.bubbleGeo = new THREE.BufferGeometry();
    this.bubblePosAttr = new THREE.BufferAttribute(positions, 3);
    this.bubbleGeo.setAttribute('position', this.bubblePosAttr);
    this.bubbleGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.bubbleMat = createBubblePointsMaterial(0xe0f7ff, 0.92);
    this.bubblePoints = new THREE.Points(this.bubbleGeo, this.bubbleMat);
    this.bubblePoints.frustumCulled = false;
    this.bubblePoints.userData.csmReady = true;
    this.bubblePoints.renderOrder = 14;
    this.agents = new SkyAquariumAgents();
    this.group.add(this.agents.group, this.bubblePoints);
  }

  private updateBubbles(timeSec: number, dt: number, dSq: number): void {
    this.bubbleAccum += dt;
    if (this.bubbleAccum < (this.isMobile ? 0.055 : dSq > 1600 ? 0.036 : 0)) return;
    this.bubbleAccum = 0;

    const arr = this.bubblePosAttr.array as Float32Array;
    for (let i = 0; i < this.bubbleAgents.length; i++) {
      const b = this.bubbleAgents[i];
      const cycle = (timeSec * b.speed + b.phase) % 1;
      const th = b.baseTheta + cycle * 0.055;
      const rad = SKY_RING_RADIUS + b.radOff;
      const localY = -1.32 + cycle * 2.55;
      const k = i * 3;
      arr[k] = SKY_RING_CX + Math.cos(th) * rad + Math.sin(timeSec * 2.4 + i) * b.wobble;
      arr[k + 1] = sampleSkyRingY(th) + localY;
      arr[k + 2] = SKY_RING_CZ + Math.sin(th) * rad + Math.cos(timeSec * 2.1 + i) * b.wobble;
    }
    this.bubblePosAttr.needsUpdate = true;
  }

  public update(timeSec: number, dt: number, px: number, pz: number): void {
    const dSq = (px - SKY_RING_CX) ** 2 + (pz - SKY_RING_CZ) ** 2;
    const activeSq = this.isMobile ? 76 * 76 : 95 * 95;
    const animate = dSq <= activeSq;
    this.agents.group.visible = animate;
    this.bubblePoints.visible = animate;
    if (!animate) return;

    AQUARIUM_FX_UNIFORMS.uTime.value = timeSec;
    this.agents.update(timeSec, dt, dSq);
    this.updateBubbles(timeSec, dt, dSq);
  }

  public dispose(): void {
    this.agents.dispose();
    this.bubbleGeo.dispose();
    this.bubbleMat.dispose();
    this.res.dispose();
  }
}