import type * as THREE from 'three';

/**
 * Standard View-layer Socket Contract ("OpenCart MVC-L" attachment registry).
 * Any mountable visual (Horse, Car, Heli) MUST expose exact measured sockets
 * inside its rig hierarchy instead of letting callers guess offsets or Box3 bounds.
 */
export interface MountSocketRefs {
  /** World-tracked empty Object3D placed at exact pelvis/seat contact center. */
  readonly seat: THREE.Object3D;
  /** Half-width (meters) of the horse barrel or seat bolster so thighs straddle outside. */
  readonly barrelHalfWidth: number;
  readonly opaqueCabin?: boolean;
  readonly leftFootPeg?: THREE.Object3D;
  readonly rightFootPeg?: THREE.Object3D;
  readonly leftGrip?: THREE.Object3D;
  readonly rightGrip?: THREE.Object3D;
}