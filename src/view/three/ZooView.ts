import * as THREE from 'three';
import type { NpcPersonSnapshot } from '../../model/world/TrafficAndNpcModel.ts';
import { ZOO_ENCLOSURES, ZOO_WALKWAYS, type ZooEnclosureDef } from '../../model/world/data/ZooLayout.ts';
import { DisposableGroup, mergeNormalizedGeos } from './DisposableGroup.ts';
import { populateZooHabitatProps } from './ZooHabitatProps.ts';

interface ZooGatePivot { readonly pivot: THREE.Group; readonly x: number; readonly z: number; readonly openAngle: number; angle: number; }

function pushBox(arr: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number, ry = 0): void {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry !== 0) g.rotateY(ry);
  g.translate(x, y, z);
  arr.push(g);
}

function flushMesh(group: THREE.Group, res: DisposableGroup, parts: THREE.BufferGeometry[], mat: THREE.Material, cast: boolean, receive: boolean, renderOrder = 0): void {
  if (parts.length === 0) return;
  const m = new THREE.Mesh(res.trackGeo(mergeNormalizedGeos(parts)), mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (renderOrder !== 0) m.renderOrder = renderOrder;
  group.add(m);
}

export class ZooView {
  public readonly group = new THREE.Group();
  private readonly res = new DisposableGroup();
  private readonly lanternGlowMat: THREE.MeshStandardMaterial;
  private readonly gates: ZooGatePivot[] = [];

  constructor() {
    this.group.name = 'city_zoo_view';
    const stoneMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x8b9099, roughness: 0.88, metalness: 0.0 }));
    const paverMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xa49e92, roughness: 0.86, metalness: 0.0 }));
    const cedarMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3a22, roughness: 0.82, metalness: 0.0 }));
    const ironMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x262f3b, roughness: 0.45, metalness: 0.65 }));
    const bannerMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.65, metalness: 0.0 }));
    const goldMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.45 }));
    const glassMat = this.res.trackMat(new THREE.MeshPhysicalMaterial({ color: 0xdff5ff, roughness: 0.05, metalness: 0.0, clearcoat: 1.0, transparent: true, opacity: 0.22, depthWrite: false }));
    this.lanternGlowMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfbbf24, emissiveIntensity: 1.65 }));

    const stoneParts: THREE.BufferGeometry[] = [];
    const paverParts: THREE.BufferGeometry[] = [];
    const cedarParts: THREE.BufferGeometry[] = [];
    const ironParts: THREE.BufferGeometry[] = [];
    const bannerParts: THREE.BufferGeometry[] = [];
    const goldParts: THREE.BufferGeometry[] = [];
    const glassParts: THREE.BufferGeometry[] = [];
    const glowParts: THREE.BufferGeometry[] = [];

    for (const w of ZOO_WALKWAYS) {
      const g = new THREE.PlaneGeometry(w.w, w.d, Math.max(1, Math.ceil(w.w / 4)), Math.max(1, Math.ceil(w.d / 4)));
      g.rotateX(-Math.PI / 2); g.translate(w.x, 0.03, w.z);
      paverParts.push(g);
    }
    const hub = new THREE.CylinderGeometry(4.2, 4.3, 0.02, 24);
    hub.translate(-41, 0.035, 63);
    stoneParts.push(hub);

    const addArch = (ax: number, az: number, alongZ: boolean): void => {
      const ry = alongZ ? Math.PI * 0.5 : 0;
      const cos = Math.cos(ry); const sin = Math.sin(ry);
      for (const sx of [-3.3, 3.3]) {
        const px = ax + sx * cos; const pz = az - sx * sin;
        pushBox(stoneParts, 0.72, 4.1, 0.72, px, 2.05, pz, ry);
        pushBox(cedarParts, 0.84, 0.25, 0.84, px, 4.15, pz, ry);
        pushBox(glowParts, 0.36, 0.36, 0.36, px, 4.46, pz, ry);
      }
      pushBox(cedarParts, 7.6, 0.42, 0.56, ax, 4.12, az, ry);
      pushBox(bannerParts, 5.2, 0.92, 0.36, ax, 4.78, az, ry);
      pushBox(goldParts, 5.4, 0.12, 0.42, ax, 5.26, az, ry);
    };
    addArch(-16.2, 63, true); addArch(-41, 38.2, false); addArch(-41, 109.8, false);

    for (const [bx, bz, rot] of [[-26, 60.4, 0], [-51.5, 60.4, 0], [-26, 65.6, Math.PI], [-51.5, 65.6, Math.PI], [-43.6, 45.0, Math.PI * 0.5], [-38.4, 81.5, -Math.PI * 0.5]] as const) {
      const cos = Math.cos(rot); const sin = Math.sin(rot);
      pushBox(cedarParts, 1.7, 0.08, 0.48, bx, 0.45, bz, rot);
      pushBox(cedarParts, 1.7, 0.36, 0.07, bx - 0.21 * sin, 0.74, bz - 0.21 * cos, rot);
      for (const sx of [-0.7, 0.7]) pushBox(ironParts, 0.08, 0.45, 0.44, bx + sx * cos, 0.22, bz - sx * sin, rot);
    }

    for (const [lx, lz] of [[-22, 60.3], [-37, 60.3], [-45, 60.3], [-68, 60.3], [-86, 60.3], [-37, 65.7], [-45, 65.7], [-68, 65.7], [-43.7, 46], [-38.3, 82], [-38.3, 94.5]] as const) {
      pushBox(ironParts, 0.14, 3.2, 0.14, lx, 1.6, lz);
      pushBox(glowParts, 0.34, 0.34, 0.34, lx, 3.25, lz);
    }

    const pushSeg = (x1: number, z1: number, x2: number, z2: number, e: ZooEnclosureDef): void => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.2) return;
      const cx = (x1 + x2) * 0.5; const cz = (z1 + z2) * 0.5;
      const horiz = Math.abs(x2 - x1) > Math.abs(z2 - z1);
      const w = horiz ? len : 0.14; const d = horiz ? 0.14 : len;
      if (e.fenceStyle === 'glass_predator' || e.fenceStyle === 'low_curb') {
        pushBox(stoneParts, horiz ? len : 0.26, 0.4, horiz ? 0.26 : len, cx, 0.2, cz);
        pushBox(glassParts, horiz ? len : 0.06, 0.85, horiz ? 0.06 : len, cx, 0.82, cz);
        pushBox(ironParts, w, 0.07, d, cx, 1.28, cz);
      } else {
        pushBox(cedarParts, w, 0.08, d, cx, 0.55, cz);
        pushBox(cedarParts, w, 0.08, d, cx, 1.08, cz);
      }
      const postH = e.fenceStyle === 'aviary_mesh' ? 6.2 : 1.34;
      const steps = Math.max(1, Math.round(len / 4.2));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        pushBox(e.fenceStyle === 'wood_rail' ? cedarParts : ironParts, 0.16, postH, 0.16, x1 + (x2 - x1) * t, postH * 0.5, z1 + (z2 - z1) * t);
      }
    };

    for (const e of ZOO_ENCLOSURES) {
      const gw = e.gate.width * 0.5;
      pushSeg(e.minX, e.minZ, e.maxX, e.minZ, e);
      if (e.gate.side === 's') { pushSeg(e.minX, e.maxZ, e.gate.x - gw, e.maxZ, e); pushSeg(e.gate.x + gw, e.maxZ, e.maxX, e.maxZ, e); }
      else pushSeg(e.minX, e.maxZ, e.maxX, e.maxZ, e);
      if (e.gate.side === 'w') { pushSeg(e.minX, e.minZ, e.minX, e.gate.z - gw, e); pushSeg(e.minX, e.gate.z + gw, e.minX, e.maxZ, e); }
      else pushSeg(e.minX, e.minZ, e.minX, e.maxZ, e);
      if (e.gate.side === 'e') { pushSeg(e.maxX, e.minZ, e.maxX, e.gate.z - gw, e); pushSeg(e.maxX, e.gate.z + gw, e.maxX, e.maxZ, e); }
      else pushSeg(e.maxX, e.minZ, e.maxX, e.maxZ, e);
      if (e.fenceStyle === 'aviary_mesh') {
        const w = e.maxX - e.minX; const cx = (e.minX + e.maxX) * 0.5;
        for (let z = e.minZ + 2; z < e.maxZ; z += 4.5) pushBox(ironParts, w, 0.12, 0.12, cx, 6.2, z);
      }
      this.addKeeperGate(e, cedarMat, goldMat, e.fenceStyle === 'wood_rail' ? cedarParts : ironParts, goldParts);
    }

    flushMesh(this.group, this.res, paverParts, paverMat, false, true);
    flushMesh(this.group, this.res, stoneParts, stoneMat, true, true);
    flushMesh(this.group, this.res, cedarParts, cedarMat, true, true);
    flushMesh(this.group, this.res, ironParts, ironMat, true, true);
    flushMesh(this.group, this.res, bannerParts, bannerMat, true, true);
    flushMesh(this.group, this.res, goldParts, goldMat, false, false);
    flushMesh(this.group, this.res, glowParts, this.lanternGlowMat, false, false);
    flushMesh(this.group, this.res, glassParts, glassMat, false, false, 12);
    populateZooHabitatProps(this.group, this.res);
  }

  private addKeeperGate(e: ZooEnclosureDef, cedar: THREE.Material, gold: THREE.Material, postParts: THREE.BufferGeometry[], goldParts: THREE.BufferGeometry[]): void {
    const g = e.gate; const half = g.width * 0.5; const horiz = g.side === 's';
    for (const s of [-half, half]) {
      pushBox(postParts, 0.22, 1.52, 0.22, horiz ? g.x + s : g.x, 0.76, horiz ? g.z : g.z + s);
      pushBox(goldParts, 0.26, 0.1, 0.26, horiz ? g.x + s : g.x, 1.54, horiz ? g.z : g.z + s);
    }
    const pivot = new THREE.Group();
    pivot.position.set(horiz ? g.x - half : g.x, 0, horiz ? g.z : g.z - half);
    const leafLen = g.width - 0.18; const off = leafLen * 0.5 + 0.09;
    this.res.addBox(pivot, horiz ? leafLen : 0.08, 1.06, horiz ? 0.08 : leafLen, horiz ? off : 0, 0.62, horiz ? 0 : off, cedar, false);
    this.res.addBox(pivot, 0.14, 0.12, 0.14, horiz ? leafLen - 0.08 : 0, 0.68, horiz ? 0 : leafLen - 0.08, gold, false);
    this.group.add(pivot);
    this.gates.push({ pivot, x: g.x, z: g.z, openAngle: g.side === 'e' ? -1.42 : 1.42, angle: 0 });
  }

  public update(timeSec: number, px = 0, pz = 0, npcs: readonly NpcPersonSnapshot[] = []): void {
    this.lanternGlowMat.emissiveIntensity = 1.55 + Math.sin(timeSec * 2.1) * 0.15;
    for (const gt of this.gates) {
      let open = Math.hypot(px - gt.x, pz - gt.z) < 3.4;
      if (!open) for (const n of npcs) if (Math.hypot(n.x - gt.x, n.z - gt.z) < 3.0) { open = true; break; }
      gt.angle += ((open ? gt.openAngle : 0) - gt.angle) * 0.14;
      gt.pivot.rotation.y = gt.angle;
    }
  }

  public dispose(): void { this.res.dispose(); }
}