import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { ALPINE_MARSH, ALPINE_PEAK, ALPINE_STREAM_PATH } from '../../model/world/AlpineMountainData.ts';
import { populateAlpineCragsAndMarsh, populateAlpineMistInstances } from './AlpineFloraBuilder.ts';
import {
  buildAlpineProxyGeometry,
  buildMarshWaterGeometry,
  buildPlungePoolFoamGeometry,
  buildStreamAndWaterfallGeometry,
  buildSummitGlacierGeometry
} from './AlpinePropsBuilder.ts';
import { populateAlpineTrailsAndSki } from './AlpineTrailsBuilder.ts';
import {
  createAlpineSkyUniforms,
  createCloudMistMaterial,
  createGlacierIceMaterial,
  createMarshWaterMaterial,
  createWaterfallMaterial
} from './AlpineShaders.ts';
import { createAlpineProxyMaterial } from './AlpineTerrainShader.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import type { MaterialPalette } from './MaterialPalette.ts';
import type { SkyAtmosphere } from './SkyAtmosphere.ts';
import type { TexturePack } from './TextureLibrary.ts';
import { applyTreeSwayAndCurvature } from './TreeWindShader.ts';
import { createAlpineMarshBubbles, type WaterBubblesSystem } from './WaterBubblesSystem.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

interface CloudAgent {
  readonly anchorX: number;
  readonly anchorZ: number;
  readonly baseAngle: number;
  readonly radius: number;
  readonly baseY: number;
  readonly speed: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

export class AlpineMountainView {
  public readonly group = new THREE.Group();
  private readonly distantWaterGroup = new THREE.Group();
  private readonly cragsGroup = new THREE.Group();
  private readonly stairGroup = new THREE.Group();
  private readonly roadRailGroup = new THREE.Group();
  private readonly skiGroup = new THREE.Group();
  private readonly marshWaterMesh: THREE.Mesh;
  private readonly marshPropsGroup = new THREE.Group();
  private readonly marshBubbles: WaterBubblesSystem;
  private readonly res = new DisposableGroup();
  private readonly chunkVisData = new Uint8Array(32 * 32);
  private readonly chunkVisTex: THREE.DataTexture;
  private readonly skyUniforms = createAlpineSkyUniforms();
  private readonly cloudInst: THREE.InstancedMesh;
  private readonly mistInst: THREE.InstancedMesh;
  private readonly clouds: CloudAgent[] = [];
  private readonly maxClouds: number;
  private readonly maxMist: number;
  private readonly mat4 = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scl = new THREE.Vector3();
  private readonly cullSphere = new THREE.Sphere(new THREE.Vector3(-190, 260, -820), 480);
  private readonly rangeSphere = new THREE.Sphere(new THREE.Vector3(-965, 360, -1100), 1250);
  private readonly marshSphere = new THREE.Sphere(new THREE.Vector3(ALPINE_MARSH.x, ALPINE_MARSH.waterY, ALPINE_MARSH.z), ALPINE_MARSH.radius + 14);
  private readonly isMobile = isMobileDevice();
  private visDirty = true;
  private cloudAccum = 0.1;

  constructor(
    textures: TexturePack,
    palette: MaterialPalette,
    cloudTex: THREE.Texture,
    onAttachCsm?: (obj: THREE.Object3D) => void
  ) {
    this.group.name = 'alpine_mount_silent';
    this.chunkVisTex = new THREE.DataTexture(this.chunkVisData, 32, 32, THREE.RedFormat, THREE.UnsignedByteType);
    this.chunkVisTex.minFilter = THREE.NearestFilter;
    this.chunkVisTex.magFilter = THREE.NearestFilter;
    this.chunkVisTex.generateMipmaps = false;
    this.chunkVisTex.needsUpdate = true;

    const proxyMat = this.res.trackMat(createAlpineProxyMaterial(textures, this.chunkVisTex));
    const proxyMesh = new THREE.Mesh(this.res.trackGeo(buildAlpineProxyGeometry()), proxyMat);
    proxyMesh.frustumCulled = true;
    proxyMesh.receiveShadow = true;
    const glacierMat = this.res.trackMat(createGlacierIceMaterial(textures.waterNor, textures.waterCaustics, this.skyUniforms));
    const glacierMesh = new THREE.Mesh(this.res.trackGeo(buildSummitGlacierGeometry()), glacierMat);
    glacierMesh.userData.csmReady = true;
    glacierMesh.renderOrder = 10;

    const streamMat = this.res.trackMat(createWaterfallMaterial(textures.waterNor, textures.waterCaustics, this.skyUniforms, textures.waterFoam));
    const streamMesh = new THREE.Mesh(this.res.trackGeo(buildStreamAndWaterfallGeometry()), streamMat);
    streamMesh.userData.csmReady = true;
    streamMesh.renderOrder = 12;

    const foamMesh = new THREE.Mesh(this.res.trackGeo(buildPlungePoolFoamGeometry()), streamMat);
    foamMesh.userData.csmReady = true;
    foamMesh.renderOrder = 13;
    this.distantWaterGroup.add(glacierMesh, streamMesh, foamMesh);

    const inflowNode = ALPINE_STREAM_PATH[ALPINE_STREAM_PATH.length - 1];
    const inflowPos = new THREE.Vector2(inflowNode.x, inflowNode.z);
    const marshMat = this.res.trackMat(createMarshWaterMaterial(textures.waterNor, this.skyUniforms, textures.waterCaustics, inflowPos, textures.marshAlgae, textures.waterFoam));
    this.marshWaterMesh = new THREE.Mesh(this.res.trackGeo(buildMarshWaterGeometry()), marshMat);
    this.marshWaterMesh.userData.csmReady = true;
    this.marshWaterMesh.renderOrder = 11;
    this.marshWaterMesh.frustumCulled = false;

    const reedMat = this.res.trackMat(applyTreeSwayAndCurvature(new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.88, metalness: 0.0, vertexColors: true
    })));
    const lilyMat = this.res.trackMat(applyWorldCurvature(new THREE.MeshStandardMaterial({
      map: textures.lilyPad.diff, normalMap: textures.lilyPad.nor,
      alphaTest: 0.45, roughness: 0.72, metalness: 0.0, side: THREE.DoubleSide
    })));
    populateAlpineCragsAndMarsh(this.cragsGroup, this.marshPropsGroup, this.res, palette.landmarks.rock, reedMat, lilyMat);
    this.marshBubbles = createAlpineMarshBubbles();
    this.marshPropsGroup.add(this.marshBubbles.group);
    populateAlpineTrailsAndSki(
      { stairGroup: this.stairGroup, roadRailGroup: this.roadRailGroup, skiGroup: this.skiGroup },
      this.res, palette.landmarks.granite, palette.landmarks.timber
    );
    this.group.add(proxyMesh, this.distantWaterGroup, this.cragsGroup, this.stairGroup, this.roadRailGroup, this.skiGroup, this.marshWaterMesh, this.marshPropsGroup);

    const cloudMat = this.res.trackMat(createCloudMistMaterial(cloudTex, this.skyUniforms));
    this.maxClouds = this.isMobile ? 8 : 38;
    const cloudGeo = this.res.trackGeo(new THREE.PlaneGeometry(1, 1));
    const cloudMeta = new Float32Array(this.maxClouds * 4);
    for (let i = 0; i < this.maxClouds; i++) {
      const along = i / Math.max(1, this.maxClouds - 1);
      this.clouds.push({
        anchorX: -228.48 + (-1740 - -228.48) * along,
        anchorZ: -919.31 + (-1288.18 - -919.31) * along,
        baseAngle: (i * 1.73) % (Math.PI * 2),
        radius: 48 + (i % 6) * 28,
        baseY: 475 + ((i * 53) % 255),
        speed: 0.012 + (i % 4) * 0.004,
        scaleX: 105 + (i % 5) * 28,
        scaleY: 46 + (i % 4) * 14
      });
      cloudMeta[i * 4] = (i * 0.37) % 1;
      cloudMeta[i * 4 + 1] = 0.5;
      cloudMeta[i * 4 + 2] = 0.34 + (i % 3) * 0.08;
      cloudMeta[i * 4 + 3] = 0.0;
    }
    cloudGeo.setAttribute('aCloudMeta', new THREE.InstancedBufferAttribute(cloudMeta, 4));
    cloudGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(-965, 560, -1100), 1250);
    this.cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, this.maxClouds);
    this.cloudInst.frustumCulled = true;
    this.cloudInst.userData.csmReady = true;
    this.cloudInst.renderOrder = 35;

    this.maxMist = this.isMobile ? 6 : 24;
    const mistGeo = this.res.trackGeo(new THREE.PlaneGeometry(1, 1));
    mistGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(-190, 140, -780), 340);
    this.mistInst = new THREE.InstancedMesh(mistGeo, cloudMat, this.maxMist);
    this.mistInst.frustumCulled = true;
    this.mistInst.userData.csmReady = true;
    this.mistInst.renderOrder = 34;
    populateAlpineMistInstances(this.mistInst, this.maxMist);

    this.group.add(this.cloudInst, this.mistInst);
    onAttachCsm?.(this.group);
  }

  public markChunkVisibilityDirty(): void {
    this.visDirty = true;
  }

  private syncChunkVisibility(chunkGroups: ReadonlyMap<string, THREE.Group>): void {
    if (!this.visDirty) return;
    this.visDirty = false;
    this.chunkVisData.fill(0);
    for (const grp of chunkGroups.values()) {
      if (!grp.visible) continue;
      const t = grp.children[0];
      if (!t) continue;
      const cx = Math.floor((t.position.x + 2048) / 128);
      const cz = Math.floor((t.position.z + 2048) / 128);
      if (cx >= 0 && cx < 32 && cz >= 0 && cz < 32) this.chunkVisData[cz * 32 + cx] = 255;
    }
    this.chunkVisTex.needsUpdate = true;
  }

  public update(
    dt: number, camX: number, camZ: number, frustum: THREE.Frustum, budget: number,
    atmosphere: SkyAtmosphere, chunkGroups: ReadonlyMap<string, THREE.Group>
  ): void {
    this.syncChunkVisibility(chunkGroups);
    this.skyUniforms.uTime.value += dt;
    atmosphere.fillMountainSkyParams(this.skyUniforms);

    const dSq = (camX - ALPINE_PEAK.x) ** 2 + (camZ - ALPINE_PEAK.z) ** 2;
    const inCone = dSq <= 380 * 380 || frustum.intersectsSphere(this.cullSphere);
    this.distantWaterGroup.visible = dSq <= (this.isMobile ? 1200 : 2100) ** 2 && (inCone || frustum.intersectsSphere(this.rangeSphere));
    const cragDist = (this.isMobile ? 190 : 280) * (0.65 + 0.35 * budget);
    this.cragsGroup.visible = dSq <= cragDist * cragDist && inCone;
    const stairDist = (this.isMobile ? 170 : 250) * (0.65 + 0.35 * budget);
    this.stairGroup.visible = ((camX + 165) ** 2 + (camZ + 805) ** 2) <= stairDist * stairDist && inCone;
    const roadDist = (this.isMobile ? 230 : 340) * (0.65 + 0.35 * budget);
    this.roadRailGroup.visible = dSq <= (roadDist + 140) ** 2 && inCone;
    const skiDist = (this.isMobile ? 220 : 320) * (0.65 + 0.35 * budget);
    this.skiGroup.visible = ((camX + 355) ** 2 + (camZ + 820) ** 2) <= skiDist * skiDist && inCone;
    this.mistInst.visible = dSq <= 750 * 750 && inCone;

    const mDistSq = (camX - ALPINE_MARSH.x) ** 2 + (camZ - ALPINE_MARSH.z) ** 2;
    const marshInView = mDistSq <= 68 * 68 || frustum.intersectsSphere(this.marshSphere);
    this.marshWaterMesh.visible = mDistSq <= (this.isMobile ? 420 : 700) ** 2 && marshInView;
    this.marshPropsGroup.visible = mDistSq <= (this.isMobile ? 160 : 240) ** 2 && marshInView;
    this.marshBubbles.update(dt, mDistSq, marshInView);

    const bScale = 0.4 + 0.6 * budget;
    const cCount = Math.max(8, Math.floor(this.maxClouds * bScale));
    this.cloudInst.count = cCount;
    this.mistInst.count = Math.max(8, Math.floor(this.maxMist * bScale));

    this.cloudAccum += dt;
    if (!this.isMobile || this.cloudAccum >= 0.085) {
      this.cloudAccum = 0;
      const t = this.skyUniforms.uTime.value;
      for (let i = 0; i < cCount; i++) {
        const c = this.clouds[i];
        const ang = c.baseAngle + t * c.speed;
        const bob = Math.sin(t * 0.25 + i) * 6;
        this.pos.set(c.anchorX + Math.cos(ang) * c.radius, c.baseY + bob, c.anchorZ + Math.sin(ang) * c.radius);
        this.scl.set(c.scaleX, c.scaleY, c.scaleX);
        this.mat4.compose(this.pos, this.quat, this.scl);
        this.cloudInst.setMatrixAt(i, this.mat4);
      }
      this.cloudInst.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.chunkVisTex.dispose();
    this.marshBubbles.dispose();
    this.res.dispose();
  }
}