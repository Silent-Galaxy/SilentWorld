import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { ZOO_AQUARIUM_TANK, ZOO_REEF_BASIN } from '../../model/world/data/ZooAquariumLayout.ts';
import type { DisposableGroup } from './DisposableGroup.ts';
import { AQUARIUM_FX_UNIFORMS } from './WaterShaderEffects.ts';
import { CURVE_UNIFORMS, patchVertexCurvature } from './WorldCurveShader.ts';

export function applyUnderwaterPlantSway<T extends THREE.Material>(mat: T, amp = 0.085): T {
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) + '|' : ''}uw_plant_sway_v2_${amp.toFixed(3)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = AQUARIUM_FX_UNIFORMS.uTime;
    shader.uniforms.uCamPos = CURVE_UNIFORMS.uCamPos;
    shader.uniforms.uPlanetRadius = CURVE_UNIFORMS.uPlanetRadius;
    const vs = `uniform float uWaterTime;\n` + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_UV
        float swayW = pow(clamp(uv.y, 0.0, 1.3), 1.45);
      #else
        float swayW = clamp((position.y - 0.15) * 0.65, 0.0, 1.0);
      #endif
      float phase = position.x * 1.35 + position.z * 1.15;
      transformed.x += sin(uWaterTime * 1.65 + phase + position.y * 1.9) * ${amp.toFixed(3)} * swayW;
      transformed.z += cos(uWaterTime * 1.35 + phase * 1.2 - position.y * 1.5) * ${(amp * 0.85).toFixed(3)} * swayW;`
    );
    shader.vertexShader = patchVertexCurvature(vs);
  };
  return mat;
}

export function buildKelpBladeGeo(width = 0.24, height = 1.45): THREE.BufferGeometry {
  const segY = 8;
  const geo = new THREE.PlaneGeometry(width, height, 2, segY);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, (pos.getY(i) + height * 0.5) / height));
    const taper = Math.sin(Math.pow(t, 0.68) * Math.PI) * 0.92 + 0.08 * (1 - t);
    const ruffle = Math.sin(t * Math.PI * 5.0) * 0.022 * taper;
    pos.setX(i, pos.getX(i) * taper);
    pos.setZ(i, pos.getZ(i) + ruffle + Math.sin(t * Math.PI * 1.6) * 0.05);
    uv.setY(i, t * 1.2);
    cols[i * 3] = 0.10 + t * 0.12;
    cols[i * 3 + 1] = 0.34 + t * 0.34;
    cols[i * 3 + 2] = 0.24 + t * 0.22;
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

export function pushOrganicCoralCluster(
  parts: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  scale: number,
  seed: number
): void {
  const branches = 5;
  for (let i = 0; i < branches; i++) {
    const ang = (i / branches) * Math.PI * 2 + (seed % 7) * 0.4;
    const tilt = 0.22 + (i % 3) * 0.14;
    const h = scale * (0.65 + (i % 3) * 0.25);
    const stem = new THREE.CylinderGeometry(scale * 0.08, scale * 0.14, h, 6);
    stem.translate(0, h * 0.5, 0);
    stem.rotateZ(tilt);
    stem.rotateY(ang);
    stem.translate(x + Math.cos(ang) * scale * 0.12, y, z + Math.sin(ang) * scale * 0.12);
    parts.push(stem);
    const bulb = new THREE.IcosahedronGeometry(scale * (0.16 + (i % 2) * 0.06), 1);
    bulb.scale(1.0, 0.72, 1.0);
    bulb.translate(
      x + Math.cos(ang) * (scale * 0.12 + Math.sin(tilt) * h * 0.85),
      y + Math.cos(tilt) * h * 0.92,
      z + Math.sin(ang) * (scale * 0.12 + Math.sin(tilt) * h * 0.85)
    );
    parts.push(bulb);
  }
}

export function buildAquariumGodRays(group: THREE.Group, res: DisposableGroup, causticsTex: THREE.Texture): void {
  const mat = res.trackMat(new THREE.ShaderMaterial({
    uniforms: {
      uTime: AQUARIUM_FX_UNIFORMS.uTime,
      uCaustics: { value: causticsTex },
      uCamPos: CURVE_UNIFORMS.uCamPos,
      uPlanetRadius: CURVE_UNIFORMS.uPlanetRadius
    },
    vertexShader: patchVertexCurvature(`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 transformed = position;
        #include <project_vertex>
      }`),
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uCaustics;
      varying vec2 vUv;
      void main() {
        float hFade = sin(clamp(vUv.x, 0.0, 1.0) * 3.1415926);
        hFade = pow(max(0.0, hFade), 1.45);
        float vFade = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
        float s1 = texture2D(uCaustics, vec2(vUv.x * 1.8 + uTime * 0.025, vUv.y * 0.18 - uTime * 0.03)).a;
        float s2 = texture2D(uCaustics, vec2(vUv.x * 3.1 - uTime * 0.018, vUv.y * 0.24 + uTime * 0.02)).a;
        float streak = pow(clamp(0.45 + 0.55 * sin(vUv.x * 18.0 + s1 * 2.5 + uTime * 0.35), 0.0, 1.0), 1.8);
        float beams = clamp((s1 * 0.55 + s2 * 0.45) * 0.7 + streak * 0.55, 0.0, 1.0);
        float alpha = hFade * vFade * (0.06 + beams * 0.16);
        if (alpha < 0.008) discard;
        vec3 col = mix(vec3(0.18, 0.72, 0.94), vec3(0.74, 0.96, 1.0), vUv.y * 0.65 + beams * 0.35);
        gl_FragColor = vec4(col, alpha);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  }), false);

  const mobile = isMobileDevice();
  const t = ZOO_AQUARIUM_TANK;
  const r = ZOO_REEF_BASIN;
  const specs: readonly [number, number, number, number, number, number, number][] = mobile
    ? [
        [t.cx - 3.6, 1.28, t.cz, 6.2, 2.05, 0.22, -0.25],
        [t.cx + 3.8, 1.28, t.cz, 6.2, 2.05, 0.22, 0.32],
        [r.cx, 0.46, r.cz, 4.6, 0.56, 0.18, 0.18]
      ]
    : [
        [t.cx - 5.2, 1.28, t.cz - 0.6, 5.4, 2.05, 0.24, -0.28],
        [t.cx - 1.4, 1.28, t.cz + 0.5, 5.8, 2.05, 0.20, 0.22],
        [t.cx + 2.4, 1.28, t.cz - 0.4, 5.6, 2.05, 0.24, -0.18],
        [t.cx + 5.8, 1.28, t.cz + 0.4, 5.0, 2.05, 0.22, 0.36],
        [r.cx - 1.8, 0.46, r.cz, 4.4, 0.56, 0.18, -0.22],
        [r.cx + 1.8, 0.46, r.cz, 4.4, 0.56, 0.18, 0.28]
      ];
  for (const [x, y, z, w, h, rx, ry] of specs) {
    const g = res.trackGeo(new THREE.PlaneGeometry(w, h));
    g.rotateX(rx);
    g.rotateY(ry);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.renderOrder = 11;
    m.userData.csmReady = true;
    group.add(m);
  }
}