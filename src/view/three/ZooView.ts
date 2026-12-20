import * as THREE from 'three';
import type { NpcPersonSnapshot } from '../../model/world/TrafficAndNpcModel.ts';
import { ZOO_ENCLOSURES, ZOO_WALKWAYS, type ZooEnclosureDef } from '../../model/world/data/ZooLayout.ts';
import { DisposableGroup, mergeNormalizedGeos, scaleBoxUvs, scalePlaneUvs } from './DisposableGroup.ts';
import type { TexturePack } from './TextureLibrary.ts';
import type { MaterialPalette } from './MaterialPalette.ts';
import { populateZooHabitatProps } from './ZooHabitatProps.ts';
import { ZooSkyAquarium } from './ZooSkyAquarium.ts';
import { ZooAquariumSchool } from './ZooAquariumSchool.ts';
import { createZooAquariumBubbles, type WaterBubblesSystem } from './WaterBubblesSystem.ts';

interface ZooGatePivot { readonly pivot: THREE.Group; readonly x: number; readonly z: number; readonly openAngle: number; angle: number; }

function pushBox(arr: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number, ry = 0): void {
  const g = scaleBoxUvs(new THREE.BoxGeometry(w, h, d), w, h, d, 2.2);
  if (ry !== 0) g.rotateY(ry);
  g.translate(x, y, z);
  arr.push(g);
}

function flushMesh(group: THREE.Group, res: DisposableGroup, parts: THREE.BufferGeometry[], mat: THREE.Material, cast: boolean, receive: boolean, renderOrder = 0, skipCsm = false): void {
  if (parts.length === 0) return;
  const m = new THREE.Mesh(res.trackGeo(mergeNormalizedGeos(parts)), mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (skipCsm) m.userData.csmReady = true;
  if (renderOrder !== 0) m.renderOrder = renderOrder;
  group.add(m);
}

export class ZooView {
  public readonly group = new THREE.Group();
  private readonly res = new DisposableGroup();
  private readonly lanternGlowMat: THREE.MeshStandardMaterial;
  private readonly gates: ZooGatePivot[] = [];
  private readonly instancedTrees: THREE.InstancedMesh[] = [];
  private readonly skyAquarium: ZooSkyAquarium;
  private lastTimeSec = -1;
  private readonly aquariumSchool: ZooAquariumSchool;
  private readonly aquariumBubbles: WaterBubblesSystem;

  constructor(textures?: TexturePack, palette?: MaterialPalette, _onAttachCsm?: (obj: THREE.Object3D) => void) {
    this.group.name = 'city_zoo_view';
    const stoneMat = palette?.landmarks.concrete ?? this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0xaeb4bd, map: textures?.concrete.diff, normalMap: textures?.concrete.nor,
      roughnessMap: textures?.concrete.arm, roughness: 0.88, metalness: 0.0
    }));
    const paverMat = palette?.landmarks.granite ?? this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0xc2bcb0, map: textures?.granite.diff, normalMap: textures?.granite.nor,
      roughnessMap: textures?.granite.arm, roughness: 0.84, metalness: 0.0
    }));
    const cedarMat = palette?.landmarks.timber ?? this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0x9c724f, map: textures?.bark.diff, normalMap: textures?.bark.nor, roughness: 0.84, metalness: 0.0
    }));
    const ironMat = palette?.landmarks.metal ?? this.res.trackMat(new THREE.MeshStandardMaterial({
      color: 0x3f4c5c, map: textures?.metal.diff, normalMap: textures?.metal.nor,
      roughnessMap: textures?.metal.arm, roughness: 0.45, metalness: 0.85
    }));
    const bannerMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x227842, map: textures?.denim.diff ?? textures?.clothWeave.diff, normalMap: textures?.denim.nor ?? textures?.clothWeave.nor, roughness: 0.84, metalness: 0.0 }));
    const goldMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, map: textures?.metal.diff, normalMap: textures?.metal.nor, roughnessMap: textures?.metal.arm, roughness: 0.36, metalness: 0.85 }));
    const glassMat = this.res.trackMat(new THREE.MeshPhysicalMaterial({ color: 0xdff5ff, roughness: 0.04, metalness: 0.0, clearcoat: 0.85, transparent: true, opacity: 0.14, depthWrite: false }));
    const aviaryMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures?.aviaryWire, alphaTest: 0.24, roughness: 0.52, metalness: 0.85, side: THREE.DoubleSide }));
    this.lanternGlowMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfbbf24, emissiveIntensity: 1.65 }));

    const stoneParts: THREE.BufferGeometry[] = [];
    const aviaryParts: THREE.BufferGeometry[] = [];
    const paverParts: THREE.BufferGeometry[] = [];
    const cedarParts: THREE.BufferGeometry[] = [];
    const ironParts: THREE.BufferGeometry[] = [];
    const bannerParts: THREE.BufferGeometry[] = [];
    const goldParts: THREE.BufferGeometry[] = [];
    const glassParts: THREE.BufferGeometry[] = [];
    const glowParts: THREE.BufferGeometry[] = [];

    for (const w of ZOO_WALKWAYS) {
      const g = scalePlaneUvs(new THREE.PlaneGeometry(w.w, w.d, Math.max(1, Math.ceil(w.w / 4)), Math.max(1, Math.ceil(w.d / 4))), w.w, w.d, 2.5);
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
      if (e.fenceStyle === 'low_curb') {
        pushBox(stoneParts, horiz ? len : 0.32, 0.36, horiz ? 0.32 : len, cx, 0.18, cz);
        return;
      }
      if (e.fenceStyle === 'glass_predator') {
        pushBox(stoneParts, horiz ? len : 0.26, 0.4, horiz ? 0.26 : len, cx, 0.2, cz);
        pushBox(glassParts, horiz ? len : 0.06, 0.85, horiz ? 0.06 : len, cx, 0.82, cz);
        pushBox(ironParts, w, 0.07, d, cx, 1.28, cz);
      } else if (e.fenceStyle === 'aviary_mesh') {
        pushBox(stoneParts, horiz ? len : 0.28, 0.36, horiz ? 0.28 : len, cx, 0.18, cz);
        const m = scalePlaneUvs(new THREE.PlaneGeometry(len, 5.84), len, 5.84, 0.5);
        if (!horiz) m.rotateY(Math.PI * 0.5);
        m.translate(cx, 3.28, cz);
        aviaryParts.push(m);
        pushBox(ironParts, w, 0.12, d, cx, 6.2, cz);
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
      const isAq = e.id === 'zoo_aquarium';
      const gw = isAq ? 1.8 : e.gate.width * 0.5;
      pushSeg(e.minX, e.minZ, e.maxX, e.minZ, e);
      if (e.gate.side === 's' || isAq) { pushSeg(e.minX, e.maxZ, e.gate.x - gw, e.maxZ, e); pushSeg(e.gate.x + gw, e.maxZ, e.maxX, e.maxZ, e); }
      else pushSeg(e.minX, e.maxZ, e.maxX, e.maxZ, e);
      if (e.gate.side === 'w' || isAq) { const wz = isAq ? 50.8 : e.gate.z; pushSeg(e.minX, e.minZ, e.minX, wz - gw, e); pushSeg(e.minX, wz + gw, e.minX, e.maxZ, e); }
      else pushSeg(e.minX, e.minZ, e.minX, e.maxZ, e);
      if (e.gate.side === 'e' || isAq) { const ez = isAq ? 50.8 : e.gate.z; pushSeg(e.maxX, e.minZ, e.maxX, ez - gw, e); pushSeg(e.maxX, ez + gw, e.maxX, e.maxZ, e); }
      else pushSeg(e.maxX, e.minZ, e.maxX, e.maxZ, e);
      if (e.fenceStyle === 'aviary_mesh') {
        const w = e.maxX - e.minX; const d = e.maxZ - e.minZ;
        const cx = (e.minX + e.maxX) * 0.5; const cz = (e.minZ + e.maxZ) * 0.5;
        for (let z = e.minZ + 2; z < e.maxZ; z += 4.5) pushBox(ironParts, w, 0.12, 0.12, cx, 6.2, z);
        const roof = scalePlaneUvs(new THREE.PlaneGeometry(w, d), w, d, 0.5);
        roof.rotateX(-Math.PI * 0.5); roof.translate(cx, 6.22, cz);
        aviaryParts.push(roof);
        const overGate = scalePlaneUvs(new THREE.PlaneGeometry(gw * 2, 4.66), gw * 2, 4.66, 0.5);
        overGate.rotateY(Math.PI * 0.5); overGate.translate(e.maxX, 3.87, e.gate.z);
        aviaryParts.push(overGate);
      }
      if (!isAq) this.addKeeperGate(e, cedarMat, goldMat, e.fenceStyle === 'wood_rail' ? cedarParts : ironParts, goldParts);
    }

    flushMesh(this.group, this.res, paverParts, paverMat, false, true);
    flushMesh(this.group, this.res, stoneParts, stoneMat, true, true);
    flushMesh(this.group, this.res, cedarParts, cedarMat, true, true);
    flushMesh(this.group, this.res, ironParts, ironMat, true, true);
    flushMesh(this.group, this.res, aviaryParts, aviaryMat, false, false, 0, true);
    flushMesh(this.group, this.res, bannerParts, bannerMat, true, true);
    flushMesh(this.group, this.res, goldParts, goldMat, false, false);
    flushMesh(this.group, this.res, glowParts, this.lanternGlowMat, false, false, 0, true);
    flushMesh(this.group, this.res, glassParts, glassMat, false, false, 12, true);
    this.instancedTrees.push(...populateZooHabitatProps(this.group, this.res, textures, palette));
    this.skyAquarium = new ZooSkyAquarium(textures, palette);
    this.group.add(this.skyAquarium.group);
    this.aquariumSchool = new ZooAquariumSchool(_onAttachCsm);
    this.group.add(this.aquariumSchool.group);
    this.aquariumBubbles = createZooAquariumBubbles();
    this.group.add(this.aquariumBubbles.group);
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
    const dt = this.lastTimeSec < 0 ? 0.016 : Math.min(0.05, Math.max(0.001, timeSec - this.lastTimeSec));
    this.lastTimeSec = timeSec;
    this.skyAquarium.update(timeSec, dt, px, pz);
    this.aquariumSchool.update(timeSec, px, pz);
    const aqDistSq = (px + 57) ** 2 + (pz - 49) ** 2;
    this.aquariumBubbles.update(dt, aqDistSq, true);
    this.lanternGlowMat.emissiveIntensity = 1.55 + Math.sin(timeSec * 2.1) * 0.15;
    for (const gt of this.gates) {
      let open = (px - gt.x) ** 2 + (pz - gt.z) ** 2 < 11.56;
      if (!open) for (const n of npcs) if ((n.x - gt.x) ** 2 + (n.z - gt.z) ** 2 < 9.0) { open = true; break; }
      gt.angle += ((open ? gt.openAngle : 0) - gt.angle) * 0.14;
      gt.pivot.rotation.y = gt.angle;
    }
  }

  public dispose(): void {
    this.skyAquarium.dispose();
    this.aquariumSchool.dispose();
    this.aquariumBubbles.dispose();
    for (const m of this.instancedTrees) m.dispose();
    this.instancedTrees.length = 0;
    this.res.dispose();
  }
}