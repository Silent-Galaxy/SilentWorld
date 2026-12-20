import * as THREE from 'three';
import { CURVE_UNIFORMS, patchVertexCurvature } from './WorldCurveShader.ts';

export const AQUARIUM_FX_UNIFORMS = {
  uTime: { value: 0 }
};

export function applySwimShader<T extends THREE.Material>(
  mat: T,
  key: string,
  speed: number,
  amp: number,
  freq: number,
  mode: 'tail' | 'wing' | 'flipper' = 'tail'
): T {
  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) + '|' : ''}sky_swim_v3_${key}`;
  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile?.call(mat, shader, renderer);
    shader.uniforms.uSwimTime = AQUARIUM_FX_UNIFORMS.uTime;
    shader.uniforms.uCamPos = CURVE_UNIFORMS.uCamPos;
    shader.uniforms.uPlanetRadius = CURVE_UNIFORMS.uPlanetRadius;
    const deform =
      mode === 'wing'
        ? `float wSpan = abs(transformed.x);
           transformed.y += sin(uSwimTime * ${speed.toFixed(2)} + instPhase - wSpan * ${freq.toFixed(2)}) * ${amp.toFixed(3)} * wSpan;`
        : mode === 'flipper'
          ? `float fWing = max(0.0, abs(transformed.x) - 0.14);
             transformed.y += sin(uSwimTime * ${speed.toFixed(2)} + instPhase + transformed.z * 2.5) * ${amp.toFixed(3)} * fWing;`
          : `float tailW = clamp(0.18 - transformed.z, 0.0, 1.4);
             transformed.x += sin(uSwimTime * ${speed.toFixed(2)} + instPhase - transformed.z * ${freq.toFixed(2)}) * ${amp.toFixed(3)} * tailW;`;

    const vs = `uniform float uSwimTime;\n` + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float instPhase = instanceMatrix[3][0] * 0.43 + instanceMatrix[3][2] * 0.31;
      #else
        float instPhase = 0.0;
      #endif
      ${deform}`
    );
    shader.vertexShader = patchVertexCurvature(vs);
  };
  return mat;
}

export function applyOceanWaterShader<T extends THREE.Material>(
  mat: T,
  causticsTex: THREE.Texture,
  isGlass = false,
  alphaBoost = 0
): T {
  const boostTag = alphaBoost.toFixed(2);
  mat.customProgramCacheKey = () => (isGlass ? `sky_glass_fresnel_v3_${boostTag}` : `sky_ocean_caustics_v3_${boostTag}`);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = AQUARIUM_FX_UNIFORMS.uTime;
    shader.uniforms.uCaustics = { value: causticsTex };
    shader.uniforms.uCamPos = CURVE_UNIFORMS.uCamPos;
    shader.uniforms.uPlanetRadius = CURVE_UNIFORMS.uPlanetRadius;

    let vs = shader.vertexShader.replace(
      'void main() {',
      `varying vec3 vAquaLocalPos;\nvoid main() {\n  vAquaLocalPos = position;`
    );
    vs = patchVertexCurvature(vs);
    shader.vertexShader = vs;

    let fs = `uniform float uWaterTime;\nuniform sampler2D uCaustics;\nvarying vec3 vAquaLocalPos;\n` + shader.fragmentShader;
    if (isGlass) {
      fs = fs.replace(
        '#include <dithering_fragment>',
        `float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.6);
         float isGround = step(vAquaLocalPos.y, 2.8);
         float menD = min(abs(vAquaLocalPos.y - 2.35), min(abs(vAquaLocalPos.y - 0.76), abs(vAquaLocalPos.y - 0.68)));
         float menLine = (exp(-pow(menD / 0.015, 2.0)) + 0.55 * exp(-pow((menD - 0.032) / 0.010, 2.0))) * isGround;
         gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.76, 0.97, 1.0), clamp(fresnel * 0.42 + menLine * 0.72, 0.0, 1.0));
         gl_FragColor.a = clamp(${(0.06 + alphaBoost).toFixed(2)} + fresnel * 0.18 + menLine * 0.42, ${(0.06 + alphaBoost).toFixed(2)}, ${(0.55 + alphaBoost * 1.4).toFixed(2)});
         #include <dithering_fragment>`
      );
    } else {
      fs = fs.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
          vec2 p3 = vAquaLocalPos.xz + vec2(vAquaLocalPos.y * 0.56, -vAquaLocalPos.y * 0.42);
          vec2 cUv1 = p3 * 0.095 + vec2(uWaterTime * 0.036, -uWaterTime * 0.024);
          vec2 cUv2 = p3 * 0.145 - vec2(uWaterTime * 0.028, uWaterTime * 0.033);
          float c1 = texture2D(uCaustics, cUv1).a;
          float c2 = texture2D(uCaustics, cUv2).a;
          float caust = pow(clamp((c1 + c2) * 0.5, 0.0, 1.0), 1.35);
          float viewEdge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.7);
          float depthT = clamp(1.0 - (vAquaLocalPos.y - 0.15) / 2.6, 0.0, 1.0);
          vec3 absorb = exp(-vec3(2.55, 0.78, 0.34) * (0.25 + depthT * 0.95 + viewEdge * 0.62));
          vec3 deepCol = vec3(0.012, 0.19, 0.45);
          vec3 shallowCol = vec3(0.08, 0.64, 0.86);
          float rayPhase = vAquaLocalPos.x * 0.55 + vAquaLocalPos.y * 0.24 + vAquaLocalPos.z * 0.38;
          float godRay = pow(clamp(0.5 + 0.5 * sin(rayPhase * 1.85 + uWaterTime * 0.42 + c1 * 2.4), 0.0, 1.0), 2.8) * (0.35 + 0.65 * (1.0 - depthT));
          diffuseColor.rgb = mix(deepCol, shallowCol, absorb.b * 0.74 + 0.16) + vec3(0.28, 0.82, 0.96) * (caust * (0.36 - depthT * 0.14) + godRay * 0.30);
          diffuseColor.a = clamp(${(0.18 + alphaBoost).toFixed(2)} + viewEdge * 0.12 + caust * 0.04 + godRay * 0.04, ${(0.16 + alphaBoost).toFixed(2)}, ${(0.38 + alphaBoost * 1.15).toFixed(2)});`
      );
    }
    shader.fragmentShader = fs;
  };
  return mat;
}

export function applyAnimatedWaterSurface<T extends THREE.Material>(mat: T, isAquarium = true): T {
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) + '|' : ''}water_surf_${isAquarium ? 'aq' : 'lake'}_v1`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = AQUARIUM_FX_UNIFORMS.uTime;
    shader.uniforms.uCamPos = CURVE_UNIFORMS.uCamPos;
    shader.uniforms.uPlanetRadius = CURVE_UNIFORMS.uPlanetRadius;
    const vs = shader.vertexShader.replace('void main() {', `varying vec3 vWaterWPos;\nvoid main() {\n  vWaterWPos = (modelMatrix * vec4(position, 1.0)).xyz;`);
    shader.vertexShader = patchVertexCurvature(vs);
    let fs = `uniform float uWaterTime;\nvarying vec3 vWaterWPos;\n` + shader.fragmentShader;
    fs = fs.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
       vec2 wP = vWaterWPos.xz * ${isAquarium ? '2.3' : '1.0'};
       float w1 = sin(wP.x * 3.6 + uWaterTime * ${isAquarium ? '2.9' : '2.1'} + cos(wP.y * 2.9 - uWaterTime * 1.7));
       float w2 = cos(wP.y * 4.3 - uWaterTime * ${isAquarium ? '2.4' : '1.8'} + sin(wP.x * 3.1 + uWaterTime * 1.5));
       normal = normalize(normal + vec3(w1 * ${isAquarium ? '0.14' : '0.08'}, 0.0, w2 * ${isAquarium ? '0.14' : '0.08'}));`
    );
    fs = fs.replace(
      '#include <dithering_fragment>',
      `float ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
       float fres = pow(1.0 - ndv, 2.6);
       float underSign = gl_FrontFacing ? 0.0 : ${isAquarium ? '1.0' : '0.4'};
       float sparkle = pow(max(0.0, sin(vWaterWPos.x * 4.2 + uWaterTime * 2.5) * cos(vWaterWPos.z * 4.8 - uWaterTime * 2.1)), 5.0);
       vec3 skySurf = mix(vec3(0.08, 0.56, 0.80), vec3(0.68, 0.94, 1.0), fres * 0.72 + underSign * smoothstep(0.55, 0.88, ndv) * 0.55);
       gl_FragColor.rgb = mix(gl_FragColor.rgb, skySurf, clamp(0.28 + fres * 0.58 + underSign * 0.25, 0.0, 0.92)) + vec3(0.85, 0.98, 1.0) * sparkle * 0.42;
       gl_FragColor.a = clamp(gl_FragColor.a + fres * ${isAquarium ? '0.36' : '0.14'} + underSign * 0.20, ${isAquarium ? '0.26' : '0.66'}, ${isAquarium ? '0.72' : '0.92'});
       #include <dithering_fragment>`
    );
    shader.fragmentShader = fs;
  };
  return mat;
}

export function applyCausticBedShader<T extends THREE.Material>(mat: T, causticsTex: THREE.Texture, maxWaterY = 2.4): T {
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) + '|' : ''}caustic_bed_v1_${maxWaterY.toFixed(1)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = AQUARIUM_FX_UNIFORMS.uTime;
    shader.uniforms.uCaustics = { value: causticsTex };
    shader.uniforms.uCamPos = CURVE_UNIFORMS.uCamPos;
    shader.uniforms.uPlanetRadius = CURVE_UNIFORMS.uPlanetRadius;
    const vs = shader.vertexShader.replace('void main() {', `varying vec3 vBedWPos;\nvoid main() {\n  vBedWPos = (modelMatrix * vec4(position, 1.0)).xyz;`);
    shader.vertexShader = patchVertexCurvature(vs);
    let fs = `uniform float uWaterTime;\nuniform sampler2D uCaustics;\nvarying vec3 vBedWPos;\n` + shader.fragmentShader;
    fs = fs.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
       if (vBedWPos.y < ${maxWaterY.toFixed(2)}) {
         vec2 warp = vec2(sin(vBedWPos.z * 2.2 + uWaterTime * 1.5), cos(vBedWPos.x * 2.4 - uWaterTime * 1.3)) * 0.065;
         vec2 rotBed = vec2(vBedWPos.x * 0.78 - vBedWPos.z * 0.62, vBedWPos.x * 0.62 + vBedWPos.z * 0.78);
         vec2 cUvA = vBedWPos.xz * 0.54 + warp + vec2(uWaterTime * 0.045, -uWaterTime * 0.028);
         vec2 cUvB = rotBed * 0.76 - warp - vec2(uWaterTime * 0.034, uWaterTime * 0.042);
         float cA = texture2D(uCaustics, cUvA).a;
         float cB = texture2D(uCaustics, cUvB).a;
         float cVal = pow(clamp(cA * cB * 1.65 + (cA + cB) * 0.22, 0.0, 1.0), 2.1);
         float bedDepth = clamp((${maxWaterY.toFixed(2)} - vBedWPos.y) / ${Math.max(0.5, maxWaterY).toFixed(2)}, 0.0, 1.0);
         diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.28, 0.72, 0.92) + vec3(0.02, 0.14, 0.28), 0.58 + bedDepth * 0.22);
         diffuseColor.rgb += vec3(0.32, 0.88, 1.0) * cVal * (0.88 - bedDepth * 0.28);
       }`
    );
    shader.fragmentShader = fs;
  };
  return mat;
}
