import * as THREE from 'three';
import { AMUSEMENT_PARK } from '../../model/world/data/AmusementParkLayout.ts';
import { DisposableGroup, flushMergedGroup, pushTiledBox } from './DisposableGroup.ts';

export interface ParkRidePalette {
  readonly steel: THREE.Material;
  readonly concrete: THREE.Material;
  readonly timber: THREE.Material;
  readonly cream: THREE.Material;
  readonly crimson: THREE.Material;
  readonly cobalt: THREE.Material;
  readonly amber: THREE.Material;
  readonly emerald: THREE.Material;
  readonly bulb: THREE.MeshBasicMaterial;
}

export interface ParkRideRefs {
  readonly ferrisHub: THREE.Group;
  readonly gondolas: THREE.Group[];
  readonly carouselDeck: THREE.Group;
  readonly carouselMounts: THREE.Group[];
  readonly piratePivot: THREE.Group;
  readonly swingCrown: THREE.Group;
  readonly swingArms: THREE.Group[];
  readonly dropCar: THREE.Group;
}

function addBulbRing(
  parent: THREE.Object3D,
  res: DisposableGroup,
  mat: THREE.Material,
  count: number,
  radius: number,
  y: number,
  plane: 'xy' | 'xz',
  zOff = 0
): void {
  const geo = res.trackGeo(new THREE.SphereGeometry(0.18, 6, 5));
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  const palette = [0xffe082, 0xff7aa8, 0x67e8f9, 0xfef08a];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    if (plane === 'xy') m.makeTranslation(Math.cos(a) * radius, Math.sin(a) * radius, zOff);
    else m.makeTranslation(Math.cos(a) * radius, y, Math.sin(a) * radius);
    inst.setMatrixAt(i, m);
    c.setHex(palette[i % palette.length]);
    inst.setColorAt(i, c);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.userData.csmReady = true;
  parent.add(inst);
}

function buildFerrisWheel(root: THREE.Group, res: DisposableGroup, p: ParkRidePalette): Pick<ParkRideRefs, 'ferrisHub' | 'gondolas'> {
  const g = new THREE.Group();
  g.position.set(AMUSEMENT_PARK.ferrisPos.x, AMUSEMENT_PARK.groundY, AMUSEMENT_PARK.ferrisPos.z);
  const baseParts: THREE.BufferGeometry[] = [];
  const steelParts: THREE.BufferGeometry[] = [];
  pushTiledBox(baseParts, 13.0, 0.4, 6.2, 0, 0.2, 0, 2.5);
  const legLen = Math.hypot(5.2, 15.2);
  const tilt = Math.atan2(5.2, 15.2);
  for (const sz of [-2.2, 2.2]) {
    pushTiledBox(steelParts, 0.48, legLen, 0.48, -2.6, 8.0, sz, 2.0, 0, 0, -tilt);
    pushTiledBox(steelParts, 0.48, legLen, 0.48, 2.6, 8.0, sz, 2.0, 0, 0, tilt);
    pushTiledBox(steelParts, 4.6, 0.3, 0.3, 0, 7.6, sz, 2.0);
  }
  const axle = new THREE.CylinderGeometry(0.42, 0.42, 5.2, 10);
  axle.rotateX(Math.PI / 2);
  axle.translate(0, 15.6, 0);
  steelParts.push(axle);
  flushMergedGroup(g, res, baseParts, p.concrete, false, true);
  flushMergedGroup(g, res, steelParts, p.steel, true, true);

  const ferrisHub = new THREE.Group();
  ferrisHub.position.set(0, 15.6, 0);
  const rimParts: THREE.BufferGeometry[] = [];
  for (const sz of [-1.45, 1.45]) {
    const outer = new THREE.TorusGeometry(12.2, 0.22, 8, 36);
    outer.translate(0, 0, sz);
    rimParts.push(outer);
    const inner = new THREE.TorusGeometry(6.8, 0.14, 8, 28);
    inner.translate(0, 0, sz);
    rimParts.push(inner);
    for (let s = 0; s < 6; s++) pushTiledBox(rimParts, 0.16, 24.4, 0.16, 0, 0, sz, 2.5, 0, 0, (s * Math.PI) / 6);
  }
  flushMergedGroup(ferrisHub, res, rimParts, p.cream, true, true);
  addBulbRing(ferrisHub, res, p.bulb, 24, 12.2, 0, 'xy', 1.72);
  addBulbRing(ferrisHub, res, p.bulb, 24, 12.2, 0, 'xy', -1.72);

  const cabMats = [p.crimson, p.cobalt, p.amber, p.emerald];
  const gondolas: THREE.Group[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 12.2, Math.sin(a) * 12.2, 0);
    res.addBox(pivot, 0.12, 0.12, 3.0, 0, 0, 0, p.steel, false);
    res.addBox(pivot, 0.1, 1.05, 0.1, 0, -0.52, -0.85, p.steel, false);
    res.addBox(pivot, 0.1, 1.05, 0.1, 0, -0.52, 0.85, p.steel, false);
    res.addBox(pivot, 1.85, 0.9, 2.0, 0, -1.45, 0, cabMats[i % cabMats.length], true);
    res.addBox(pivot, 1.98, 0.22, 2.12, 0, -0.78, 0, p.cream, false);
    ferrisHub.add(pivot);
    gondolas.push(pivot);
  }
  g.add(ferrisHub);
  root.add(g);
  return { ferrisHub, gondolas };
}

function buildCarousel(root: THREE.Group, res: DisposableGroup, p: ParkRidePalette): Pick<ParkRideRefs, 'carouselDeck' | 'carouselMounts'> {
  const g = new THREE.Group();
  g.position.set(AMUSEMENT_PARK.carouselPos.x, AMUSEMENT_PARK.groundY, AMUSEMENT_PARK.carouselPos.z);
  const plinth = new THREE.Mesh(res.trackGeo(new THREE.CylinderGeometry(5.6, 5.9, 0.45, 24)), p.concrete);
  plinth.position.y = 0.225;
  plinth.receiveShadow = true;
  g.add(plinth);

  const carouselDeck = new THREE.Group();
  carouselDeck.position.y = 0.45;
  const deck = new THREE.Mesh(res.trackGeo(new THREE.CylinderGeometry(5.1, 5.2, 0.35, 24)), p.timber);
  deck.position.y = 0.175;
  deck.receiveShadow = true;
  const core = new THREE.Mesh(res.trackGeo(new THREE.CylinderGeometry(1.15, 1.35, 4.6, 16)), p.cream);
  core.position.y = 2.65;
  core.castShadow = true;
  const skirt = new THREE.Mesh(res.trackGeo(new THREE.CylinderGeometry(5.8, 5.8, 0.52, 20, 1, true)), p.amber);
  skirt.position.y = 4.9;
  const canopy = new THREE.Mesh(res.trackGeo(new THREE.ConeGeometry(5.95, 2.8, 16)), p.crimson);
  canopy.position.y = 6.55;
  canopy.castShadow = true;
  const finial = new THREE.Mesh(res.trackGeo(new THREE.SphereGeometry(0.45, 10, 8)), p.bulb);
  finial.position.y = 8.1;
  carouselDeck.add(deck, core, skirt, canopy, finial);
  addBulbRing(carouselDeck, res, p.bulb, 16, 5.88, 5.1, 'xz');

  const mountMats = [p.crimson, p.cobalt, p.emerald, p.amber];
  const carouselMounts: THREE.Group[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rx = Math.cos(a) * 3.7;
    const rz = Math.sin(a) * 3.7;
    res.addBox(carouselDeck, 0.08, 4.6, 0.08, rx, 2.65, rz, p.amber, false);
    const mount = new THREE.Group();
    mount.position.set(rx, 1.45, rz);
    mount.rotation.y = -a;
    res.addBox(mount, 0.55, 0.55, 1.25, 0, 0, 0, mountMats[i % mountMats.length], true);
    res.addBox(mount, 0.34, 0.65, 0.38, 0, 0.45, 0.52, p.cream, false);
    carouselDeck.add(mount);
    carouselMounts.push(mount);
  }
  g.add(carouselDeck);
  root.add(g);
  return { carouselDeck, carouselMounts };
}

function buildPirateShip(root: THREE.Group, res: DisposableGroup, p: ParkRidePalette): THREE.Group {
  const g = new THREE.Group();
  g.position.set(AMUSEMENT_PARK.piratePos.x, AMUSEMENT_PARK.groundY, AMUSEMENT_PARK.piratePos.z);
  const baseParts: THREE.BufferGeometry[] = [];
  const steelParts: THREE.BufferGeometry[] = [];
  pushTiledBox(baseParts, 13.0, 0.4, 6.4, 0, 0.2, 0, 2.5);
  const len = Math.hypot(4.4, 12.0);
  const tilt = Math.atan2(4.4, 12.0);
  for (const sz of [-2.4, 2.4]) {
    pushTiledBox(steelParts, 0.44, len, 0.44, -2.2, 6.4, sz, 2.0, 0, 0, -tilt);
    pushTiledBox(steelParts, 0.44, len, 0.44, 2.2, 6.4, sz, 2.0, 0, 0, tilt);
  }
  pushTiledBox(steelParts, 0.5, 0.5, 5.6, 0, 12.4, 0, 2.0);
  flushMergedGroup(g, res, baseParts, p.concrete, false, true);
  flushMergedGroup(g, res, steelParts, p.steel, true, true);

  const piratePivot = new THREE.Group();
  piratePivot.position.set(0, 12.4, 0);
  const armParts: THREE.BufferGeometry[] = [];
  for (const sz of [-1.55, 1.55]) {
    pushTiledBox(armParts, 0.2, 9.6, 0.2, -1.1, -4.6, sz, 2.0, 0, 0, -0.22);
    pushTiledBox(armParts, 0.2, 9.6, 0.2, 1.1, -4.6, sz, 2.0, 0, 0, 0.22);
  }
  flushMergedGroup(piratePivot, res, armParts, p.steel, true, true);

  const woodParts: THREE.BufferGeometry[] = [];
  pushTiledBox(woodParts, 9.2, 1.45, 2.8, 0, -9.2, 0, 2.0);
  pushTiledBox(woodParts, 2.8, 1.3, 2.3, -5.0, -8.35, 0, 2.0, 0, 0, -0.52);
  pushTiledBox(woodParts, 2.8, 1.3, 2.3, 5.0, -8.35, 0, 2.0, 0, 0, 0.52);
  flushMergedGroup(piratePivot, res, woodParts, p.timber, true, true);
  res.addBox(piratePivot, 9.4, 0.26, 2.95, 0, -8.4, 0, p.crimson, false);
  for (const sx of [-2.4, 0, 2.4]) res.addBox(piratePivot, 0.65, 0.45, 0.14, sx, -9.1, 1.44, p.amber, false);
  g.add(piratePivot);
  root.add(g);
  return piratePivot;
}

function buildSwingAndDrop(root: THREE.Group, res: DisposableGroup, p: ParkRidePalette): Pick<ParkRideRefs, 'swingCrown' | 'swingArms' | 'dropCar'> {
  const sw = new THREE.Group();
  sw.position.set(AMUSEMENT_PARK.swingPos.x, AMUSEMENT_PARK.groundY, AMUSEMENT_PARK.swingPos.z);
  res.addBox(sw, 5.2, 0.8, 5.2, 0, 0.4, 0, p.concrete, true);
  const col = new THREE.Mesh(res.trackGeo(new THREE.CylinderGeometry(0.9, 1.65, 13.6, 12)), p.cream);
  col.position.y = 7.6;
  col.castShadow = true;
  sw.add(col);
  const swingCrown = new THREE.Group();
  swingCrown.position.y = 14.4;
  const umb = new THREE.Mesh(res.trackGeo(new THREE.ConeGeometry(6.2, 2.2, 16)), p.cobalt);
  umb.position.y = 1.4;
  const rim = new THREE.Mesh(res.trackGeo(new THREE.CylinderGeometry(6.1, 6.1, 0.48, 16, 1, true)), p.amber);
  rim.position.y = 0.25;
  swingCrown.add(umb, rim);
  addBulbRing(swingCrown, res, p.bulb, 14, 6.08, 0.2, 'xz');
  const swingArms: THREE.Group[] = [];
  const seatMats = [p.crimson, p.amber, p.emerald];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const arm = new THREE.Group();
    arm.position.set(Math.cos(a) * 5.3, 0.15, Math.sin(a) * 5.3);
    arm.rotation.y = -a;
    res.addBox(arm, 0.06, 6.6, 0.06, 0, -3.3, 0, p.steel, false);
    res.addBox(arm, 0.72, 0.24, 0.72, 0, -6.65, 0, seatMats[i % seatMats.length], false);
    swingCrown.add(arm);
    swingArms.push(arm);
  }
  sw.add(swingCrown);
  root.add(sw);

  const dr = new THREE.Group();
  dr.position.set(AMUSEMENT_PARK.dropPos.x, AMUSEMENT_PARK.groundY, AMUSEMENT_PARK.dropPos.z);
  res.addBox(dr, 5.4, 0.8, 5.4, 0, 0.4, 0, p.concrete, true);
  const lattice: THREE.BufferGeometry[] = [];
  for (const [lx, lz] of [[-1.05, -1.05], [1.05, -1.05], [-1.05, 1.05], [1.05, 1.05]]) {
    pushTiledBox(lattice, 0.3, 25.0, 0.3, lx, 13.3, lz, 2.0);
  }
  for (let y = 3.2; y <= 24.5; y += 3.2) pushTiledBox(lattice, 2.35, 0.22, 2.35, 0, y, 0, 2.0);
  flushMergedGroup(dr, res, lattice, p.steel, true, true);
  const beacon = new THREE.Mesh(res.trackGeo(new THREE.SphereGeometry(0.6, 10, 8)), p.bulb);
  beacon.position.y = 26.6;
  dr.add(beacon);

  const dropCar = new THREE.Group();
  dropCar.position.y = 2.2;
  const ring = new THREE.Mesh(res.trackGeo(new THREE.TorusGeometry(2.0, 0.32, 8, 16)), p.amber);
  ring.rotation.x = Math.PI / 2;
  dropCar.add(ring);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    res.addBox(dropCar, 0.72, 0.85, 0.72, Math.cos(a) * 2.05, 0.25, Math.sin(a) * 2.05, i % 2 ? p.crimson : p.cobalt, false);
  }
  dr.add(dropCar);
  root.add(dr);
  return { swingCrown, swingArms, dropCar };
}

export function buildParkRides(root: THREE.Group, res: DisposableGroup, p: ParkRidePalette): ParkRideRefs {
  const { ferrisHub, gondolas } = buildFerrisWheel(root, res, p);
  const { carouselDeck, carouselMounts } = buildCarousel(root, res, p);
  const piratePivot = buildPirateShip(root, res, p);
  const { swingCrown, swingArms, dropCar } = buildSwingAndDrop(root, res, p);
  return { ferrisHub, gondolas, carouselDeck, carouselMounts, piratePivot, swingCrown, swingArms, dropCar };
}

export function animateParkRides(r: ParkRideRefs, t: number): void {
  const wheelAng = t * 0.24;
  r.ferrisHub.rotation.z = wheelAng;
  for (let i = 0; i < r.gondolas.length; i++) r.gondolas[i].rotation.z = -wheelAng;

  r.carouselDeck.rotation.y = t * 0.45;
  for (let i = 0; i < r.carouselMounts.length; i++) {
    r.carouselMounts[i].position.y = 1.45 + Math.sin(t * 2.3 + i * 0.785) * 0.38;
  }

  r.piratePivot.rotation.z = Math.sin(t * 1.12) * 0.84;

  r.swingCrown.rotation.y = t * 0.85;
  const flare = 0.42 + Math.sin(t * 0.55) * 0.12;
  for (let i = 0; i < r.swingArms.length; i++) r.swingArms[i].rotation.z = flare;

  const phase = t % 9.0;
  let dropY = 2.2;
  if (phase < 4.5) dropY = 2.2 + (phase / 4.5) * 20.6;
  else if (phase < 5.6) dropY = 22.8;
  else if (phase < 6.8) {
    const f = (phase - 5.6) / 1.2;
    dropY = 22.8 - f * f * 20.6;
  }
  r.dropCar.position.y = dropY;
}