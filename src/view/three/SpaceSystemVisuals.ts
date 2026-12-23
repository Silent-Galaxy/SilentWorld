import * as THREE from 'three';
import type { PlanetDef, PlanetSpacePlacement, PlanetSurfacePreset } from '../../model/creator/WorldOverrideOps.ts';

export interface SpaceOrbitalNode {
  readonly group: THREE.Group;
  readonly sphere: THREE.Mesh;
  readonly halo: THREE.Mesh;
  readonly orbitRing: THREE.LineLoop;
  readonly activeRing: THREE.Mesh;
  readonly mat: THREE.MeshStandardMaterial;
  readonly haloMat: THREE.MeshBasicMaterial;
  lastKey: string;
}

export interface SpaceMarkerProjection {
  readonly id: string;
  readonly name: string;
  readonly preset: PlanetSurfacePreset;
  readonly skyHex: string;
  readonly gravityY: number;
  readonly blankBase: boolean;
  readonly isActive: boolean;
  readonly isFocused: boolean;
  readonly isDefault: boolean;
  readonly distM: number;
  readonly sx: number;
  readonly sy: number;
  readonly inFront: boolean;
  readonly clamped: boolean;
}

const PRESET_GROUND_HEX: Record<PlanetSurfacePreset, number> = {
  rolling: 0x4b8753,
  flat: 0x5c8d62,
  canyon: 0xc28a52,
  archipelago: 0x208ca6,
  alpine: 0x7c8d9e,
  earth_terrain: 0x3b8248
};

export function createPlanetGlobeTexture(skyHex: string, preset: PlanetSurfacePreset, blankBase: boolean, seed: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const gHex = blankBase ? `#${PRESET_GROUND_HEX[preset].toString(16).padStart(6, '0')}` : '#3f7c3b';
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#dbeafe');
  grad.addColorStop(0.18, blankBase ? skyHex : '#174e8a');
  grad.addColorStop(0.5, blankBase ? gHex : '#0c3568');
  grad.addColorStop(0.84, blankBase ? skyHex : '#174e8a');
  grad.addColorStop(1, '#dce9f5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  for (let i = 0; i < 42; i++) {
    const x = ((i * 67 + (seed % 97)) % 236) + 10;
    const y = ((i * 41 + (seed % 53)) % 92) + 18;
    const rx = 10 + ((i * 23) % 26);
    const ry = 6 + ((i * 13) % 14);
    ctx.fillStyle = i % 3 === 0 ? '#a8925d' : gHex;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (i * 0.5) % Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function createOrbitLoop(radius: number, colorHex: number, opacity: number): THREE.LineLoop {
  const segs = 96;
  const pts: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(Math.cos(a) * radius, 0, Math.sin(a) * radius);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity, fog: false });
  return new THREE.LineLoop(geo, mat);
}

export function buildPlanetOrbitalNode(scene: THREE.Scene, p: PlanetDef): SpaceOrbitalNode {
  const rad = p.space?.globeRadius ?? 110;
  const preset = p.surfacePreset ?? 'rolling';
  const group = new THREE.Group();
  const tex = createPlanetGlobeTexture(p.skyHex, preset, p.blankBase, p.seed);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.78,
    metalness: 0.0,
    fog: false
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(rad, 32, 24), mat);
  sphere.userData.planetId = p.id;

  const haloMat = new THREE.MeshBasicMaterial({
    color: p.skyHex,
    transparent: true,
    opacity: 0.28,
    side: THREE.BackSide,
    fog: false
  });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(rad * 1.18, 24, 18), haloMat);

  const ringGeo = new THREE.RingGeometry(rad * 1.32, rad * 1.44, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    fog: false
  });
  const activeRing = new THREE.Mesh(ringGeo, ringMat);
  activeRing.rotation.z = 0.14;
  activeRing.visible = false;

  const orbitR = Math.max(240, Math.hypot(p.space?.x ?? 0, p.space?.z ?? 0));
  const orbitRing = createOrbitLoop(orbitR, 0x38bdf8, 0.22);
  orbitRing.position.set(0, p.space?.y ?? 1400, 0);

  group.add(sphere, halo, activeRing);
  scene.add(group, orbitRing);
  return {
    group, sphere, halo, orbitRing, activeRing, mat, haloMat,
    lastKey: `${p.skyHex}:${preset}:${p.blankBase}:${rad}:${orbitR}`
  };
}

export function disposePlanetOrbitalNode(scene: THREE.Scene, node: SpaceOrbitalNode): void {
  scene.remove(node.group, node.orbitRing);
  node.sphere.geometry.dispose();
  node.halo.geometry.dispose();
  node.activeRing.geometry.dispose();
  (node.activeRing.material as THREE.Material).dispose();
  node.orbitRing.geometry.dispose();
  (node.orbitRing.material as THREE.Material).dispose();
  node.mat.map?.dispose();
  node.mat.dispose();
  node.haloMat.dispose();
}

export function createPreviewGhostMesh(scene: THREE.Scene): {
  mesh: THREE.Mesh;
  ring: THREE.LineLoop;
  update(preview: (PlanetSpacePlacement & { skyHex: string }) | null, spaceView: boolean): void;
  dispose(): void;
} {
  const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.55, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat);
  mesh.visible = false;
  const ring = createOrbitLoop(1, 0x38bdf8, 0.4);
  ring.visible = false;
  scene.add(mesh, ring);

  return {
    mesh,
    ring,
    update(preview, spaceView): void {
      const show = Boolean(preview && spaceView);
      mesh.visible = show;
      ring.visible = show;
      if (!preview || !show) return;
      mesh.position.set(preview.x, preview.y, preview.z);
      mesh.scale.setScalar(preview.globeRadius);
      mat.color.set(preview.skyHex);
      const r = Math.max(120, Math.hypot(preview.x, preview.z));
      ring.position.set(0, preview.y, 0);
      ring.scale.set(r, 1, r);
    },
    dispose(): void {
      scene.remove(mesh, ring);
      mesh.geometry.dispose();
      mat.dispose();
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
    }
  };
}
