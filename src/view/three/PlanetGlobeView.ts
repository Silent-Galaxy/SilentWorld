import * as THREE from 'three';
import type { TimeOfDay } from '../../model/world/WorldConfig.ts';
import { PLANET_RADIUS } from './WorldCurveShader.ts';

function createEarthTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#447e3c');
  grad.addColorStop(0.18, '#174e8a');
  grad.addColorStop(0.5, '#0c3568');
  grad.addColorStop(0.85, '#174e8a');
  grad.addColorStop(1, '#dce9f5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Top polar landmass cap directly beneath city chunks + scattered continents
  ctx.fillStyle = '#3f7c3b';
  ctx.fillRect(0, 0, 512, 24);
  for (let i = 0; i < 65; i++) {
    const x = ((i * 89) % 480) + 16;
    const y = ((i * 53) % 190) + 22;
    const rx = 18 + ((i * 31) % 48);
    const ry = 10 + ((i * 19) % 26);
    ctx.fillStyle = i % 3 === 0 ? '#9f8f5c' : '#3a7538';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (i * 0.4) % Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createCloudTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.clearRect(0, 0, 256, 128);
  for (let i = 0; i < 120; i++) {
    const x = (i * 47) % 256;
    const y = 20 + ((i * 31) % 92);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, 16 + (i % 18), 5 + (i % 7), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export class PlanetGlobeView {
  private readonly earthTex: THREE.CanvasTexture;
  private readonly cloudTex: THREE.CanvasTexture;
  private readonly earthMat: THREE.MeshStandardMaterial;
  private readonly earthMesh: THREE.Mesh;
  private readonly cloudMesh: THREE.Mesh;
  private readonly atmosMat: THREE.ShaderMaterial;
  private readonly atmosMesh: THREE.Mesh;
  private cloudSpin = 0;

  constructor(scene: THREE.Scene) {
    this.earthTex = createEarthTexture();
    this.cloudTex = createCloudTexture();

    this.earthMat = new THREE.MeshStandardMaterial({
      map: this.earthTex,
      roughness: 0.9,
      metalness: 0.05
    });
    this.earthMesh = new THREE.Mesh(new THREE.SphereGeometry(PLANET_RADIUS - 10, 64, 48), this.earthMat);
    this.earthMesh.userData.csmStatic = true;
    scene.add(this.earthMesh);

    const cloudMat = new THREE.MeshStandardMaterial({
      map: this.cloudTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    this.cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(PLANET_RADIUS + 480, 48, 36), cloudMat);
    scene.add(this.cloudMesh);

    this.atmosMat = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 } },
      vertexShader: `varying vec3 vNorm; varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNorm = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uOpacity; varying vec3 vNorm; varying vec3 vView;
        void main() {
          float rim = pow(clamp(0.74 - abs(dot(vNorm, vView)), 0.0, 1.0), 2.8);
          gl_FragColor = vec4(0.32, 0.72, 1.0, rim * uOpacity);
        }`,
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.atmosMesh = new THREE.Mesh(new THREE.SphereGeometry(PLANET_RADIUS + 1100, 48, 36), this.atmosMat);
    scene.add(this.atmosMesh);
  }

  public update(camX: number, camY: number, camZ: number, _time: TimeOfDay, dt: number): void {
    const altFactor = Math.max(0, Math.min(1, (camY - 120) / 360));
    const visible = altFactor > 0.01;
    this.earthMesh.visible = visible;
    this.cloudMesh.visible = visible;
    this.atmosMesh.visible = visible;
    if (!visible) return;

    this.cloudSpin += dt * 0.008;
    const centerY = -PLANET_RADIUS;

    this.earthMesh.position.set(camX, centerY, camZ);
    this.earthMesh.rotation.set(camZ / PLANET_RADIUS, 0, -camX / PLANET_RADIUS, 'YXZ');

    this.cloudMesh.position.set(camX, centerY, camZ);
    this.cloudMesh.rotation.set(camZ / PLANET_RADIUS, this.cloudSpin, -camX / PLANET_RADIUS, 'YXZ');
    (this.cloudMesh.material as THREE.MeshStandardMaterial).opacity = altFactor * 0.65;

    this.atmosMesh.position.set(camX, centerY, camZ);
    this.atmosMat.uniforms.uOpacity.value = altFactor * 0.9;
  }

  public dispose(): void {
    this.earthTex.dispose();
    this.cloudTex.dispose();
    this.earthMat.dispose();
    this.earthMesh.geometry.dispose();
    (this.cloudMesh.material as THREE.Material).dispose();
    this.cloudMesh.geometry.dispose();
    this.atmosMat.dispose();
    this.atmosMesh.geometry.dispose();
  }
}