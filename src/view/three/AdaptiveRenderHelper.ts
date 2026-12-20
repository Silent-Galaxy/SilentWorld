import * as THREE from 'three';

export class DynamicResolutionController {
  private emaFrameMs = 16.7;
  private drsScale = 1.0;
  private lastSwitchMs = 0;

  public get scale(): number {
    return this.drsScale;
  }

  public reset(): boolean {
    if (this.drsScale === 1.0) return false;
    this.drsScale = 1.0;
    this.emaFrameMs = 16.7;
    return true;
  }

  public recordFrame(dtSec: number, enabled: boolean): boolean {
    if (!enabled) return this.reset();
    if (dtSec <= 0.001 || dtSec >= 0.095) return false;

    const ms = dtSec * 1000;
    this.emaFrameMs = this.emaFrameMs * 0.92 + ms * 0.08;
    const now = performance.now();
    if (now - this.lastSwitchMs < 2500) return false;

    if (this.emaFrameMs > 23.5 && this.drsScale > 0.68) {
      this.drsScale = Math.max(0.68, Math.round((this.drsScale - 0.08) * 100) / 100);
      this.lastSwitchMs = now;
      return true;
    }
    if (this.emaFrameMs < 15.8 && this.drsScale < 1.0) {
      this.drsScale = Math.min(1.0, Math.round((this.drsScale + 0.08) * 100) / 100);
      this.lastSwitchMs = now;
      return true;
    }
    return false;
  }
}

export class PerformanceGovernor {
  private emaMs = 16.7;
  private detailBudget = 1.0;
  private lastTickMs = 0;

  public get budget(): number {
    return this.detailBudget;
  }

  public reset(): void {
    this.detailBudget = 1.0;
    this.emaMs = 16.7;
  }

  public update(dtSec: number, enabled: boolean): number {
    if (!enabled) {
      this.detailBudget = 1.0;
      return 1.0;
    }
    if (dtSec <= 0.001 || dtSec >= 0.095) return this.detailBudget;
    this.emaMs = this.emaMs * 0.9 + dtSec * 1000 * 0.1;
    const now = performance.now();
    if (now - this.lastTickMs < 240) return this.detailBudget;
    this.lastTickMs = now;

    if (this.emaMs > 22.0 && this.detailBudget > 0.3) {
      const step = this.emaMs > 30.0 ? 0.07 : 0.04;
      this.detailBudget = Math.max(0.3, Math.round((this.detailBudget - step) * 100) / 100);
    } else if (this.emaMs < 17.6 && this.detailBudget < 1.0) {
      this.detailBudget = Math.min(1.0, Math.round((this.detailBudget + 0.03) * 100) / 100);
    }
    return this.detailBudget;
  }
}

const TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap', 'alphaMap', 'emissiveMap'] as const;

export function initAllSceneTextures(
  renderer: THREE.WebGLRenderer,
  root: THREE.Object3D,
  extraTextures: readonly THREE.Texture[]
): void {
  const seen = new Set<THREE.Texture>();
  for (let i = 0; i < extraTextures.length; i++) {
    const t = extraTextures[i];
    if (!seen.has(t)) {
      seen.add(t);
      renderer.initTexture(t);
    }
  }
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i] as unknown as Record<string, unknown>;
      for (let k = 0; k < TEX_SLOTS.length; k++) {
        const tex = m[TEX_SLOTS[k]];
        if (tex instanceof THREE.Texture && !seen.has(tex)) {
          seen.add(tex);
          renderer.initTexture(tex);
        }
      }
    }
  });
}

export function syncChunkLodAndShadows(
  chunkGroups: ReadonlyMap<string, THREE.Group>,
  frustum: THREE.Frustum,
  chunkSphere: THREE.Sphere,
  tmpVec: THREE.Vector3,
  camX: number,
  camY: number,
  camZ: number,
  camYaw: number,
  viewDistance: number,
  highFoliageShadows: boolean,
  isMobile: boolean,
  budget = 1.0
): void {
  const distScale = 0.56 + 0.44 * budget;
  const propScale = 0.42 + 0.58 * budget;
  const shadowScale = 0.52 + 0.48 * budget;
  const terrainDist = Math.max(150, Math.min(270, viewDistance * 0.72 * distScale));
  const terrainDistSq = terrainDist * terrainDist;
  const propDist = (isMobile ? Math.min(115, viewDistance * 0.42) : Math.min(165, viewDistance * 0.46)) * propScale;
  const propDistSq = propDist * propDist;
  const sidePropDistSq = propDistSq * 0.52;
  const shadowDistSq = ((isMobile ? 26 : 34) * shadowScale) ** 2;
  const aerialView = camY > 42;
  const fwdX = -Math.sin(camYaw);
  const fwdZ = -Math.cos(camYaw);

  const chunkHalfProj = 64 * (Math.abs(fwdX) + Math.abs(fwdZ));
  for (const grp of chunkGroups.values()) {
    const t = grp.children[0];
    const tx = t ? t.position.x : camX;
    const tz = t ? t.position.z : camZ;
    const dx = tx - camX;
    const dz = tz - camZ;
    const dSq = dx * dx + dz * dz;
    const nearDx = Math.max(0, Math.abs(dx) - 64);
    const nearDz = Math.max(0, Math.abs(dz) - 64);
    const nearDistSq = nearDx * nearDx + nearDz * nearDz;
    const fwdProj = dx * fwdX + dz * fwdZ;
    const inFrontOrOverlap = fwdProj + chunkHalfProj > -4;
    const inFrustum =
      !t || (nearDistSq <= 900 && inFrontOrOverlap) || frustum.intersectsSphere(chunkSphere.set(tmpVec.set(tx, 12, tz), 98));
    grp.visible = aerialView || (nearDistSq <= terrainDistSq && inFrustum);
    if (!grp.visible) continue;

    const inCoreCone = nearDistSq <= 1225 || fwdProj * fwdProj >= dSq * 0.12;
    const showProps = aerialView || (inFrontOrOverlap && nearDistSq <= (inCoreCone ? propDistSq : sidePropDistSq));
    const wantShadow = nearDistSq <= shadowDistSq && inFrontOrOverlap;
    if (
      grp.userData.propsOn !== showProps ||
      grp.userData.shadowsOn !== wantShadow ||
      grp.userData.foliageShadows !== highFoliageShadows
    ) {
      grp.userData.propsOn = showProps;
      grp.userData.shadowsOn = wantShadow;
      grp.userData.foliageShadows = highFoliageShadows;
      const insts = grp.userData.instancedMeshes as THREE.InstancedMesh[] | undefined;
      if (insts) {
        for (let i = 0; i < insts.length; i++) {
          const m = insts[i];
          m.visible = showProps;
          m.castShadow = m.userData.isFoliage ? wantShadow && highFoliageShadows : wantShadow;
        }
      }
    }
  }
}