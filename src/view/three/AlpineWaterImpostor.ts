import * as THREE from 'three';
import { ALPINE_STREAM_PATH } from '../../model/world/AlpineMountainData.ts';
import { sampleTerrainHeight } from '../../model/world/TerrainSampler.ts';
import { createCloudMistMaterial } from './AlpineShaders.ts';
import type { DisposableGroup } from './DisposableGroup.ts';
import { SHARED_WATER_SKY } from './StylizedWaterShader.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

export interface CloudAgent {
  readonly anchorX: number;
  readonly anchorZ: number;
  readonly baseAngle: number;
  readonly radius: number;
  readonly baseY: number;
  readonly speed: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

function buildImpostorTexture(res: DisposableGroup): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, 'rgba(186,238,255,0.08)');
    grad.addColorStop(0.18, 'rgba(214,246,255,0.78)');
    grad.addColorStop(0.55, 'rgba(235,250,255,0.88)');
    grad.addColorStop(0.86, 'rgba(210,244,255,0.65)');
    grad.addColorStop(1.0, 'rgba(186,238,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 128);
    ctx.globalCompositeOperation = 'destination-in';
    const sideFade = ctx.createLinearGradient(0, 0, 64, 0);
    sideFade.addColorStop(0.0, 'rgba(0,0,0,0)');
    sideFade.addColorStop(0.24, 'rgba(0,0,0,1)');
    sideFade.addColorStop(0.76, 'rgba(0,0,0,1)');
    sideFade.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = sideFade;
    ctx.fillRect(0, 0, 64, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return res.trackTex(tex);
}

export function createWaterfallImpostorMesh(res: DisposableGroup): THREE.Mesh {
  const dropIndices = [3, 6, 10] as const;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  let vBase = 0;

  for (const di of dropIndices) {
    const a = ALPINE_STREAM_PATH[di - 1];
    const b = ALPINE_STREAM_PATH[di];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.max(0.1, Math.hypot(dx, dz));
    const ux = dx / len;
    const uz = dz / len;
    const rx = -uz;
    const rz = ux;
    const hw = b.width * 0.86;
    const ay = Math.max(sampleTerrainHeight(a.x, a.z) + 2.6, a.y + 1.8);
    const by = Math.max(sampleTerrainHeight(b.x, b.z) + 1.8, b.y + 1.2);
    const mx = (a.x + b.x) * 0.5 + ux * 4.2;
    const mz = (a.z + b.z) * 0.5 + uz * 4.2;
    const my = (ay + by) * 0.5 + 1.6;

    pos.push(
      a.x - rx * hw, ay, a.z - rz * hw,
      a.x + rx * hw, ay, a.z + rz * hw,
      mx - rx * hw, my, mz - rz * hw,
      mx + rx * hw, my, mz + rz * hw,
      b.x - rx * hw * 1.15, by, b.z - rz * hw * 1.15,
      b.x + rx * hw * 1.15, by, b.z + rz * hw * 1.15
    );
    uvs.push(0, 0, 1, 0, 0, 0.5, 1, 0.5, 0, 1, 1, 1);
    idx.push(vBase, vBase + 1, vBase + 2, vBase + 1, vBase + 3, vBase + 2);
    idx.push(vBase + 2, vBase + 3, vBase + 4, vBase + 3, vBase + 5, vBase + 4);
    vBase += 6;
  }

  const geo = res.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();

  const mat = res.trackMat(applyWorldCurvature(new THREE.MeshBasicMaterial({
    map: buildImpostorTexture(res),
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    side: THREE.DoubleSide
  })));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 11;
  return mesh;
}

export function createAlpineCloudsAndMist(
  res: DisposableGroup,
  cloudTex: THREE.Texture,
  isMobile: boolean
): {
  cloudInst: THREE.InstancedMesh;
  mistInst: THREE.InstancedMesh;
  clouds: CloudAgent[];
  maxClouds: number;
  maxMist: number;
} {
  const cloudMat = res.trackMat(createCloudMistMaterial(cloudTex, SHARED_WATER_SKY), false);
  const maxClouds = isMobile ? 8 : 20;
  const cloudGeo = res.trackGeo(new THREE.PlaneGeometry(1, 1));
  const cloudMeta = new Float32Array(maxClouds * 4);
  const clouds: CloudAgent[] = [];
  for (let i = 0; i < maxClouds; i++) {
    const along = i / Math.max(1, maxClouds - 1);
    clouds.push({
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
  const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, maxClouds);
  cloudInst.frustumCulled = true;
  cloudInst.userData.csmReady = true;
  cloudInst.renderOrder = 35;

  const maxMist = isMobile ? 6 : 14;
  const mistGeo = res.trackGeo(new THREE.PlaneGeometry(1, 1));
  mistGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(-190, 140, -780), 340);
  const mistInst = new THREE.InstancedMesh(mistGeo, cloudMat, maxMist);
  mistInst.frustumCulled = true;
  mistInst.userData.csmReady = true;
  mistInst.renderOrder = 34;

  return { cloudInst, mistInst, clouds, maxClouds, maxMist };
}