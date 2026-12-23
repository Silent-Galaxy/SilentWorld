import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import type { SkyAtmosphere } from './SkyAtmosphere.ts';
import { getSharedBubbleSpriteTex } from './WaterBubblesSystem.ts';
import { buildUnderwaterGlowCanvas } from './WaterProceduralTextures.ts';

const POINT_VERT = `
attribute float aSize;
attribute float aAlpha;
uniform float uPixelRatio;
varying float vAlpha;
void main() {
  vAlpha = aAlpha;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(aSize * uPixelRatio * (180.0 / max(0.35, -mvPos.z)), 1.5, 56.0);
  gl_Position = projectionMatrix * mvPos;
}`;

const POINT_FRAG = `
uniform sampler2D uSprite;
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;
void main() {
  vec4 tex = texture2D(uSprite, gl_PointCoord);
  float a = tex.a * vAlpha * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor * tex.rgb, a);
}`;

interface PointLayer {
  readonly points: THREE.Points;
  readonly geo: THREE.BufferGeometry;
  readonly mat: THREE.ShaderMaterial;
  readonly posAttr: THREE.BufferAttribute;
  readonly seeds: Float32Array;
  readonly count: number;
}

function createLayer(
  scene: THREE.Scene,
  count: number,
  sprite: THREE.Texture,
  isPlume: boolean,
  additive: boolean
): PointLayer {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  const seeds = new Float32Array(count * 3);
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.25);

  for (let i = 0; i < count; i++) {
    if (isPlume) {
      seeds[i * 3] = (Math.random() - 0.5) * 18.0;
      seeds[i * 3 + 1] = 0.14 + Math.random() * 2.1;
      seeds[i * 3 + 2] = (Math.random() - 0.5) * 18.0;
      sizes[i] = 1.6 + Math.random() * 2.2;
      alphas[i] = 0.35 + Math.random() * 0.45;
    } else {
      const r = Math.random();
      seeds[i * 3] = (Math.random() - 0.5) * 10.0;
      seeds[i * 3 + 1] = (Math.random() - 0.5) * 6.5;
      seeds[i * 3 + 2] = (Math.random() - 0.5) * 10.0;
      if (r < 0.72) {
        sizes[i] = 0.08 + Math.random() * 0.12;
        alphas[i] = 0.55 + Math.random() * 0.38;
      } else if (r < 0.92) {
        sizes[i] = 0.24 + Math.random() * 0.26;
        alphas[i] = 0.42 + Math.random() * 0.34;
      } else {
        sizes[i] = 0.65 + Math.random() * 0.65;
        alphas[i] = 0.20 + Math.random() * 0.22;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSprite: { value: sprite },
      uColor: { value: new THREE.Color(0xd2f7ff) },
      uOpacity: { value: isPlume ? 0.62 : 0.92 },
      uPixelRatio: { value: pixelRatio }
    },
    vertexShader: POINT_VERT,
    fragmentShader: POINT_FRAG,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  points.userData.csmReady = true;
  points.renderOrder = isPlume ? 19 : 21;
  scene.add(points);
  return { points, geo, mat, posAttr, seeds, count };
}

export class UnderwaterEffects {
  private readonly glowTex: THREE.CanvasTexture;
  private readonly bubbles: PointLayer;
  private readonly plume: PointLayer;
  private clock = 0;

  constructor(scene: THREE.Scene) {
    const mobile = isMobileDevice();
    this.glowTex = new THREE.CanvasTexture(buildUnderwaterGlowCanvas());
    this.bubbles = createLayer(scene, mobile ? 120 : 240, getSharedBubbleSpriteTex(), false, false);
    this.plume = createLayer(scene, mobile ? 55 : 110, this.glowTex, true, true);
  }

  public update(snap: WorldSnapshot, dt: number, atmosphere: SkyAtmosphere): void {
    const subDepth = snap.waterKind !== 'none' ? snap.waterSurfaceY - snap.camY : -1;
    const underwater = subDepth > 0.02;
    atmosphere.setUnderwaterState(underwater, snap.waterKind, subDepth);
    this.bubbles.points.visible = underwater;
    this.plume.points.visible = underwater;
    if (!underwater) return;

    this.clock += dt;
    const isMarsh = snap.waterKind === 'marsh';
    const isStream = snap.waterKind === 'stream';
    const surfaceFade = Math.min(1, Math.max(0.15, (subDepth - 0.01) / 0.14));
    this.bubbles.mat.uniforms.uColor.value.setHex(isMarsh ? 0xa3b875 : isStream ? 0xeafcff : 0xe4faff);
    this.bubbles.mat.uniforms.uOpacity.value = (isMarsh ? 0.65 : 0.94) * surfaceFade;
    this.plume.mat.uniforms.uColor.value.setHex(isMarsh ? 0x627c3d : isStream ? 0xaef2ff : 0x9aeaff);
    this.plume.mat.uniforms.uOpacity.value = (isMarsh ? 0.22 : 0.68) * surfaceFade;

    const bArr = this.bubbles.posAttr.array as Float32Array;
    const rise = isMarsh ? 0.28 : isStream ? 1.1 : 0.78;
    const maxRelY = Math.min(3.2, snap.waterSurfaceY - snap.camY - 0.05);
    for (let i = 0; i < this.bubbles.count; i++) {
      const k = i * 3;
      this.bubbles.seeds[k + 1] += rise * dt;
      if (this.bubbles.seeds[k + 1] > maxRelY) this.bubbles.seeds[k + 1] = -3.2 + (i % 7) * 0.25;
      const by = snap.camY + this.bubbles.seeds[k + 1];
      bArr[k] = snap.camX + this.bubbles.seeds[k] + Math.sin(this.clock * 1.9 + i) * 0.14;
      bArr[k + 1] = by < snap.waterSurfaceY - 0.04 ? by : snap.camY - 99;
      bArr[k + 2] = snap.camZ + this.bubbles.seeds[k + 2] + Math.cos(this.clock * 1.7 + i) * 0.14;
    }
    this.bubbles.posAttr.needsUpdate = true;

    const pArr = this.plume.posAttr.array as Float32Array;
    for (let i = 0; i < this.plume.count; i++) {
      const k = i * 3;
      pArr[k] = snap.camX + this.plume.seeds[k] + Math.sin(this.clock * 0.45 + i * 0.7) * 0.65;
      pArr[k + 1] = snap.waterSurfaceY - this.plume.seeds[k + 1] + Math.cos(this.clock * 0.6 + i) * 0.12;
      pArr[k + 2] = snap.camZ + this.plume.seeds[k + 2] + Math.cos(this.clock * 0.4 + i * 0.5) * 0.65;
    }
    this.plume.posAttr.needsUpdate = true;
  }

  public dispose(): void {
    for (const l of [this.bubbles, this.plume]) {
      l.points.parent?.remove(l.points);
      l.geo.dispose();
      l.mat.dispose();
    }
    this.glowTex.dispose();
  }
}