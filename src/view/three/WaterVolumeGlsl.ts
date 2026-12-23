import { patchVertexCurvature } from './WorldCurveShader.ts';

export function buildWaterVolumeVert(hasTubeDepth: boolean): string {
  return patchVertexCurvature(`
${hasTubeDepth ? '#define HAS_TUBE_DEPTH\nattribute vec3 color;\n' : ''}varying vec3 vVolLocalPos;
varying vec3 vVolWPos;
varying vec3 vVolNorm;
varying vec2 vVolUv;
varying float vVolDepth;
void main() {
  vec3 transformed = position;
  vVolLocalPos = position;
  vVolUv = uv;
  #ifdef HAS_TUBE_DEPTH
    vVolDepth = clamp(color.r, 0.0, 1.0);
  #else
    vVolDepth = clamp(1.0 - uv.y, 0.0, 1.0);
  #endif
  vVolWPos = (modelMatrix * vec4(position, 1.0)).xyz;
  vVolNorm = normalize(mat3(modelMatrix) * normal);
  #include <project_vertex>
}`);
}

export const WATER_VOLUME_FRAG = `
uniform float uTime;
uniform float uSunVis;
uniform float uFogDensity;
uniform float uFlowSpeed;
uniform float uIsTube;
uniform float uGodRayStrength;
uniform float uCausticStrength;
uniform vec2 uAlphaRange;
uniform vec3 uCamPos;
uniform vec3 uFogColor;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uGlowColor;
uniform vec3 uExtinct;
uniform sampler2D uCaustics;
uniform sampler2D uWaterNor;
varying vec3 vVolLocalPos;
varying vec3 vVolWPos;
varying vec3 vVolNorm;
varying vec2 vVolUv;
varying float vVolDepth;

void main() {
  vec3 N = normalize(vVolNorm);
  vec3 V = normalize(uCamPos - vVolWPos);
  float viewEdge = pow(max(0.0001, 1.0 - abs(dot(N, V))), 1.7);
  vec2 p2 = uIsTube > 0.5
    ? vec2(vVolUv.x * 1.45, vVolDepth * 2.2)
    : (vVolLocalPos.xz * 0.1 + vec2(vVolLocalPos.y * 0.42, -vVolLocalPos.y * 0.32));
  vec2 cUv1 = p2 + vec2(uTime * 0.038 * uFlowSpeed, -uTime * 0.022);
  vec2 cUv2 = p2 * 1.48 + vec2(-uTime * 0.028 * uFlowSpeed, uTime * 0.031);
  vec3 nS = texture2D(uWaterNor, cUv1 * 0.75).xyz * 2.0 - 1.0;
  float c1 = texture2D(uCaustics, cUv1 + nS.xy * 0.04).a;
  float c2 = texture2D(uCaustics, cUv2 - nS.xy * 0.03).a;
  float caust = pow(clamp((c1 + c2) * 0.5, 0.0, 1.0), 1.35);
  float depthT = clamp(vVolDepth, 0.0, 1.0);
  vec3 absorb = exp(-uExtinct * (0.22 + depthT * 0.95 + viewEdge * 0.58));
  float rayPhase = uIsTube > 0.5
    ? (vVolUv.x * 2.4 + vVolDepth * 0.8)
    : (vVolLocalPos.x * 0.55 + vVolLocalPos.y * 0.24 + vVolLocalPos.z * 0.38);
  float godRay = pow(clamp(0.5 + 0.5 * sin(rayPhase * 1.85 + uTime * 0.45 + c1 * 2.4), 0.0, 1.0), 2.6) * (0.35 + 0.65 * (1.0 - depthT));
  vec3 waterBody = mix(uDeepColor, uShallowColor, clamp(absorb.b * 0.74 + 0.16, 0.0, 1.0));
  vec3 lit = (waterBody + uGlowColor * (caust * (1.0 - depthT * 0.35) * uCausticStrength + godRay * uGodRayStrength)) * mix(0.28, 1.06, uSunVis);
  float camD = length(vVolWPos - uCamPos);
  float fogF = 1.0 - exp(-camD * camD * uFogDensity * uFogDensity);
  vec3 col = mix(lit, uFogColor, clamp(fogF, 0.0, 0.94));
  float alpha = clamp(uAlphaRange.x + viewEdge * 0.14 + caust * 0.05 + godRay * 0.05, uAlphaRange.x, uAlphaRange.y);
  gl_FragColor = vec4(col, alpha);
}`;

export const WATER_GLASS_VERT = patchVertexCurvature(`
varying vec3 vGlassLocalPos;
varying vec3 vGlassWPos;
varying vec3 vGlassNorm;
void main() {
  vec3 transformed = position;
  vGlassLocalPos = position;
  vGlassWPos = (modelMatrix * vec4(position, 1.0)).xyz;
  vGlassNorm = normalize(mat3(modelMatrix) * normal);
  #include <project_vertex>
}`);

export const WATER_GLASS_FRAG = `
uniform float uTime;
uniform float uSunVis;
uniform float uWaterY;
uniform float uMeniscusMaxZ;
uniform float uAlphaBase;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uFogColor;
varying vec3 vGlassLocalPos;
varying vec3 vGlassWPos;
varying vec3 vGlassNorm;

void main() {
  vec3 N = normalize(vGlassNorm);
  vec3 V = normalize(uCamPos - vGlassWPos);
  vec3 S = normalize(uSunDir);
  float ndv = abs(dot(N, V));
  float fres = pow(max(0.0001, 1.0 - ndv), 2.5);
  vec3 R = reflect(-V, N);
  float sunSpec = pow(max(0.0, dot(R, S)), 96.0) * uSunVis;
  float menD = abs(vGlassLocalPos.y - uWaterY);
  float inWaterZ = step(vGlassLocalPos.z, uMeniscusMaxZ);
  float menLine = (exp(-pow(menD / 0.015, 2.0)) + 0.55 * exp(-pow((menD - 0.032) / 0.01, 2.0))) * step(-50.0, uWaterY) * inWaterZ;
  vec3 skyCol = mix(uFogColor, vec3(0.76, 0.97, 1.0) * mix(0.32, 1.0, uSunVis), 0.55);
  vec3 col = mix(vec3(0.82, 0.96, 1.0) * mix(0.36, 1.0, uSunVis), skyCol, fres * 0.68)
    + vec3(0.82, 0.98, 1.0) * menLine * 0.72 + uSunColor * sunSpec * 0.85;
  float alpha = clamp(uAlphaBase + fres * 0.22 + menLine * 0.42 + sunSpec * 0.35, uAlphaBase, 0.78);
  gl_FragColor = vec4(col, alpha);
}`;