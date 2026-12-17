import * as THREE from 'three';

export function isDescendantOf(node: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  let p = node.parent;
  while (p) {
    if (p === ancestor) return true;
    p = p.parent;
  }
  return false;
}

export function estimateWheelShaftTiltYZ(root: THREE.Object3D, center: THREE.Vector3): number {
  let syy = 0, szz = 0, syz = 0;
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.geometry) return;
    const pos = o.geometry.attributes.position;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      const dy = v.y - center.y;
      const dz = v.z - center.z;
      syy += dy * dy;
      szz += dz * dz;
      syz += dy * dz;
    }
  });
  return syy + szz > 1e-6 ? 0.5 * Math.atan2(2 * syz, syy - szz) : 0.42;
}

function wrapRotorPivot(
  wrapper: THREE.Group,
  node: THREE.Object3D,
  isTail: boolean
): THREE.Object3D | null {
  if (node instanceof THREE.SkinnedMesh) return null;
  const box = new THREE.Box3().setFromObject(node);
  if (box.isEmpty()) return null;
  const center = box.getCenter(new THREE.Vector3());
  const bSize = box.getSize(new THREE.Vector3());
  const pivot = new THREE.Group();
  pivot.position.copy(center);
  let axis: 'x' | 'y' | 'z' = 'y';
  if (isTail) {
    if (bSize.z < bSize.x && bSize.z < bSize.y) axis = 'z';
    else if (bSize.y < bSize.x && bSize.y < bSize.z) axis = 'y';
    else axis = 'x';
  }
  pivot.userData.spinAxis = axis;
  wrapper.add(pivot);
  pivot.updateMatrixWorld(true);
  pivot.attach(node);
  return pivot;
}

export function buildRotorPivots(
  wrapper: THREE.Group,
  root: THREE.Object3D,
  rawMain: readonly THREE.Object3D[],
  rawTail: readonly THREE.Object3D[],
  genericNamed: readonly THREE.Object3D[],
  allowGeometricFallback: boolean
): { mainRotors: THREE.Object3D[]; tailRotors: THREE.Object3D[] } {
  wrapper.updateMatrixWorld(true);
  const rootBox = new THREE.Box3().setFromObject(wrapper);
  const rootSize = rootBox.getSize(new THREE.Vector3());
  const box = new THREE.Box3();
  const bSize = new THREE.Vector3();
  const bCenter = new THREE.Vector3();

  const mainSrc = [...rawMain];
  const tailSrc = [...rawTail];

  for (const g of genericNamed) {
    if (mainSrc.some((m) => isDescendantOf(g, m)) || tailSrc.some((t) => isDescendantOf(g, t))) continue;
    box.setFromObject(g);
    box.getSize(bSize);
    box.getCenter(bCenter);
    if (Math.max(bSize.x, bSize.z) >= 1.8 && bCenter.y >= rootSize.y * 0.48) mainSrc.push(g);
    else tailSrc.push(g);
  }

  if (allowGeometricFallback && mainSrc.length === 0 && tailSrc.length === 0) {
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.SkinnedMesh || !obj.visible) return;
      box.setFromObject(obj);
      box.getSize(bSize);
      box.getCenter(bCenter);
      if (bSize.y < 0.45 && Math.max(bSize.x, bSize.z) > 2.8 && bCenter.y > rootSize.y * 0.6) {
        mainSrc.push(obj);
      } else if (Math.abs(bCenter.z) > rootSize.z * 0.24 && Math.min(bSize.x, bSize.z) < 0.4 && bSize.y > 0.45 && bCenter.y > rootSize.y * 0.32) {
        tailSrc.push(obj);
      }
    });
  }

  const mainRotors: THREE.Object3D[] = [];
  const tailRotors: THREE.Object3D[] = [];
  for (const m of mainSrc) {
    const p = wrapRotorPivot(wrapper, m, false);
    if (p) mainRotors.push(p);
  }
  for (const t of tailSrc) {
    const p = wrapRotorPivot(wrapper, t, true);
    if (p) tailRotors.push(p);
  }
  return { mainRotors, tailRotors };
}

export interface CabinMountInfo {
  readonly seatLocal: THREE.Vector3;
  readonly opaqueCabin: boolean;
}

export function inspectGlbCabin(
  wrapper: THREE.Group,
  root: THREE.Object3D,
  isHeli: boolean
): CabinMountInfo {
  wrapper.updateMatrixWorld(true);
  const rootBox = new THREE.Box3().setFromObject(wrapper);
  const size = rootBox.getSize(new THREE.Vector3());
  const box = new THREE.Box3();
  const glassBox = new THREE.Box3();
  let hasGlassNode = false;
  let hasTransparentGlass = false;
  let explicitSeat: THREE.Vector3 | null = null;

  root.traverse((o) => {
    const n = o.name.toLowerCase();
    if (!explicitSeat && (n.includes('driver_seat') || n.includes('pilot_seat') || n.includes('cockpit_seat'))) {
      box.setFromObject(o);
      if (!box.isEmpty()) explicitSeat = box.getCenter(new THREE.Vector3());
    }
    if (o instanceof THREE.Mesh) {
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      const isGlassName = n.includes('glass') || n.includes('window') || n.includes('windshield') || n.includes('canopy');
      for (const m of mats) {
        const mName = (m.name || '').toLowerCase();
        if (isGlassName || mName.includes('glass') || mName.includes('window') || mName.includes('canopy') || mName.includes('windshield')) {
          hasGlassNode = true;
          if (m.transparent && m.opacity < 0.88) hasTransparentGlass = true;
          box.setFromObject(o);
          if (!box.isEmpty()) glassBox.union(box);
        }
      }
    }
  });

  if (explicitSeat) {
    return { seatLocal: explicitSeat, opaqueCabin: hasGlassNode && !hasTransparentGlass };
  }

  if (isHeli) {
    const seatY = Math.max(0.82, hasGlassNode ? glassBox.min.y + 0.12 : size.y * 0.36);
    const seatZ = hasGlassNode ? glassBox.getCenter(new THREE.Vector3()).z : -size.z * 0.16;
    return {
      seatLocal: new THREE.Vector3(0.24, seatY, seatZ),
      opaqueCabin: !hasTransparentGlass
    };
  }

  const cabinY = Math.max(0.32, size.y * 0.34);
  const cabinZ = hasGlassNode ? glassBox.getCenter(new THREE.Vector3()).z + 0.15 : 0.08;
  return {
    seatLocal: new THREE.Vector3(-size.x * 0.2, cabinY, cabinZ),
    opaqueCabin: !hasTransparentGlass
  };
}

export function setupVehicleGlbPivots(
  wrapper: THREE.Group,
  rawWheels: readonly THREE.Object3D[],
  rawSteering: readonly THREE.Object3D[]
): { frontSteerPivots: THREE.Group[]; steeringWheels: THREE.Object3D[] } {
  const frontSteerPivots: THREE.Group[] = [];
  const steeringWheels: THREE.Object3D[] = [];
  for (const w of rawWheels) {
    const n = w.name.toLowerCase();
    if ((n.includes('fl') || n.includes('fr') || n.includes('front')) && w.parent) {
      const pivot = new THREE.Group();
      pivot.position.copy(w.position);
      w.position.set(0, 0, 0);
      w.parent.add(pivot);
      pivot.add(w);
      frontSteerPivots.push(pivot);
    }
  }
  wrapper.updateMatrixWorld(true);
  for (const sw of rawSteering) {
    const swBox = new THREE.Box3().setFromObject(sw);
    if (swBox.isEmpty()) continue;
    const swCenter = swBox.getCenter(new THREE.Vector3());
    const pivot = new THREE.Group();
    pivot.position.copy(swCenter);
    pivot.rotation.x = estimateWheelShaftTiltYZ(sw, swCenter);
    wrapper.add(pivot);
    pivot.updateMatrixWorld(true);
    pivot.attach(sw);
    steeringWheels.push(pivot);
  }
  return { frontSteerPivots, steeringWheels };
}
