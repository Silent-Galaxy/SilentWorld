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
  createGlacierIceMaterial,
  createMarshWaterMaterial,
  createWaterfallMaterial
} from './AlpineShaders.ts';
import { createAlpineCloudsAndMist, createWaterfallImpostorMesh, type CloudAgent } from './AlpineWaterImpostor.ts';
import { SHARED_WATER_SKY } from './StylizedWaterShader.ts';
import { createAlpineProxyMaterial } from './AlpineTerrainShader.ts';
import { DisposableGroup } from './DisposableGroup.ts';
import type { MaterialPalette } from './MaterialPalette.ts';
import type { SkyAtmosphere } from './SkyAtmosphere.ts';
import type { TexturePack } from './TextureLibrary.ts';
import { applyTreeSwayAndCurvature } from './TreeWindShader.ts';
import { createAlpineMarshBubbles, type WaterBubblesSystem } from './WaterBubblesSystem.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

export class AlpineMountainView {
  public readonly group = new THREE.Group();
  private readonly glacierMesh: THREE.Mesh;
  private readonly waterfallDetailGroup = new THREE.Group();
  private readonly waterfallImpostor: THREE.Mesh;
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
    const glacierMat = this.res.trackMat(createGlacierIceMaterial(textures.waterNor, textures.waterCaustics, SHARED_WATER_SKY), false);
    this.glacierMesh = new THREE.Mesh(this.res.trackGeo(buildSummitGlacierGeometry()), glacierMat);
    this.glacierMesh.userData.csmReady = true;
    this.glacierMesh.renderOrder = 10;

    const streamMat = this.res.trackMat(createWaterfallMaterial(textures.waterNor, textures.waterCaustics, SHARED_WATER_SKY, textures.waterFoam), false);
    const streamMesh = new THREE.Mesh(this.res.trackGeo(buildStreamAndWaterfallGeometry()), streamMat);
    streamMesh.userData.csmReady = true;
    streamMesh.renderOrder = 12;

    const foamMesh = new THREE.Mesh(this.res.trackGeo(buildPlungePoolFoamGeometry()), streamMat);
    foamMesh.userData.csmReady = true;
    foamMesh.renderOrder = 13;
    this.waterfallDetailGroup.add(streamMesh, foamMesh);
    this.waterfallImpostor = createWaterfallImpostorMesh(this.res);

    const inflowNode = ALPINE_STREAM_PATH[ALPINE_STREAM_PATH.length - 1];
    const inflowPos = new THREE.Vector2(inflowNode.x, inflowNode.z);
    const marshMat = this.res.trackMat(createMarshWaterMaterial(textures.waterNor, SHARED_WATER_SKY, textures.waterCaustics, inflowPos, textures.marshAlgae, textures.waterFoam), false);
    this.marshWaterMesh = new THREE.Mesh(this.res.trackGeo(buildMarshWaterGeometry()), marshMat);
    this.marshWaterMesh.name = 'alpine_marsh_water';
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
    this.group.add(
      proxyMesh, this.glacierMesh, this.waterfallDetailGroup, this.waterfallImpostor,
      this.cragsGroup, this.stairGroup, this.roadRailGroup, this.skiGroup,
      this.marshWaterMesh, this.marshPropsGroup
    );

    const skyFx = createAlpineCloudsAndMist(this.res, cloudTex, this.isMobile);
    this.cloudInst = skyFx.cloudInst;
    this.mistInst = skyFx.mistInst;
    this.clouds = skyFx.clouds;
    this.maxClouds = skyFx.maxClouds;
    this.maxMist = skyFx.maxMist;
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
    _atmosphere: SkyAtmosphere, chunkGroups: ReadonlyMap<string, THREE.Group>
  ): void {
    this.syncChunkVisibility(chunkGroups);

    const dSq = (camX - ALPINE_PEAK.x) ** 2 + (camZ - ALPINE_PEAK.z) ** 2;
    const bScale = 0.58 + 0.42 * budget;
    const inCone = dSq <= 320 * 320 || frustum.intersectsSphere(this.cullSphere);
    const glacierDist = (this.isMobile ? 620 : 920) * bScale;
    this.glacierMesh.visible = dSq <= glacierDist * glacierDist && inCone;
    const wfDetailDist = (this.isMobile ? 235 : 335) * bScale;
    const wfImpMin = this.isMobile ? 195 : 285;
    const wfImpMax = (this.isMobile ? 510 : 660) * bScale;
    this.waterfallDetailGroup.visible = dSq <= wfDetailDist * wfDetailDist && inCone;
    this.waterfallImpostor.visible = dSq > wfImpMin * wfImpMin && dSq <= wfImpMax * wfImpMax && inCone;
    const cragDist = (this.isMobile ? 155 : 230) * bScale;
    this.cragsGroup.visible = dSq <= cragDist * cragDist && inCone;
    const stairDist = (this.isMobile ? 140 : 210) * bScale;
    this.stairGroup.visible = ((camX + 165) ** 2 + (camZ + 805) ** 2) <= stairDist * stairDist && inCone;
    const roadDist = (this.isMobile ? 195 : 290) * bScale;
    this.roadRailGroup.visible = dSq <= (roadDist + 100) ** 2 && inCone;
    const skiDist = (this.isMobile ? 185 : 270) * bScale;
    this.skiGroup.visible = ((camX + 355) ** 2 + (camZ + 820) ** 2) <= skiDist * skiDist && inCone;
    const mistDist = (this.isMobile ? 280 : 420) * bScale;
    this.mistInst.visible = dSq <= mistDist * mistDist && inCone;
    this.cloudInst.visible = dSq <= (this.isMobile ? 760 : 1050) ** 2 && (inCone || frustum.intersectsSphere(this.rangeSphere));

    const mDistSq = (camX - ALPINE_MARSH.x) ** 2 + (camZ - ALPINE_MARSH.z) ** 2;
    const marshInView = mDistSq <= 68 * 68 || frustum.intersectsSphere(this.marshSphere);
    const marshWaterDist = (this.isMobile ? 195 : 270) * bScale;
    this.marshWaterMesh.visible = mDistSq <= marshWaterDist * marshWaterDist && marshInView;
    this.marshPropsGroup.visible = mDistSq <= (this.isMobile ? 130 : 195) ** 2 && marshInView;
    this.marshBubbles.update(dt, mDistSq, marshInView);

    const cCount = Math.min(this.maxClouds, Math.max(4, Math.floor(this.maxClouds * (0.4 + 0.6 * budget))));
    this.cloudInst.count = cCount;
    this.mistInst.count = Math.min(this.maxMist, Math.max(2, Math.floor(this.maxMist * (0.4 + 0.6 * budget))));
    if (!this.cloudInst.visible) return;

    this.cloudAccum += dt;
    if (!this.isMobile || this.cloudAccum >= 0.085) {
      this.cloudAccum = 0;
      const t = SHARED_WATER_SKY.uTime.value;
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