import * as THREE from 'three';
import { sampleTerrain } from '../../model/world/TerrainSampler.ts';
import { DisposableGroup } from './DisposableGroup.ts';

export class StableAndLakeView {
  public readonly group = new THREE.Group();
  private readonly res = new DisposableGroup();

  constructor() {
    this.group.name = 'stable_and_lake';
    this.buildStable(46.36, 25.65, 0.0);
    this.buildOasisLake(-340, -110);
  }

  private buildStable(cx: number, cz: number, baseY: number): void {
    const stable = new THREE.Group();
    stable.position.set(cx, baseY, cz);
    this.group.add(stable);

    const timber = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.88, metalness: 0.0 }));
    const barnWall = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x7c3b27, roughness: 0.86, metalness: 0.0 }));
    const roofMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.78, metalness: 0.0 }));
    const hayMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0xc9a648, roughness: 0.94, metalness: 0.0 }));
    const waterMat = this.res.trackMat(new THREE.MeshPhysicalMaterial({
      color: 0x26798f, roughness: 0.1, metalness: 0.0, clearcoat: 1.0, transparent: true, opacity: 0.88
    }));

    // 3 open timber horse stalls along East side (x: +4.5..+11.2, z: -7.5..+7.5), facing West toward spawn.
    this.res.addBox(stable, 0.35, 3.4, 15, 11.2, 1.7, 0, barnWall);
    this.res.addBox(stable, 6.8, 3.4, 0.35, 7.8, 1.7, -7.5, barnWall);
    this.res.addBox(stable, 6.8, 3.4, 0.35, 7.8, 1.7, 7.5, barnWall);
    for (const pz of [-7.5, -2.5, 2.5, 7.5]) {
      this.res.addBox(stable, 0.26, 3.4, 0.26, 4.5, 1.7, pz, timber);
      if (pz > -7.5 && pz < 7.5) this.res.addBox(stable, 4.8, 1.25, 0.14, 8.6, 0.63, pz, timber);
    }
    const roof = this.res.addBox(stable, 8.0, 0.28, 16.2, 7.8, 3.65, 0, roofMat);
    roof.rotation.z = 0.14;

    // Hay bales & drinking trough inside the corral.
    this.res.addBox(stable, 1.3, 0.75, 0.85, 3.2, 0.38, -5.8, hayMat);
    this.res.addBox(stable, 1.2, 0.75, 0.85, 3.4, 0.38, 6.0, hayMat);
    this.res.addBox(stable, 1.1, 0.7, 0.8, 3.3, 1.1, -5.7, hayMat);
    this.res.addBox(stable, 0.95, 0.5, 2.3, 1.5, 0.25, -4.6, timber);
    this.res.addBox(stable, 0.8, 0.08, 2.1, 1.5, 0.48, -4.6, waterMat, false);

    // Corral fence (23m x 19m) with open West entrance facing Central Plaza.
    const postGeo = this.res.trackGeo(new THREE.BoxGeometry(0.16, 1.28, 0.16));
    const railHGeo = this.res.trackGeo(new THREE.BoxGeometry(1, 0.09, 0.07));
    for (let x = -11.5; x <= 8.5; x += 4) {
      for (const z of [-9.5, 9.5]) {
        const p = new THREE.Mesh(postGeo, timber);
        p.position.set(x, 0.64, z);
        p.castShadow = true;
        stable.add(p);
      }
    }
    for (const z of [-9.5, 9.5]) {
      for (const ry of [0.52, 0.98]) {
        const r = new THREE.Mesh(railHGeo, timber);
        r.scale.x = 20;
        r.position.set(-1.5, ry, z);
        r.castShadow = true;
        stable.add(r);
      }
    }
    for (const zSpan of [[-9.5, -2.6], [2.6, 9.5]] as const) {
      const len = zSpan[1] - zSpan[0];
      const mid = (zSpan[0] + zSpan[1]) * 0.5;
      for (const ry of [0.52, 0.98]) {
        const r = new THREE.Mesh(this.res.trackGeo(new THREE.BoxGeometry(0.07, 0.09, len)), timber);
        r.position.set(-11.5, ry, mid);
        r.castShadow = true;
        stable.add(r);
      }
    }
  }

  private buildOasisLake(cx: number, cz: number): void {
    const waterMat = this.res.trackMat(new THREE.MeshPhysicalMaterial({
      color: 0x165369,
      roughness: 0.05,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 0.86
    }));
    const waterGeo = this.res.trackGeo(new THREE.CircleGeometry(49, 48));
    waterGeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.set(cx, -0.35, cz);
    water.receiveShadow = true;
    water.castShadow = false;
    this.group.add(water);

    const rockMat = this.res.trackMat(new THREE.MeshStandardMaterial({ color: 0x6b6f75, roughness: 0.9, metalness: 0.0 }));
    const rockGeo = this.res.trackGeo(new THREE.DodecahedronGeometry(1.1, 0));
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + 0.2;
      let rad = 46.5;
      while (rad < 58 && sampleTerrain(cx + Math.cos(ang) * rad, cz + Math.sin(ang) * rad).height < -0.28) {
        rad += 0.6;
      }
      rad += (i % 3) * 0.85;
      const rx = cx + Math.cos(ang) * rad;
      const rz = cz + Math.sin(ang) * rad;
      const rock = new THREE.Mesh(rockGeo, rockMat);
      const s = 0.7 + (i % 4) * 0.35;
      rock.scale.set(s * 1.3, s * 0.65, s);
      rock.position.set(rx, sampleTerrain(rx, rz).height + 0.18, rz);
      rock.rotation.set(i * 0.5, ang, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.group.add(rock);
    }
  }

  public dispose(): void {
    this.res.dispose();
  }
}