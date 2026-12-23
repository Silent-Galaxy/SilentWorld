import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { buildBubbleSpriteCanvas } from './WaterProceduralTextures.ts';
import { applyWorldCurvature, CURVE_UNIFORMS } from './WorldCurveShader.ts';

export interface BubbleSpec {
  readonly x: number;
  readonly z: number;
  readonly baseY: number;
  readonly topY: number;
  readonly speed: number;
  readonly scale: number;
  readonly phase: number;
  readonly wobble: number;
  readonly hasRing: boolean;
}

let sharedBubbleSprite: THREE.CanvasTexture | null = null;
export function getSharedBubbleSpriteTex(): THREE.CanvasTexture {
  if (!sharedBubbleSprite) {
    sharedBubbleSprite = new THREE.CanvasTexture(buildBubbleSpriteCanvas());
    sharedBubbleSprite.needsUpdate = true;
  }
  return sharedBubbleSprite;
}

const BUBBLE_VERT = `
attribute float aSize;
uniform float uPixelRatio;
uniform vec3 uCamPos;
uniform float uPlanetRadius;
varying float vShimmer;
void main() {
  vec4 wPos = modelMatrix * vec4(position, 1.0);
  vec2 dH = wPos.xz - uCamPos.xz;
  wPos.y -= dot(dH, dH) / (2.0 * uPlanetRadius);
  vShimmer = position.x * 0.7 + position.y * 1.1 + position.z * 0.5;
  vec4 mvPos = viewMatrix * wPos;
  gl_PointSize = clamp(aSize * uPixelRatio * (175.0 / max(0.32, -mvPos.z)), 1.5, 52.0);
  gl_Position = projectionMatrix * mvPos;
}`;

const BUBBLE_FRAG = `
uniform sampler2D uSprite;
uniform vec3 uColor;
uniform float uOpacity;
varying float vShimmer;
void main() {
  vec4 tex = texture2D(uSprite, gl_PointCoord);
  float a = tex.a * uOpacity;
  if (a < 0.015) discard;
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = length(c);
  float irid = 0.5 + 0.5 * sin(r * 9.0 + vShimmer + c.x * 2.4);
  vec3 tint = mix(uColor, vec3(0.84, 0.98, 1.0), smoothstep(0.45, 0.92, r) * (0.35 + 0.35 * irid));
  gl_FragColor = vec4(mix(tint * tex.rgb, vec3(1.0), tex.a * 0.14), a);
}`;

export function createBubblePointsMaterial(colorHex: number, opacity = 0.92): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSprite: { value: getSharedBubbleSpriteTex() },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.35) },
      uCamPos: CURVE_UNIFORMS.uCamPos,
      uPlanetRadius: CURVE_UNIFORMS.uPlanetRadius
    },
    vertexShader: BUBBLE_VERT,
    fragmentShader: BUBBLE_FRAG,
    transparent: true,
    depthWrite: false
  });
}

export class WaterBubblesSystem {
  public readonly group = new THREE.Group();
  private readonly points: THREE.Points;
  private readonly pointGeo: THREE.BufferGeometry;
  private readonly pointMat: THREE.ShaderMaterial;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly ringMesh: THREE.InstancedMesh | null;
  private readonly ringGeo: THREE.BufferGeometry | null = null;
  private readonly ringMat: THREE.MeshBasicMaterial | null = null;
  private readonly specs: BubbleSpec[];
  private readonly mat4 = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scl = new THREE.Vector3();
  private readonly isMobile = isMobileDevice();
  private readonly maxDistSq: number;
  private clock = 0;
  private accum = 0;

  constructor(specs: BubbleSpec[], colorHex: number, maxDist: number, withRings: boolean) {
    this.specs = specs;
    this.maxDistSq = maxDist * maxDist;
    const count = specs.length;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) sizes[i] = specs[i].scale * 0.11;

    this.pointGeo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(positions, 3);
    this.pointGeo.setAttribute('position', this.posAttr);
    this.pointGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.pointMat = createBubblePointsMaterial(colorHex, 0.92);

    this.points = new THREE.Points(this.pointGeo, this.pointMat);
    this.points.frustumCulled = false;
    this.points.userData.csmReady = true;
    this.points.renderOrder = 14;
    this.group.add(this.points);

    const anyRings = withRings && specs.some((s) => s.hasRing);
    if (anyRings) {
      this.ringGeo = new THREE.RingGeometry(0.11, 0.16, 14);
      this.ringGeo.rotateX(-Math.PI / 2);
      this.ringMat = applyWorldCurvature(new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        side: THREE.DoubleSide
      }));
      this.ringMesh = new THREE.InstancedMesh(this.ringGeo, this.ringMat, count);
      this.ringMesh.frustumCulled = false;
      this.ringMesh.castShadow = false;
      this.ringMesh.userData.csmReady = true;
      this.ringMesh.renderOrder = 14;
      this.group.add(this.ringMesh);
    } else {
      this.ringMesh = null;
    }
    this.stepInstances(0);
  }

  private stepInstances(t: number): void {
    const arr = this.posAttr.array as Float32Array;
    for (let i = 0; i < this.specs.length; i++) {
      const b = this.specs[i];
      const cycle = (t * b.speed + b.phase) % 1;
      const span = Math.max(0.1, b.topY - b.baseY);
      const activeSpan = b.hasRing ? (cycle < 0.72 ? cycle / 0.72 : -1) : cycle;
      const k = i * 3;
      if (activeSpan >= 0) {
        arr[k] = b.x + Math.sin(t * 2.5 + b.phase * 9) * b.wobble;
        arr[k + 1] = b.baseY + activeSpan * span;
        arr[k + 2] = b.z + Math.cos(t * 2.2 + b.phase * 7) * b.wobble;
      } else {
        arr[k] = b.x;
        arr[k + 1] = b.baseY - 20;
        arr[k + 2] = b.z;
      }

      if (this.ringMesh) {
        if (b.hasRing && cycle >= 0.72) {
          const rt = (cycle - 0.72) / 0.28;
          const rScale = b.scale * (0.7 + rt * 2.8) * (1 - rt * 0.15);
          this.pos.set(b.x, b.topY + 0.015, b.z);
          this.scl.set(rScale, 1, rScale);
        } else {
          this.pos.set(b.x, b.topY, b.z);
          this.scl.setScalar(0.0001);
        }
        this.mat4.compose(this.pos, this.quat, this.scl);
        this.ringMesh.setMatrixAt(i, this.mat4);
      }
    }
    this.posAttr.needsUpdate = true;
    if (this.ringMesh) this.ringMesh.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number, distSq: number, inView: boolean): void {
    const vis = inView && distSq <= this.maxDistSq;
    this.group.visible = vis;
    if (!vis) return;
    this.clock += dt;
    this.accum += dt;
    const minStep = this.isMobile || distSq > 900 ? 0.036 : 0;
    if (this.accum < minStep) return;
    this.accum = 0;
    this.stepInstances(this.clock);
  }

  public dispose(): void {
    this.pointGeo.dispose();
    this.pointMat.dispose();
    this.ringMesh?.dispose();
    this.ringGeo?.dispose();
    this.ringMat?.dispose();
  }
}

export { createAlpineMarshBubbles, createOasisLakeBubbles, createZooAquariumBubbles } from './WaterBubblePresets.ts';