import * as THREE from 'three';
import type { PlanetDef, PlanetSpacePlacement } from '../../model/creator/WorldOverrideOps.ts';
import type { TimeOfDay } from '../../model/world/WorldConfig.ts';
import {
  buildPlanetOrbitalNode,
  createPlanetGlobeTexture,
  createPreviewGhostMesh,
  disposePlanetOrbitalNode,
  type SpaceMarkerProjection,
  type SpaceOrbitalNode
} from './SpaceSystemVisuals.ts';
import { PLANET_RADIUS } from './WorldCurveShader.ts';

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
  private readonly scene: THREE.Scene;
  private readonly systemNodes = new Map<string, SpaceOrbitalNode>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly projTmp = new THREE.Vector3();
  private lastBlankState = false;
  private lastPlanetHex = '';
  private readonly starPoints: THREE.Points;
  private readonly activeSet = new Set<string>();
  private readonly previewGhost: ReturnType<typeof createPreviewGhostMesh>;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.earthTex = createPlanetGlobeTexture('#174e8a', 'rolling', false, 42077);
    this.cloudTex = createCloudTexture();
    this.earthMat = new THREE.MeshStandardMaterial({ map: this.earthTex, roughness: 0.9, metalness: 0.0 });
    this.earthMesh = new THREE.Mesh(new THREE.SphereGeometry(PLANET_RADIUS - 10, 48, 36), this.earthMat);
    this.earthMesh.userData.csmStatic = true;
    scene.add(this.earthMesh);

    const cloudMat = new THREE.MeshStandardMaterial({ map: this.cloudTex, transparent: true, opacity: 0.72, depthWrite: false });
    this.cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(PLANET_RADIUS + 480, 40, 28), cloudMat);
    scene.add(this.cloudMesh);

    this.atmosMat = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 } },
      vertexShader: `varying vec3 vNorm; varying vec3 vView;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vNorm = normalize(normalMatrix * normal); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uOpacity; varying vec3 vNorm; varying vec3 vView;
        void main() { float rim = pow(clamp(0.74 - abs(dot(vNorm, vView)), 0.0, 1.0), 2.8); gl_FragColor = vec4(0.32, 0.72, 1.0, rim * uOpacity); }`,
      side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    });
    this.atmosMesh = new THREE.Mesh(new THREE.SphereGeometry(PLANET_RADIUS + 1100, 40, 28), this.atmosMat);
    scene.add(this.atmosMesh);

    const starPos = new Float32Array(420 * 3);
    for (let i = 0; i < 420; i++) {
      const th = i * 2.39996;
      const r = 4600 + (i % 9) * 650;
      const ph = ((i * 73) % 100) / 100 * Math.PI * 0.75;
      starPos[i * 3] = Math.cos(th) * Math.sin(ph) * r;
      starPos[i * 3 + 1] = 1100 + Math.cos(ph) * r * 0.6;
      starPos[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starPoints = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe2e8f0, size: 14, sizeAttenuation: true, fog: false }));
    this.starPoints.frustumCulled = false;
    this.starPoints.visible = false;
    scene.add(this.starPoints);
    this.previewGhost = createPreviewGhostMesh(scene);
  }

  public update(
    camX: number, camY: number, camZ: number, _time: TimeOfDay, dt: number,
    allPlanets: readonly PlanetDef[] = [], blankPlanet = false, activeHex = '#4e7a52',
    spaceView = false, activePlanetId = 'earth', previewPlacement: (PlanetSpacePlacement & { skyHex: string }) | null = null,
    focusedPlanetId = activePlanetId
  ): void {
    if (blankPlanet !== this.lastBlankState || activeHex !== this.lastPlanetHex) {
      this.lastBlankState = blankPlanet;
      this.lastPlanetHex = activeHex;
      this.earthMat.map = blankPlanet ? null : this.earthTex;
      this.earthMat.color.set(blankPlanet ? activeHex : '#ffffff');
      this.earthMat.needsUpdate = true;
    }

    this.syncSystemPlanets(camY, dt, allPlanets, spaceView, activePlanetId, focusedPlanetId);
    this.previewGhost.update(previewPlacement, spaceView);

    const altFactor = spaceView ? 0 : Math.max(0, Math.min(1, (camY - 720) / 380));
    const visible = altFactor > 0.01;
    this.starPoints.visible = spaceView || camY > 820;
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

  private syncSystemPlanets(camY: number, dt: number, allPlanets: readonly PlanetDef[], spaceView: boolean, activePlanetId: string, focusedPlanetId: string): void {
    this.activeSet.clear();
    const showInSky = spaceView || camY > 240;

    for (let i = 0; i < allPlanets.length; i++) {
      const p = allPlanets[i];
      this.activeSet.add(p.id);
      let node = this.systemNodes.get(p.id);
      const rad = p.space?.globeRadius ?? 110;
      const preset = p.surfacePreset ?? 'rolling';
      const orbitR = Math.max(240, Math.hypot(p.space?.x ?? 0, p.space?.z ?? 0));
      const key = `${p.skyHex}:${preset}:${p.blankBase}:${rad}:${orbitR}`;
      if (node && node.lastKey !== key) {
        disposePlanetOrbitalNode(this.scene, node);
        this.systemNodes.delete(p.id);
        node = undefined;
      }
      if (!node) {
        node = buildPlanetOrbitalNode(this.scene, p);
        this.systemNodes.set(p.id, node);
      }

      const isActive = p.id === activePlanetId;
      node.group.visible = spaceView || (showInSky && !isActive);
      node.orbitRing.visible = spaceView && orbitR > 120;
      node.activeRing.visible = spaceView && p.id === focusedPlanetId;

      const sp = p.space;
      const px = sp ? sp.x : Math.cos(i * 1.6) * (960 + i * 500);
      const py = sp ? (spaceView ? sp.y : 2100 + i * 160) : (spaceView ? 1400 : 2100);
      const pz = sp ? sp.z : Math.sin(i * 1.6) * (960 + i * 500);
      node.group.position.set(px, py, pz);
      node.sphere.rotation.y += dt * 0.08;
      if (node.activeRing.visible) node.activeRing.rotation.y -= dt * 0.35;
    }

    for (const [id, node] of this.systemNodes) {
      if (!this.activeSet.has(id)) {
        disposePlanetOrbitalNode(this.scene, node);
        this.systemNodes.delete(id);
      }
    }
  }

  public projectPlanetMarkers(
    planets: readonly PlanetDef[], activePlanetId: string, focusedPlanetId: string, defaultPlanetId: string,
    camera: THREE.Camera, dom: HTMLElement, camX: number, camY: number, camZ: number, out: SpaceMarkerProjection[]
  ): void {
    out.length = 0;
    const w = dom.clientWidth || window.innerWidth;
    const h = dom.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;

    for (let i = 0; i < planets.length; i++) {
      const p = planets[i];
      const node = this.systemNodes.get(p.id);
      if (!node) continue;
      const wp = node.group.position;
      const distM = Math.round(Math.hypot(wp.x - camX, wp.y - camY, wp.z - camZ));
      this.projTmp.copy(wp).project(camera);
      const inFront = this.projTmp.z < 1;
      let sx = (this.projTmp.x * 0.5 + 0.5) * w;
      let sy = (-this.projTmp.y * 0.5 + 0.5) * h - 18;
      if (!inFront) {
        sx = w - sx;
        sy = h - 72;
      }
      const pad = 74;
      const clamped = !inFront || sx < pad || sx > w - pad || sy < 72 || sy > h - 96;
      sx = Math.max(pad, Math.min(w - pad, sx));
      sy = Math.max(76, Math.min(h - 96, sy));
      out.push({
        id: p.id, name: p.name, preset: p.surfacePreset ?? 'rolling', skyHex: p.skyHex,
        gravityY: p.gravityY, blankBase: p.blankBase, isActive: p.id === activePlanetId,
        isFocused: p.id === focusedPlanetId, isDefault: p.id === defaultPlanetId,
        distM, sx, sy, inFront, clamped
      });
    }
  }

  public pickExtraPlanet(clientX: number, clientY: number, camera: THREE.Camera, dom: HTMLElement): string | null {
    const rect = dom.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, camera);
    const spheres: THREE.Object3D[] = [];
    for (const node of this.systemNodes.values()) {
      if (node.group.visible) spheres.push(node.sphere);
    }
    const hits = this.raycaster.intersectObjects(spheres, false);
    return hits.length > 0 ? (hits[0].object.userData.planetId as string) ?? null : null;
  }

  public dispose(): void {
    this.previewGhost.dispose();
    this.earthTex.dispose();
    this.cloudTex.dispose();
    this.earthMat.dispose();
    this.earthMesh.geometry.dispose();
    (this.cloudMesh.material as THREE.Material).dispose();
    this.cloudMesh.geometry.dispose();
    this.atmosMat.dispose();
    this.atmosMesh.geometry.dispose();
    this.starPoints.geometry.dispose();
    (this.starPoints.material as THREE.Material).dispose();
    for (const node of this.systemNodes.values()) disposePlanetOrbitalNode(this.scene, node);
    this.systemNodes.clear();
  }
}
