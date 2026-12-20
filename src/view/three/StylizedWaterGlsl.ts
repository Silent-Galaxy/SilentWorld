export const WATER_VERT_SHADER = `
uniform float uTime;
uniform vec3 uCamPos;
uniform float uPlanetRadius;
uniform float uWaveScale;
attribute vec3 color;
varying vec3 vWPos;
varying vec2 vBaseXZ;
varying float vDepth;
varying float vWaveH;
varying vec2 vWaveSlope;
varying float vJacobian;
varying vec4 vReflCoord;
uniform mat4 uReflMatrix;

void main() {
  float depth = clamp(color.r, 0.0, 1.0);
  vec4 baseW = modelMatrix * vec4(position, 1.0);
  vec2 p = baseW.xz;
  float sf = smoothstep(0.0, 0.28, depth) * uWaveScale;
  vec3 disp = vec3(0.0);
  vec2 slope = vec2(0.0);
  float jxx = 1.0; float jzz = 1.0; float jxz = 0.0;
  float a0 = 0.14 * sf; float k0 = 6.2831853 / 19.0; float ph0 = k0 * (dot(vec2(0.8602, 0.5099), p) - sqrt(9.81 / k0) * 0.72 * uTime);
  float s0 = sin(ph0); float c0 = cos(ph0); disp += vec3(0.8602 * 0.42 * a0 * c0, a0 * s0, 0.5099 * 0.42 * a0 * c0); slope += vec2(0.8602, 0.5099) * (k0 * a0 * c0); jxx -= 0.7399 * 0.42 * k0 * a0 * s0; jzz -= 0.2600 * 0.42 * k0 * a0 * s0; jxz -= 0.4386 * 0.42 * k0 * a0 * s0;
  float a1 = 0.085 * sf; float k1 = 6.2831853 / 11.5; float ph1 = k1 * (dot(vec2(-0.5408, 0.8412), p) - sqrt(9.81 / k1) * 0.72 * uTime);
  float s1 = sin(ph1); float c1 = cos(ph1); disp += vec3(-0.5408 * 0.38 * a1 * c1, a1 * s1, 0.8412 * 0.38 * a1 * c1); slope += vec2(-0.5408, 0.8412) * (k1 * a1 * c1); jxx -= 0.2925 * 0.38 * k1 * a1 * s1; jzz -= 0.7076 * 0.38 * k1 * a1 * s1; jxz += 0.4549 * 0.38 * k1 * a1 * s1;
  float a2 = 0.048 * sf; float k2 = 6.2831853 / 6.8; float ph2 = k2 * (dot(vec2(0.2800, -0.9600), p) - sqrt(9.81 / k2) * 0.72 * uTime);
  float s2 = sin(ph2); float c2 = cos(ph2); disp += vec3(0.2800 * 0.32 * a2 * c2, a2 * s2, -0.9600 * 0.32 * a2 * c2); slope += vec2(0.2800, -0.9600) * (k2 * a2 * c2); jxx -= 0.0784 * 0.32 * k2 * a2 * s2; jzz -= 0.9216 * 0.32 * k2 * a2 * s2; jxz += 0.2688 * 0.32 * k2 * a2 * s2;
  float a3 = 0.025 * sf; float k3 = 6.2831853 / 4.1; float ph3 = k3 * (dot(vec2(-0.9116, -0.4109), p) - sqrt(9.81 / k3) * 0.72 * uTime);
  float s3 = sin(ph3); float c3 = cos(ph3); disp += vec3(-0.9116 * 0.25 * a3 * c3, a3 * s3, -0.4109 * 0.25 * a3 * c3); slope += vec2(-0.9116, -0.4109) * (k3 * a3 * c3); jxx -= 0.8310 * 0.25 * k3 * a3 * s3; jzz -= 0.1688 * 0.25 * k3 * a3 * s3; jxz -= 0.3746 * 0.25 * k3 * a3 * s3;
  vec3 worldPos = baseW.xyz + disp;
  vWPos = worldPos;
  vBaseXZ = baseW.xz;
  vDepth = depth;
  vWaveH = disp.y;
  vWaveSlope = slope;
  vJacobian = jxx * jzz - jxz * jxz;
  vec2 dHoriz = worldPos.xz - uCamPos.xz;
  worldPos.y -= dot(dHoriz, dHoriz) / (2.0 * uPlanetRadius);
  vReflCoord = uReflMatrix * vec4(worldPos, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}`;

export const WATER_FRAG_SHADER = `
uniform float uTime;
uniform float uFogDensity;
uniform float uSunVis;
uniform float uWaveScale;
uniform float uHasInflow;
uniform float uMarshMix;
uniform vec3 uCamPos;
uniform vec3 uFogColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uCloudColor;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uSssColor;
uniform vec2 uInflowPos;
uniform sampler2D uWaterNor;
uniform sampler2D uCaustics;
uniform sampler2D uMarshAlgae;
uniform sampler2D uWaterFoam;
uniform sampler2D uRippleTex, uReflTex;
uniform vec2 uRippleOrigin; uniform float uRippleSpan, uRippleActive, uReflMix;
varying vec3 vWPos;
varying vec2 vBaseXZ;
varying float vDepth;
varying float vWaveH;
varying vec2 vWaveSlope;
varying float vJacobian;
varying vec4 vReflCoord;

void main() {
  float depth = clamp(vDepth, 0.0, 1.0);
  float camD = length(vWPos - uCamPos);
  vec2 rot2 = vec2(vBaseXZ.x * 0.8 - vBaseXZ.y * 0.6, vBaseXZ.x * 0.6 + vBaseXZ.y * 0.8);
  float flowSpd = mix(1.0, 0.22, uMarshMix);
  vec2 uv1 = vBaseXZ * 0.11 + vec2(uTime * 0.032, uTime * 0.021) * flowSpd;
  vec2 uv2 = rot2 * 0.27 - vec2(uTime * 0.026, uTime * 0.035) * flowSpd;
  vec3 n1 = texture2D(uWaterNor, uv1).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(uWaterNor, uv2).xyz * 2.0 - 1.0;

  vec2 inflowDelta = vBaseXZ - uInflowPos;
  float inflowDist = length(inflowDelta);
  float inflowMask = uHasInflow * (1.0 - smoothstep(2.0, 24.0, inflowDist));
  vec2 inflowGrad = (inflowDelta / max(0.5, inflowDist)) * sin(inflowDist * 2.3 - uTime * 4.4) * inflowMask * 0.24;

  vec2 ripTilt = vec2(0.0); float ripFoam = 0.0;
  if (uRippleActive > 0.5) {
    vec2 rUv = (vBaseXZ - uRippleOrigin) / uRippleSpan + 0.5;
    float edgeFade = smoothstep(0.01, 0.14, min(min(rUv.x, 1.0 - rUv.x), min(rUv.y, 1.0 - rUv.y)));
    vec4 rS = texture2D(uRippleTex, clamp(rUv, 0.0, 1.0));
    ripTilt = (rS.gb - 0.5) * 2.4 * edgeFade; ripFoam = rS.a * edgeFade * 0.55;
  }
  float norWeight = mix(1.0, 0.28 + 0.72 * inflowMask, uMarshMix);
  vec2 surfTilt = -vWaveSlope * 2.2 + (n1.xy * 0.30 + n2.xy * 0.24) * norWeight - inflowGrad + ripTilt;
  vec3 wNorm = normalize(vec3(surfTilt.x, 1.0, surfTilt.y));

  vec3 vDir = normalize(uCamPos - vWPos);
  vec3 sDir = normalize(uSunDir);
  float ndl = clamp(dot(wNorm, sDir), 0.0, 1.0) * 0.55 + 0.45;
  float ndv = clamp(abs(dot(wNorm, vDir)), 0.0, 1.0);
  float fres = 0.03 + 0.97 * pow(max(0.0001, 1.0 - ndv), mix(3.6, 4.4, uMarshMix));

  vec2 cUv1 = vBaseXZ * 0.20 + n1.xy * 0.06 + vec2(uTime * 0.034, -uTime * 0.024) * flowSpd;
  vec2 cUv2 = rot2 * 0.34 + n2.xy * 0.05 - vec2(uTime * 0.029, uTime * 0.038) * flowSpd;
  float caustRaw = (texture2D(uCaustics, cUv1).a + texture2D(uCaustics, cUv2).a) * 0.5;
  float caust = pow(max(0.001, clamp(caustRaw, 0.0, 1.0)), 1.25);
  float caustAtten = mix(1.0 - smoothstep(0.10, 0.88, depth), (1.0 - smoothstep(0.04, 0.30, depth)) * 0.45, uMarshMix);
  float caustVis = mix(0.24, 1.0, caustAtten) * uSunVis;

  vec3 extinct = mix(vec3(2.1, 0.65, 0.38), vec3(4.8, 3.6, 6.2), uMarshMix);
  vec3 beer = exp(-extinct * depth * 1.15);
  vec3 baseCol = mix(uDeepColor, uShallowColor, clamp(beer.g * 0.85 + 0.15, 0.0, 1.0));
  vec3 caustTint = mix(vec3(0.20, 0.60, 0.74), vec3(0.24, 0.36, 0.16), uMarshMix);
  baseCol += caustTint * caust * caustVis * 0.56;

  vec3 sssDir = normalize(sDir + wNorm * 0.45);
  float sssView = pow(max(0.0001, dot(vDir, -sssDir)), 3.0);
  float sssMask = clamp(vWaveH * 2.4 + (1.0 - depth) * 0.26 + 0.14, 0.0, 1.0);
  vec3 sssGlow = uSssColor * uSunColor * (sssView * 0.72 + 0.28) * sssMask * mix(0.46, 0.18, uMarshMix) * uSunVis;

  float algaeMask = 0.0;
  vec3 algaeCol = vec3(0.22, 0.34, 0.13);
  if (uMarshMix > 0.02) {
    vec2 aUv1 = vBaseXZ * 0.075 + vec2(uTime * 0.004, -uTime * 0.003);
    vec2 aUv2 = rot2 * 0.16 - vec2(uTime * 0.003, uTime * 0.005);
    vec3 ag1 = texture2D(uMarshAlgae, aUv1).rgb;
    vec3 ag2 = texture2D(uMarshAlgae, aUv2).rgb;
    float scum = ag1.g * 0.62 + ag2.g * 0.38;
    float duck = ag1.r * 0.55 + ag2.r * 0.45;
    float calmZone = (1.0 - smoothstep(0.18, 0.86, depth)) * (1.0 - inflowMask * 0.92);
    algaeMask = smoothstep(0.24, 0.72, scum * (0.55 + 0.65 * calmZone)) * uMarshMix;
    algaeCol = mix(vec3(0.15, 0.24, 0.10), vec3(0.32, 0.48, 0.16), smoothstep(0.25, 0.78, duck));
    algaeCol *= 0.82 + 0.32 * ag1.b;
  }

  vec3 reflCol = mix(uFogColor * 0.92, mix(vec3(0.05, 0.11, 0.26), vec3(0.24, 0.58, 0.95), uSunVis), clamp(abs(reflect(-vDir, wNorm).y) * 1.45, 0.0, 1.0));
  reflCol = mix(reflCol, uCloudColor * mix(0.28, 0.98, uSunVis), smoothstep(0.26, 0.76, n1.x * 0.55 + n2.y * 0.45 + 0.5) * 0.22);
  if (uReflMix > 0.01 && uMarshMix < 0.5 && vReflCoord.w > 0.001) {
    vec2 projUv = vReflCoord.xy / vReflCoord.w + surfTilt * 0.042;
    vec3 envPlanar = texture2D(uReflTex, clamp(projUv, 0.004, 0.996)).rgb;
    reflCol = mix(reflCol, envPlanar, uReflMix * smoothstep(0.02, 0.18, depth));
  }
  vec3 halfV = normalize(sDir + vDir);
  float spec = (pow(max(dot(wNorm, halfV), 0.0001), 160.0) * 1.25 + pow(max(dot(wNorm, halfV), 0.0001), 24.0) * 0.22) * uSunVis * (1.0 - algaeMask * 0.92);

  vec3 foamA = texture2D(uWaterFoam, vBaseXZ * 0.18 + vec2(uTime * 0.04, uTime * 0.025)).rgb;
  vec3 foamB = texture2D(uWaterFoam, rot2 * 0.31 - vec2(uTime * 0.032, -uTime * 0.028)).rgb;
  float foamPat = clamp(foamA.r * 0.55 + foamB.g * 0.45, 0.0, 1.0);
  float crestH = clamp(vWaveH / max(0.08, 0.24 * max(0.2, uWaveScale)), 0.0, 1.0);
  float rawCrest = max(clamp((1.0 - vJacobian) * 3.8, 0.0, 1.0), smoothstep(0.52, 0.96, crestH) * 0.58);
  float crestFoam = smoothstep(0.40, 0.90, rawCrest + (foamPat - 0.35) * 0.42 * step(0.05, rawCrest)) * (1.0 - uMarshMix * 0.85);
  float shoreBand = 1.0 - smoothstep(0.0, 0.18, depth);
  float lap = sin(depth * 34.0 - uTime * 2.2 * flowSpd + n1.x * 2.4) * 0.5 + 0.5;
  float shoreFoam = smoothstep(0.24, 0.72, shoreBand * (0.58 + 0.42 * lap) + foamPat * 0.48 * shoreBand) * (1.0 - uMarshMix * 0.68);
  float plungeFoam = uHasInflow * (1.0 - smoothstep(1.8, 16.0, inflowDist)) * (0.35 + 0.65 * foamPat) * 0.92;
  float totalFoam = clamp(max(max(shoreFoam, crestFoam), max(plungeFoam, ripFoam)), 0.0, 0.95);

  vec3 col;
  float alpha;
  if (uCamPos.y < vWPos.y - 0.02) {
    vec3 rayToSurf = -vDir;
    float cosInc = clamp(dot(rayToSurf, wNorm), 0.0, 1.0);
    float crit = mix(0.65, 0.72, uMarshMix);
    float snellWin = smoothstep(crit - 0.11, crit + 0.13, cosInc);
    float rimBand = pow(clamp(1.0 - abs(cosInc - crit) * 4.8, 0.0, 1.0), 1.6);

    vec3 skyOpening = mix(vec3(0.22, 0.76, 0.94), mix(vec3(0.90, 0.98, 1.0), uSunColor, 0.32), smoothstep(crit + 0.04, 0.94, cosInc)) * mix(0.28, 1.34, uSunVis);
    if (uMarshMix > 0.02) {
      vec3 marshWin = mix(vec3(0.26, 0.40, 0.18), vec3(0.55, 0.68, 0.38), smoothstep(crit + 0.05, 0.94, cosInc)) * mix(0.28, 1.05, uSunVis);
      skyOpening = mix(skyOpening, marshWin, uMarshMix);
    }

    vec3 tirDeep = mix(vec3(0.01, 0.28, 0.50), vec3(0.07, 0.12, 0.05), uMarshMix);
    vec3 tirShallow = mix(vec3(0.04, 0.54, 0.78), vec3(0.14, 0.23, 0.10), uMarshMix);
    float waveGlint = clamp(pow(max(0.0, dot(reflect(rayToSurf, -wNorm), sDir)), 18.0) * 0.65 + caust * 0.32, 0.0, 1.0);
    vec3 tirCol = mix(tirDeep, tirShallow, clamp(n1.x * 0.45 + n2.y * 0.45 + 0.5, 0.0, 1.0));
    tirCol += mix(vec3(0.34, 0.86, 1.0), vec3(0.42, 0.56, 0.30), uMarshMix) * (waveGlint * 0.50 + rimBand * (0.45 + 0.55 * foamPat)) * uSunVis;

    vec3 bubbleCrest = mix(vec3(0.86, 0.98, 1.0), vec3(0.62, 0.72, 0.50), uMarshMix) * smoothstep(0.34, 0.82, foamPat) * (0.45 + 0.55 * rimBand);
    col = mix(tirCol, skyOpening, snellWin);
    col = mix(col, bubbleCrest, clamp((rimBand * 0.44 + totalFoam * 0.55) * (1.0 - uMarshMix * 0.55), 0.0, 0.76));
    float uwFogF = 1.0 - exp(-camD * camD * uFogDensity * uFogDensity);
    col = mix(col, uFogColor, clamp(uwFogF, 0.0, 0.98));
    alpha = smoothstep(0.0, 0.04, depth) * mix(0.96, 0.58, snellWin);
  } else {
    vec3 waterBody = baseCol * mix(0.32, 1.05, uSunVis) * ndl + sssGlow;
    float fresAmount = clamp(fres * mix(0.62, 0.44, uMarshMix), 0.0, 0.74) * (1.0 - algaeMask * 0.88);
    vec3 lit = mix(waterBody, reflCol, fresAmount) + uSunColor * spec * (1.0 - totalFoam * 0.75);
    lit = mix(lit, algaeCol * mix(0.38, 1.02, uSunVis) * ndl, algaeMask * 0.88);
    vec3 foamCol = mix(vec3(0.88, 0.97, 1.0), mix(uCloudColor, vec3(0.66, 0.74, 0.56), uMarshMix * 0.42), 0.5) * mix(0.35, 1.0, uSunVis) * (0.78 + 0.22 * ndl);
    col = mix(lit, foamCol, totalFoam);
    float fogF = 1.0 - exp(-camD * camD * uFogDensity * uFogDensity);
    col = mix(col, uFogColor, clamp(fogF, 0.0, 0.96));
    float depthAlpha = mix(mix(0.26, 0.94, smoothstep(0.03, 0.72, depth)), mix(0.76, 0.98, smoothstep(0.03, 0.35, depth)), uMarshMix);
    alpha = smoothstep(0.0, 0.055, depth) * clamp(depthAlpha + fres * 0.12 + totalFoam * 0.16 + algaeMask * 0.24, 0.0, 0.99);
  }
  gl_FragColor = vec4(col, alpha);
}`;