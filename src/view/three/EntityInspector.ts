import * as THREE from 'three';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';

export interface InspectCandidate {
  readonly name: string;
  readonly kind: string;
  readonly root: THREE.Object3D;
}

interface PartSummary {
  readonly name: string;
  readonly size: readonly [number, number, number];
  readonly pos: readonly [number, number, number];
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
const raycaster = new THREE.Raycaster();
const centerNdc = new THREE.Vector2(0, 0);

function findRootOwner(hitObj: THREE.Object3D, candidates: readonly InspectCandidate[]): InspectCandidate | null {
  let cur: THREE.Object3D | null = hitObj;
  while (cur) {
    for (const c of candidates) {
      if (c.root === cur) return c;
    }
    cur = cur.parent;
  }
  return null;
}

function summarizeTopParts(root: THREE.Object3D, maxParts = 6): PartSummary[] {
  const out: PartSummary[] = [];
  const box = new THREE.Box3();
  const sz = new THREE.Vector3();
  const rootPos = new THREE.Vector3();
  const objPos = new THREE.Vector3();
  root.getWorldPosition(rootPos);

  for (const child of root.children) {
    if (out.length >= maxParts || !child.visible) continue;
    box.setFromObject(child);
    if (box.isEmpty()) continue;
    box.getSize(sz);
    if (Math.max(sz.x, sz.y, sz.z) < 0.15) continue;
    child.getWorldPosition(objPos);
    out.push({
      name: child.name || child.type,
      size: [r2(sz.x), r2(sz.y), r2(sz.z)],
      pos: [r2(objPos.x - rootPos.x), r2(objPos.y - rootPos.y), r2(objPos.z - rootPos.z)]
    });
  }
  return out;
}

function findProceduralAnimal(root: THREE.Object3D): { position: THREE.Vector3; attachments?: Record<string, THREE.Object3D>; stats?: unknown } | null {
  let found: { position: THREE.Vector3; attachments?: Record<string, THREE.Object3D>; stats?: unknown } | null = null;
  root.traverse((o) => {
    if (!found && o.userData?.animal) found = o.userData.animal as { position: THREE.Vector3; attachments?: Record<string, THREE.Object3D>; stats?: unknown };
  });
  return found;
}

export function buildEntityInspectionJson(
  snap: WorldSnapshot,
  candidates: readonly InspectCandidate[],
  camera?: THREE.Camera
): string {
  let target: InspectCandidate | null = null;

  if (snap.mountKind === 'car' && snap.activeVehicle) {
    target = candidates.find((c) => c.name === snap.activeVehicle!.id) ?? null;
  } else if (snap.mountKind === 'horse') {
    target = candidates.find((c) => c.name === (snap.activeHorse?.id ?? snap.horse.id)) ?? candidates.find((c) => c.kind === 'horse') ?? null;
  } else if (snap.mountKind === 'heli') {
    target = candidates.find((c) => c.kind === 'helicopter') ?? null;
  } else if (camera) {
    raycaster.setFromCamera(centerNdc, camera);
    raycaster.far = 140;
    const roots = candidates.filter((c) => c.kind !== 'explorer' && c.root.visible).map((c) => c.root);
    const hits = raycaster.intersectObjects(roots, true);
    if (hits.length > 0) target = findRootOwner(hits[0].object, candidates);
  }

  if (!target) {
    target = candidates.find((c) => c.kind === 'explorer') ?? candidates[0] ?? null;
  }
  if (!target) return JSON.stringify({ object: 'none' });

  target.root.updateMatrixWorld(true);
  const procAnimal = findProceduralAnimal(target.root);
  if (procAnimal) {
    const baseMesh = target.root.getObjectByName('base');
    const sz = new THREE.Vector3(0.7, 1.9, 2.45);
    if (baseMesh instanceof THREE.Mesh && baseMesh.geometry) {
      baseMesh.geometry.computeBoundingBox();
      baseMesh.geometry.boundingBox?.getSize(sz);
    }
    const sockets: Record<string, readonly [number, number, number]> = {};
    const wp = new THREE.Vector3();
    for (const [k, obj] of Object.entries(procAnimal.attachments ?? {})) {
      if (!(obj instanceof THREE.Object3D)) continue;
      obj.getWorldPosition(wp);
      sockets[k] = [r2(wp.x - procAnimal.position.x), r2(wp.y - procAnimal.position.y), r2(wp.z - procAnimal.position.z)];
    }
    return JSON.stringify(
      {
        object: target.name,
        kind: target.kind,
        sizeM: [r2(sz.x), r2(sz.y), r2(sz.z)],
        sockets,
        ...(procAnimal.stats ? { stats: procAnimal.stats } : {})
      },
      null,
      2
    );
  }

  const bounds = new THREE.Box3().setFromObject(target.root);
  const sz = bounds.getSize(new THREE.Vector3());
  const parts = summarizeTopParts(target.root, 6);

  return JSON.stringify(
    {
      object: target.name,
      kind: target.kind,
      sizeM: [r2(sz.x), r2(sz.y), r2(sz.z)],
      ...(parts.length > 1 ? { parts } : {})
    },
    null,
    2
  );
}