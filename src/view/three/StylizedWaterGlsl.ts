export function buildWaterCoreVert(hasVertexDepth: boolean): string {
  return `
${hasVertexDepth ? '#define HAS_WATER_DEPTH\nattribute vec3 color;\n' : ''}uniform float uTime;
uniform float uWaveScale;
uniform float uSwellVar;
uniform float uDefaultDepth;
uniform float uFlowMode;
uniform vec3 uCamPos;
uniform float uPlanetRadius;
uniform mat4 uReflMatrix;
varying vec3 vWPos;
varying vec2 vBaseXZ;
varying vec2 vUv;
varying float vDepth;
varying float vWaveH;
varying vec2 vWaveSlope;
varying float vJacobian;
varying vec4 vReflCoord;

void evalGerstner(
  vec2 p, float sf, vec2 dir, float wl, float amp, float steep,
  inout vec3 disp, inout vec2 slope, inout float jxx, inout float jzz, inout float jxz
) {
  float k = 6.2831853 / wl;
  float ph = k * (dot(dir, p) - sqrt(9.81 / k) * 0.72 * uTime);
  float s = sin(ph);
  float c = cos(ph);
  float a = amp * sf;
  disp += vec3(dir.x * steep * a * c, a * s, dir.y * steep * a * c);
  slope += dir * (k * a * c);
  float ka = k * a * steep * s;
  jxx -= dir.x * dir.x * ka;
  jzz -= dir.y * dir.y * ka;
  jxz -= dir.x * dir.y * ka;
}

void main() {
  #ifdef HAS_WATER_DEPTH
    float depth = clamp(color.r, 0.0, 1.0);
  #else
    float depth = clamp(uDefaultDepth, 0.0, 1.0);
  #endif
  vec4 baseW = modelMatrix * vec4(position, 1.0);
  vec2 p = baseW.xz;
  vec3 disp = vec3(0.0);
  vec2 slope = vec2(0.0);
  float jxx = 1.0; float jzz = 1.0; float jxz = 0.0;
  if (uWaveScale > 0.005 && uFlowMode < 0.5) {
    float distFade = smoothstep(185.0, 72.0, length(p - uCamPos.xz));
    float setEnv = 1.0;
    if (uSwellVar > 0.05) {
      float g1 = pow(0.5 + 0.5 * sin(uTime * 0.24 + dot(p, vec2(0.031, 0.025))), 2.2);
      float g2 = pow(0.5 + 0.5 * cos(uTime * 0.17 - dot(p, vec2(0.021, -0.029))), 1.8);
      setEnv = mix(1.0, 0.42 + 1.48 * max(g1, g2 * 0.85), uSwellVar);
    }
    float sf = smoothstep(0.0, 0.18, depth) * uWaveScale * setEnv * distFade;
    if (sf > 0.005) {
      evalGerstner(p, sf, vec2(0.8602, 0.5099), 19.0, 0.14, 0.42, disp, slope, jxx, jzz, jxz);
      evalGerstner(p, sf, vec2(-0.5408, 0.8412), 11.5, 0.085, 0.38, disp, slope, jxx, jzz, jxz);
      evalGerstner(p, sf, vec2(0.2800, -0.9600), 6.8, 0.048, 0.32, disp, slope, jxx, jzz, jxz);
      evalGerstner(p, sf, vec2(-0.9116, -0.4109), 4.1, 0.025, 0.25, disp, slope, jxx, jzz, jxz);
    }
  }
  vec3 worldPos = baseW.xyz + disp;
  vWPos = worldPos;
  vBaseXZ = baseW.xz;
  vUv = uv;
  vDepth = depth;
  vWaveH = disp.y;
  vWaveSlope = slope;
  vJacobian = jxx * jzz - jxz * jxz;
  vec2 dBaseH = baseW.xz - uCamPos.xz;
  vec4 flatCurved = vec4(baseW.x, baseW.y - dot(dBaseH, dBaseH) / (2.0 * uPlanetRadius), baseW.z, 1.0);
  vReflCoord = uReflMatrix * flatCurved;
  vec2 dHoriz = worldPos.xz - uCamPos.xz;
  worldPos.y -= dot(dHoriz, dHoriz) / (2.0 * uPlanetRadius);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}`;
}

export const WATER_VERT_SHADER = buildWaterCoreVert(true);

export const WATER_FRAG_SHADER = `
uniform float uTime, uFogDensity, uSunVis, uWaveScale, uNormalAmp, uFlowSpeed, uFlowMode;
uniform float uHasInflow, uMarshMix, uCausticStrength, uSssStrength, uFresnelPow, uReflStrength;
uniform float uFoamStrength, uShoreFoamStrength, uRippleSpan, uRippleActive, uReflMix;
uniform vec2 uInflowPos, uRippleOrigin, uOpacityRange;
uniform vec3 uCamPos, uFogColor, uSunDir, uSunColor, uCloudColor, uShallowColor, uDeepColor, uSssColor, uExtinct;
uniform sampler2D uWaterNor, uCaustics, uMarshAlgae, uWaterFoam, uRippleTex, uReflTex;
varying vec3 vWPos;
varying vec2 vBaseXZ, vUv, vWaveSlope;
varying float vDepth, vWaveH, vJacobian;
varying vec4 vReflCoord;

void main() {
  float depth = clamp(vDepth, 0.0, 1.0);
  float camD = length(vWPos - uCamPos);
  vec2 rot2 = vec2(vBaseXZ.x * 0.8 - vBaseXZ.y * 0.6, vBaseXZ.x * 0.6 + vBaseXZ.y * 0.8);
  vec2 n1xy; vec2 n2xy; vec2 microN = vec2(0.0);
  float inflowDist = length(vBaseXZ - uInflowPos);
  float inflowMask = uHasInflow * (1.0 - smoothstep(2.0, 24.0, inflowDist));
  vec2 inflowGrad = vec2(0.0);
  vec2 ripTilt = vec2(0.0); float ripFoam = 0.0;
  float caust = 0.0; float foamPat = 0.0; float totalFoam = 0.0;
  float edgeMask = 1.0;

  if (uFlowMode > 0.5) {
    float cascade = depth;
    float spd = mix(0.55, 2.35, cascade) * uFlowSpeed;
    vec2 uvA = vec2(vUv.x * 2.6, vUv.y * 0.45 - uTime * spd);
    vec2 uvB = vec2(vUv.x * 4.9 + 0.37, vUv.y * 0.78 - uTime * (spd * 1.46));
    n1xy = texture2D(uWaterNor, uvA * 1.35).xy * 2.0 - 1.0;
    n2xy = texture2D(uWaterNor, uvB * 1.15).xy * 2.0 - 1.0;
    vec2 adv = vec2(n1xy.x + n2xy.x, n1xy.y - n2xy.y) * 0.045;
    caust = (texture2D(uCaustics, uvA + adv).a + texture2D(uCaustics, uvB - adv).a) * 0.5;
    foamPat = (texture2D(uWaterFoam, uvA * 1.45 + adv).r + texture2D(uWaterFoam, uvB * 1.2).g) * 0.5;
    edgeMask = sin(clamp(vUv.x, 0.0, 1.0) * 3.1415926);
    float streak = 0.5 + 0.5 * sin(vUv.x * 30.0 + uvA.y * 6.5 + caust * 3.2);
    float ripple = clamp(0.5 + 0.5 * (n1xy.x + n2xy.y), 0.0, 1.0);
    float bankFoam = smoothstep(0.58, 0.14, edgeMask) * (0.48 + 0.45 * foamPat) * uShoreFoamStrength;
    float rapids = smoothstep(0.32, 0.85, foamPat * (0.55 + cascade * 0.85)) * (0.35 + cascade * 0.65);
    totalFoam = clamp((pow(max(0.001, caust), 1.25) * (0.42 + cascade * 0.72) + cascade * (0.38 * streak + 0.28 * ripple) + bankFoam + rapids * 0.52) * uFoamStrength, 0.0, 0.95);
  } else {
    float flowSpd = uFlowSpeed;
    vec2 wWarp = vec2(sin(vBaseXZ.y * 0.27 + uTime * 0.42 * flowSpd), cos(vBaseXZ.x * 0.23 - uTime * 0.35 * flowSpd)) * 0.085;
    n1xy = texture2D(uWaterNor, vBaseXZ * 0.095 + wWarp + vec2(uTime * 0.028, uTime * 0.019) * flowSpd).xy * 2.0 - 1.0;
    if (camD < 95.0) {
      n2xy = texture2D(uWaterNor, rot2 * 0.24 - wWarp * 0.7 - vec2(uTime * 0.022, uTime * 0.031) * flowSpd).xy * 2.0 - 1.0;
      float microFade = smoothstep(42.0, 10.0, camD);
      if (microFade > 0.01) microN = (texture2D(uWaterNor, vBaseXZ * 0.58 - vec2(uTime * 0.036, -uTime * 0.028) * flowSpd).xy * 2.0 - 1.0) * 0.16 * microFade;
      float orgInflow = smoothstep(1.5, 14.0, inflowDist);
      float inNoise = n1xy.x * 2.2 + n2xy.y * 1.8;
      inflowGrad = (vBaseXZ - uInflowPos) / max(0.5, inflowDist) * sin(inflowDist * 2.1 - uTime * 4.2 + inNoise) * uHasInflow * (1.0 - orgInflow) * 0.20;
      if (uRippleActive > 0.5) {
        vec2 rUv = (vBaseXZ - uRippleOrigin) / uRippleSpan + 0.5;
        float edgeFade = smoothstep(0.01, 0.14, min(min(rUv.x, 1.0 - rUv.x), min(rUv.y, 1.0 - rUv.y)));
        vec4 rS = texture2D(uRippleTex, clamp(rUv, 0.0, 1.0));
        ripTilt = (rS.gb - 0.5) * 2.4 * edgeFade; ripFoam = rS.a * edgeFade * 0.55;
      }
      vec2 cUv1 = vBaseXZ * 0.19 + n1xy * 0.065 + vec2(uTime * 0.032, -uTime * 0.022) * flowSpd;
      vec2 cUv2 = rot2 * 0.32 + n2xy * 0.055 - vec2(uTime * 0.026, uTime * 0.034) * flowSpd;
      caust = pow(max(0.001, clamp((texture2D(uCaustics, cUv1).a + texture2D(uCaustics, cUv2).a) * 0.5, 0.0, 1.0)), 1.25);
      vec3 foamA = texture2D(uWaterFoam, vBaseXZ * 0.18 + vec2(uTime * 0.038, uTime * 0.024) * flowSpd).rgb;
      vec3 foamB = texture2D(uWaterFoam, rot2 * 0.31 - vec2(uTime * 0.030, -uTime * 0.026) * flowSpd).rgb;
      foamPat = clamp(foamA.r * 0.55 + foamB.g * 0.45, 0.0, 1.0);
      float crestH = clamp(vWaveH / max(0.08, 0.34 * max(0.2, uWaveScale)), 0.0, 1.0);
      float rawCrest = max(clamp((1.0 - vJacobian) * 3.8, 0.0, 1.0), smoothstep(0.52, 0.96, crestH) * 0.58);
      float crestFoam = smoothstep(0.40, 0.90, rawCrest + (foamPat - 0.35) * 0.42 * step(0.05, rawCrest)) * uFoamStrength;
      float shoreBand = 1.0 - smoothstep(0.0, 0.18, depth);
      float lap = sin(depth * 34.0 - uTime * 2.2 * flowSpd + n1xy.x * 2.4) * 0.5 + 0.5;
      float shoreFoam = smoothstep(0.24, 0.72, shoreBand * (0.58 + 0.42 * lap) + foamPat * 0.48 * shoreBand) * uShoreFoamStrength;
      float plungeFoam = uHasInflow * (1.0 - smoothstep(1.8, 12.0, inflowDist)) * (0.35 + 0.65 * foamPat) * 0.85;
      totalFoam = clamp(max(max(shoreFoam, crestFoam), max(plungeFoam, ripFoam)), 0.0, 0.95);
    } else {
      n2xy = n1xy.yx * 0.75;
      foamPat = 0.4;
      float shoreBand = 1.0 - smoothstep(0.0, 0.14, depth);
      totalFoam = shoreBand * 0.45 * uShoreFoamStrength;
    }
  }

  float norWeight = uNormalAmp + inflowMask * 0.45;
  vec2 surfTilt = -vWaveSlope * 2.2 + (n1xy * 0.30 + n2xy * 0.24 + microN) * norWeight - inflowGrad + ripTilt;
  vec3 wNorm = normalize(vec3(surfTilt.x, 1.0, surfTilt.y));
  vec3 vDir = normalize(uCamPos - vWPos);
  vec3 sDir = normalize(uSunDir);
  float ndl = clamp(dot(wNorm, sDir), 0.0, 1.0) * 0.55 + 0.45;
  float ndv = clamp(abs(dot(wNorm, vDir)), 0.0, 1.0);
  float fres = 0.025 + 0.975 * pow(max(0.0001, 1.0 - ndv), uFresnelPow);

  float caustAtten = mix(1.0 - smoothstep(0.10, 0.88, depth), (1.0 - smoothstep(0.04, 0.30, depth)) * 0.45, uMarshMix);
  float caustVis = mix(0.24, 1.0, caustAtten) * uCausticStrength * uSunVis;
  vec3 beer = exp(-uExtinct * depth * 1.15);
  vec3 baseCol = uFlowMode > 0.5
    ? mix(uDeepColor, uShallowColor, clamp(edgeMask * 0.62 + caust * 0.28 + depth * 0.38, 0.0, 1.0))
    : mix(uDeepColor, uShallowColor, clamp(beer.g * 0.85 + 0.15, 0.0, 1.0));
  vec3 caustTint = mix(vec3(0.20, 0.60, 0.74), vec3(0.24, 0.36, 0.16), uMarshMix);
  baseCol += caustTint * caust * caustVis * 0.56;

  vec3 sssDir = normalize(sDir + wNorm * 0.45);
  float sssView = pow(max(0.0001, dot(vDir, -sssDir)), 3.0);
  float sssMask = clamp(vWaveH * 2.4 + (1.0 - depth) * 0.26 + 0.14, 0.0, 1.0);
  vec3 sssGlow = uSssColor * uSunColor * (sssView * 0.72 + 0.28) * sssMask * 0.44 * uSssStrength * uSunVis;

  float algaeMask = 0.0; vec3 algaeCol = vec3(0.22, 0.34, 0.13);
  if (uMarshMix > 0.02 && uFlowMode < 0.5 && camD < 95.0) {
    vec3 ag1 = texture2D(uMarshAlgae, vBaseXZ * 0.075 + vec2(uTime * 0.004, -uTime * 0.003)).rgb;
    vec3 ag2 = texture2D(uMarshAlgae, rot2 * 0.16 - vec2(uTime * 0.003, uTime * 0.005)).rgb;
    float scum = ag1.g * 0.62 + ag2.g * 0.38;
    float calmZone = (1.0 - smoothstep(0.18, 0.86, depth)) * (1.0 - inflowMask * 0.92);
    algaeMask = smoothstep(0.24, 0.72, scum * (0.55 + 0.65 * calmZone)) * uMarshMix;
    algaeCol = mix(vec3(0.15, 0.24, 0.10), vec3(0.32, 0.48, 0.16), smoothstep(0.25, 0.78, ag1.r * 0.55 + ag2.r * 0.45)) * (0.82 + 0.32 * ag1.b);
  }

  vec3 rDir = reflect(-vDir, wNorm);
  float rUp = clamp(abs(rDir.y), 0.0, 1.0);
  vec3 skyZen = mix(vec3(0.04, 0.09, 0.22), vec3(0.18, 0.48, 0.88), uSunVis);
  vec3 skyHor = mix(uFogColor * 0.92, mix(uFogColor, uSunColor * 0.85, 0.18 * max(0.0, dot(rDir, sDir))), uSunVis);
  vec3 reflCol = mix(skyHor, skyZen, smoothstep(0.0, 0.68, rUp));
  float cloudPat = smoothstep(0.26, 0.78, n1xy.x * 0.48 + n2xy.y * 0.38 + (rDir.x + rDir.z) * 0.18 + 0.46);
  reflCol = mix(reflCol, uCloudColor * mix(0.28, 0.96, uSunVis), cloudPat * 0.24 * smoothstep(0.04, 0.45, rUp));
  reflCol += uSunColor * pow(max(dot(rDir, sDir), 0.0), 42.0) * 0.38 * uSunVis;
  if (uReflMix > 0.01 && vReflCoord.w > 0.001) {
    vec2 rawUv = vReflCoord.xy / vReflCoord.w;
    float uvEdge = smoothstep(0.0, 0.09, min(min(rawUv.x, 1.0 - rawUv.x), min(rawUv.y, 1.0 - rawUv.y)));
    vec2 rippleOff = vec2(surfTilt.x * 0.022 + surfTilt.y * 0.012, surfTilt.y * 0.024) * uvEdge;
    vec3 envPlanar = texture2D(uReflTex, clamp(rawUv + rippleOff, 0.003, 0.997)).rgb;
    reflCol = mix(reflCol, envPlanar, uReflMix * uvEdge * smoothstep(0.015, 0.16, depth) * mix(1.0, 0.52, uMarshMix));
  }
  vec3 halfV = normalize(sDir + vDir);
  float spec = (pow(max(dot(wNorm, halfV), 0.0001), 160.0) * 1.25 + pow(max(dot(wNorm, halfV), 0.0001), 24.0) * 0.22) * uSunVis * (1.0 - algaeMask * 0.92);

  vec3 col; float alpha;
  if (uCamPos.y < vWPos.y - 0.02) {
    vec3 rayToSurf = -vDir;
    float cosInc = clamp(dot(rayToSurf, wNorm), 0.0, 1.0);
    float crit = mix(0.65, 0.72, uMarshMix);
    float snellWin = smoothstep(crit - 0.11, crit + 0.13, cosInc);
    float rimBand = pow(clamp(1.0 - abs(cosInc - crit) * 4.8, 0.0001, 1.0), 1.6);
    vec3 skyOpen = mix(mix(vec3(0.22, 0.76, 0.94), mix(vec3(0.90, 0.98, 1.0), uSunColor, 0.32), smoothstep(crit + 0.04, 0.94, cosInc)) * mix(0.28, 1.34, uSunVis),
      mix(vec3(0.26, 0.40, 0.18), vec3(0.55, 0.68, 0.38), smoothstep(crit + 0.05, 0.94, cosInc)) * mix(0.28, 1.05, uSunVis), uMarshMix);
    float glint = clamp(pow(max(0.0001, dot(reflect(rayToSurf, -wNorm), sDir)), 18.0) * 0.65 + caust * 0.32, 0.0, 1.0);
    vec3 tirCol = mix(mix(vec3(0.01, 0.28, 0.50), vec3(0.07, 0.12, 0.05), uMarshMix),
      mix(vec3(0.04, 0.54, 0.78), vec3(0.14, 0.23, 0.10), uMarshMix), clamp(n1xy.x * 0.45 + n2xy.y * 0.45 + 0.5, 0.0, 1.0));
    tirCol += mix(vec3(0.34, 0.86, 1.0), vec3(0.42, 0.56, 0.30), uMarshMix) * (glint * 0.50 + rimBand * (0.45 + 0.55 * foamPat)) * uSunVis;
    vec3 bubbleCrest = mix(vec3(0.86, 0.98, 1.0), vec3(0.62, 0.72, 0.50), uMarshMix) * smoothstep(0.34, 0.82, foamPat) * (0.45 + 0.55 * rimBand);
    col = mix(tirCol, skyOpen, snellWin);
    col = mix(col, bubbleCrest, clamp((rimBand * 0.44 + totalFoam * 0.55) * (1.0 - uMarshMix * 0.55), 0.0, 0.76));
    col = mix(col, uFogColor, clamp(1.0 - exp(-camD * camD * uFogDensity * uFogDensity), 0.0, 0.98));
    alpha = smoothstep(0.0, 0.04, depth) * mix(0.96, 0.58, snellWin);
  } else {
    vec3 waterBody = baseCol * mix(0.32, 1.05, uSunVis) * ndl + sssGlow;
    float fresAmt = clamp(fres * 0.64 * uReflStrength, 0.0, 0.76) * (1.0 - algaeMask * 0.88);
    vec3 lit = mix(waterBody, reflCol, fresAmt) + uSunColor * spec * (1.0 - totalFoam * 0.75);
    if (uFlowMode > 0.5) {
      vec3 mistRainbow = mix(vec3(0.98, 0.78, 0.58), vec3(0.48, 0.88, 0.98), clamp(vUv.x, 0.0, 1.0));
      lit += mistRainbow * smoothstep(0.65, 1.0, depth) * 0.10 * (1.0 - edgeMask * 0.35) * uSunVis;
    }
    lit = mix(lit, algaeCol * mix(0.38, 1.02, uSunVis) * ndl, algaeMask * 0.88);
    vec3 foamCol = mix(vec3(0.88, 0.97, 1.0), mix(uCloudColor, vec3(0.66, 0.74, 0.56), uMarshMix * 0.42), 0.5) * mix(0.35, 1.0, uSunVis) * (0.78 + 0.22 * ndl);
    col = mix(lit, foamCol, totalFoam);
    col = mix(col, uFogColor, clamp(1.0 - exp(-camD * camD * uFogDensity * uFogDensity), 0.0, 0.96));
    float dAlpha = mix(uOpacityRange.x, uOpacityRange.y, smoothstep(0.02, mix(0.68, 0.35, uMarshMix), depth));
    float edgeFade = uFlowMode > 0.5 ? smoothstep(0.0, 0.22, edgeMask) : smoothstep(0.0, 0.055, depth);
    alpha = edgeFade * clamp(dAlpha + fres * 0.14 + totalFoam * 0.18 + algaeMask * 0.24, 0.0, 0.99);
  }
  gl_FragColor = vec4(col, alpha);
}`;