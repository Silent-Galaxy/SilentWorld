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
import { applyOceanWaterShader, AQUARIUM_FX_UNIFORMS } from './WaterShaderEffects.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

interface BubbleAgent {
  theta: number;
  radOff: number;
  scale: number;
  phase: number;
}

export class ZooSkyAquarium {
  public readonly group = new THREE.Group();
  private readonly res = new DisposableGroup();
  private readonly agents: SkyAquariumAgents;
  private readonly bubbleMesh: THREE.InstancedMesh;
  private readonly bubbleAgents: BubbleAgent[] = [];
  private readonly dummy = new THREE.Object3D();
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

    const glassBase = new THREE.MeshStandardMaterial({
      color: 0xd9f4ff, roughness: 0.05, metalness: 0.0, envMapIntensity: 1.35,
      transparent: true, opacity: 0.16, depthWrite: false, side: THREE.FrontSide
    });
    const glassMat = textures
      ? applyOceanWaterShader(glassBase, textures.waterCaustics, true, 0.09)
      : applyWorldCurvature(glassBase);
    this.res.trackMat(glassMat, !textures);

    const aquaBase = new THREE.MeshStandardMaterial({
      color: 0x168aad, normalMap: textures?.waterNor, normalScale: new THREE.Vector2(0.25, 0.25),
      roughness: 0.14, metalness: 0.0, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.BackSide
    });
    const aquaMat = textures
      ? applyOceanWaterShader(aquaBase, textures.waterCaustics, false, 0.08)
      : applyWorldCurvature(aquaBase);
    this.res.trackMat(aquaMat, !textures);

    const ironMat = palette?.landmarks.metal ?? this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0x334155, map: textures?.metal.diff, normalMap: textures?.metal.nor, roughnessMap: textures?.metal.arm, roughness: 0.45, metalness: 0.85
    }));
    const goldMat = this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0xd97706, map: textures?.metal.diff, normalMap: textures?.metal.nor, roughnessMap: textures?.metal.arm, roughness: 0.34, metalness: 0.85
    }));

    const aquaMesh = new THREE.Mesh(waterTubeGeo, aquaMat);
    aquaMesh.renderOrder = 13;
    aquaMesh.userData.csmReady = true;
    const glassMesh = new THREE.Mesh(tubeGeo, glassMat);
    glassMesh.renderOrder = 15;
    glassMesh.userData.csmReady = true;
    const ironMesh = new THREE.Mesh(ironGeo, ironMat);
    ironMesh.castShadow = !this.isMobile;
    const goldMesh = new THREE.Mesh(goldGeo, goldMat);
    this.group.add(ironMesh, goldMesh, aquaMesh, glassMesh);

    const bubbleCount = this.isMobile ? 28 : 84;
    const bubbleMat = this.res.trackMat(applyWorldCurvature(new THREE.MeshStandardMaterial({
      color: 0xe0f7ff, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.44, depthWrite: false
    })));
    this.bubbleMesh = new THREE.InstancedMesh(this.res.trackGeo(new THREE.SphereGeometry(0.055, 5, 4)), bubbleMat, bubbleCount);
    this.bubbleMesh.frustumCulled = false;
    this.bubbleMesh.castShadow = false;
    this.bubbleMesh.userData.csmReady = true;
    for (let i = 0; i < bubbleCount; i++) {
      this.bubbleAgents.push({
        theta: (i / bubbleCount) * Math.PI * 2,
        radOff: (((i * 73) % 19) / 18 - 0.5) * 2.2,
        scale: 0.7 + ((i * 29) % 10) * 0.06,
        phase: i * 0.71
      });
    }
    this.agents = new SkyAquariumAgents();
    this.group.add(this.agents.group, this.bubbleMesh);
  }

  private updateBubbles(timeSec: number, dt: number, dSq: number): void {
    this.bubbleAccum += dt;
    if (this.bubbleAccum < (this.isMobile ? 0.055 : dSq > 1600 ? 0.036 : 0)) return;
    this.bubbleAccum = 0;

    for (let i = 0; i < this.bubbleAgents.length; i++) {
      const b = this.bubbleAgents[i];
      const rad = SKY_RING_RADIUS + b.radOff * 0.7;
      const cycle = (timeSec * 0.55 + b.phase) % 1;
      const x = SKY_RING_CX + Math.cos(b.theta) * rad + Math.sin(timeSec * 2.2 + i) * 0.09;
      const z = SKY_RING_CZ + Math.sin(b.theta) * rad + Math.cos(timeSec * 1.9 + i) * 0.09;
      const y = sampleSkyRingY(b.theta) - 1.35 + cycle * 2.6;
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(b.scale * (0.7 + cycle * 0.5));
      this.dummy.updateMatrix();
      this.bubbleMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.bubbleMesh.instanceMatrix.needsUpdate = true;
  }

  public update(timeSec: number, dt: number, px: number, pz: number): void {
    const dSq = (px - SKY_RING_CX) ** 2 + (pz - SKY_RING_CZ) ** 2;
    const activeSq = this.isMobile ? 76 * 76 : 95 * 95;
    const animate = dSq <= activeSq;
    this.agents.group.visible = animate;
    this.bubbleMesh.visible = animate;
    if (!animate) return;

    AQUARIUM_FX_UNIFORMS.uTime.value = timeSec;
    this.agents.update(timeSec, dt, dSq);
    this.updateBubbles(timeSec, dt, dSq);
  }

  public dispose(): void {
    this.agents.dispose();
    this.bubbleMesh.dispose();
    this.res.dispose();
  }
}