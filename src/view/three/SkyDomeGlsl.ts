export const FRAG_SKY = `
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uZenithColor;
uniform vec3 uMidSkyColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunColor;
uniform vec3 uCloudColor;
uniform vec3 uCloudShade;
uniform float uCloudCover;
uniform float uRayleigh;
uniform float uMieCoeff;
uniform float uSunsetGlow;
uniform float uStarIntensity;
uniform float uMoonIntensity;
uniform float uSpaceBlend;
uniform float uTime;
uniform float uSimpleClouds;
uniform sampler2D uCloudTex;
uniform float uUnderwater;
uniform vec3 uUnderwaterTint;
varying vec3 vLocalPos;

float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * 3.1415926 * pow(max(0.05, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
}

float hash31(vec3 p) {
  p = fract(p * vec3(443.897, 441.423, 437.195));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

float starField(vec3 d, float scale, float thresh, float tVal, out float seedOut) {
  vec3 p = d * scale;
  vec3 cell = floor(p);
  vec3 f = fract(p) - 0.5;
  float rnd = hash31(cell);
  seedOut = rnd;
  if (rnd < thresh) return 0.0;
  vec3 jit = vec3(hash31(cell + 17.3), hash31(cell + 43.7), hash31(cell + 79.1)) - 0.5;
  float dist = length(f - jit * 0.52);
  float r = 0.075 + 0.075 * fract(rnd * 91.7);
  float core = smoothstep(r, 0.0, dist);
  float twk = 0.68 + 0.32 * sin(tVal * (2.0 + fract(rnd * 17.3) * 2.6) + rnd * 130.0);
  return core * core * twk * (0.65 + 1.15 * fract(rnd * 37.9));
}

void main() {
  vec3 dir = normalize(vLocalPos);
  float elev = clamp(dir.y, -0.3, 1.0);
  float h = max(elev, 0.0);

  vec3 sDir = normalize(uSunDir);
  vec3 mDir = normalize(uMoonDir);
  float cosSun = dot(dir, sDir);
  float sunDot = max(cosSun, 0.0);
  float airMass = clamp(1.0 / (h + 0.14), 1.0, 7.5);
  float rayleighGlow = clamp((airMass - 1.0) * 0.16 * uRayleigh, 0.0, 1.0);

  float invH = 1.0 - h;
  float invH3 = invH * invH * invH;
  vec3 skyGrad = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.28, h));
  skyGrad = mix(skyGrad, uZenithColor, smoothstep(0.16, 0.88, h));
  skyGrad = mix(skyGrad, uHorizonColor * (0.94 + 0.24 * sunDot), rayleighGlow * 0.62);
  skyGrad += uSunColor * invH3 * (0.1 + 0.34 * uSunsetGlow) * (sunDot * sqrt(sunDot));
  skyGrad = mix(skyGrad, uHorizonColor * 0.72, smoothstep(0.0, -0.18, elev));

  vec3 spaceCol = vec3(0.004, 0.009, 0.025);
  vec3 col = mix(skyGrad, spaceCol, uSpaceBlend);

  float sunVis = smoothstep(-0.14, 0.06, sDir.y);
  float mieScatter = hgPhase(cosSun, 0.76) * uMieCoeff * 26.0;
  float horizonGlow = invH3 * invH * (sunDot * sunDot) * (0.38 + 0.35 * uSunsetGlow);
  float s4 = sunDot * sunDot; s4 *= s4;
  float s16 = s4 * s4; s16 *= s16;
  float s64 = s16 * s16; s64 *= s64;
  float sunHalo = s64 * s64 * (0.85 + 0.4 * uSunsetGlow);
  float sunDisc = smoothstep(0.99915, 0.9997, sunDot) * 3.1 * smoothstep(-0.02, 0.05, elev);
  col += uSunColor * ((mieScatter + horizonGlow + sunHalo) * (1.0 - uSpaceBlend * 0.65) + sunDisc) * sunVis;

  if (uStarIntensity > 0.01) {
    if (uMoonIntensity > 0.02 && elev > -0.05) {
      float moonDot = max(dot(dir, mDir), 0.0);
      float moonDisc = smoothstep(0.99935, 0.99968, moonDot) * smoothstep(-0.02, 0.06, elev);
      if (moonDisc > 0.001) {
        vec3 mRef = abs(mDir.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 mRight = normalize(cross(mRef, mDir));
        vec3 mUp = cross(mDir, mRight);
        vec2 mUv = vec2(dot(dir, mRight), dot(dir, mUp)) * 18.0 + 0.5;
        float crater = texture2D(uCloudTex, mUv).a;
        vec3 moonCol = mix(vec3(0.76, 0.84, 0.96), vec3(0.98, 0.99, 1.0), crater);
        col = mix(col, moonCol * 1.95, moonDisc * uMoonIntensity);
      }
      float moonHalo = pow(moonDot, 36.0) * 0.24 * uMoonIntensity;
      col += vec3(0.72, 0.84, 1.0) * moonHalo;
    }

    if (uSimpleClouds < 0.5) {
      float cNebula = texture2D(uCloudTex, dir.xz * 0.36 + dir.xy * 0.18).a;
      float band = exp(-pow((dir.x * 0.55 + dir.y * 0.45 - dir.z * 0.65) * 3.1, 2.0));
      float skyFade = smoothstep(-0.02, 0.32, elev);
      col += vec3(0.18, 0.28, 0.55) * cNebula * band * 0.25 * uStarIntensity * skyFade;
    }

    if (elev > -0.02) {
      float s1Seed;
      float s1 = starField(dir, 92.0, 0.976, uTime, s1Seed);
      float s2 = 0.0;
      if (uSimpleClouds < 0.5) {
        float s2Seed;
        s2 = starField(dir + vec3(0.37, 0.19, 0.53), 175.0, 0.962, uTime, s2Seed);
      }
      vec3 tint1 = mix(vec3(1.0, 0.88, 0.72), vec3(0.78, 0.88, 1.0), fract(s1Seed * 31.7));
      col += (tint1 * s1 * 1.45 + vec3(0.88, 0.93, 1.0) * s2 * 0.7) * uStarIntensity * smoothstep(-0.01, 0.24, elev);
    }
  }

  if (dir.y > 0.005 && uSpaceBlend < 0.94) {
    float horizonFade = smoothstep(0.005, 0.22, dir.y) * (1.0 - uSpaceBlend);
    float cloudAlt = sqrt(max(0.0, dir.y * dir.y + 0.055));
    vec2 uvBase = dir.xz / (cloudAlt + 0.14);
    vec2 cumUv = uvBase * 0.19 + vec2(uTime * 0.0022, uTime * 0.001);
    vec2 detailUv = cumUv * 2.05 + vec2(uTime * 0.0014, -uTime * 0.0008);
    vec2 cirrusUv = uvBase * vec2(0.28, 0.15) + vec2(uTime * 0.0011, uTime * 0.0004);

    if (uSimpleClouds < 0.5) {
      float cCirrus = texture2D(uCloudTex, cirrusUv).b;
      float cirrusMask = smoothstep(0.42, 0.85, cCirrus);
      vec3 cirrusCol = mix(uCloudColor, uSunColor, 0.22 + 0.35 * uSunsetGlow);
      col = mix(col, cirrusCol, cirrusMask * 0.26 * horizonFade);
    }

    vec4 cMain = texture2D(uCloudTex, cumUv);
    float threshold = 0.9 - uCloudCover * 0.72;
    float density = 0.0;
    if (cMain.r > threshold - 0.14) {
      float cFine = uSimpleClouds > 0.5 ? 0.85 : texture2D(uCloudTex, detailUv).g;
      float shape = cMain.r - (1.0 - cMain.g) * 0.14 - (1.0 - cFine) * 0.1;
      density = smoothstep(threshold, threshold + 0.24, shape);
    }
    if (density > 0.004) {
      float trans = 0.72;
      float silver = 0.0;
      if (uSimpleClouds < 0.5) {
        vec2 stepUv = sDir.xz;
        float sn1 = texture2D(uCloudTex, cumUv + stepUv * 0.016).r;
        float sn2 = texture2D(uCloudTex, cumUv + stepUv * 0.038).r;
        float occ = (smoothstep(threshold, threshold + 0.23, sn1) + smoothstep(threshold, threshold + 0.23, sn2)) * 0.5;
        float beer = exp(-occ * 2.35);
        float powder = 1.0 - exp(-occ * 4.5);
        trans = clamp(mix(beer, beer * powder * 2.0, 0.48), 0.08, 1.0);
        silver = hgPhase(cosSun, 0.75) * (0.42 + 0.38 * uSunsetGlow) * (1.0 - density * 0.45);
      } else {
        trans = clamp(1.0 - density * 0.55, 0.28, 1.0);
      }
      vec3 litCol = min(uCloudColor * (0.85 + 0.34 * trans) + uSunColor * silver, vec3(1.15));
      vec3 cCol = mix(uCloudShade, litCol, trans);
      cCol = mix(uHorizonColor, cCol, smoothstep(0.01, 0.26, dir.y));
      col = mix(col, cCol, density * 0.95 * horizonFade);
    }
  }

  if (uUnderwater > 0.005) {
    float upT = clamp(dir.y, -1.0, 1.0);
    vec3 abyss = uUnderwaterTint * 0.32;
    vec3 midOcean = uUnderwaterTint * 0.92;
    vec3 topCyan = mix(uUnderwaterTint * 1.24, uZenithColor, 0.65);
    vec3 uwCol = upT < 0.0
      ? mix(midOcean, abyss, smoothstep(0.0, -0.78, upT))
      : mix(midOcean, topCyan, smoothstep(0.0, 0.66, upT));

    float angAz = atan(dir.z, dir.x);
    float ray1 = texture2D(uCloudTex, vec2(angAz * 0.42 + uTime * 0.012, dir.y * 0.25 - uTime * 0.025)).r;
    float ray2 = texture2D(uCloudTex, vec2(angAz * 0.78 - uTime * 0.016, dir.y * 0.35 + uTime * 0.018)).g;
    float godRays = pow(clamp(ray1 * 0.6 + ray2 * 0.4, 0.0, 1.0), 2.1);
    float rayBand = smoothstep(-0.24, 0.35, upT) * (1.0 - smoothstep(0.72, 0.99, upT));
    vec2 dirXZ = dir.xz + vec2(0.0001);
    vec2 sXZ = sDir.xz + vec2(0.0001);
    float sunFocus = 0.42 + 0.58 * pow(max(0.0, dot(normalize(dirXZ), normalize(sXZ))), 2.0);
    uwCol += mix(uUnderwaterTint * 1.45, vec3(0.58, 0.94, 1.0), 0.55) * godRays * rayBand * sunFocus * 0.66 * sunVis;

    float snellFallback = smoothstep(0.64, 0.88, upT + (ray1 - 0.5) * 0.14);
    uwCol = mix(uwCol, mix(topCyan, vec3(0.84, 0.97, 1.0), 0.42) * mix(0.28, 1.15, sunVis), snellFallback * 0.58);
    col = mix(col, uwCol, uUnderwater);
  }

  gl_FragColor = vec4(col, 1.0);
}`;

export const FRAG_IBL = `
uniform vec3 uSunDir;
uniform vec3 uZenithColor;
uniform vec3 uMidSkyColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunColor;
uniform float uRayleigh;
uniform float uMieCoeff;
uniform float uSunsetGlow;
varying vec3 vLocalPos;
void main() {
  vec3 dir = normalize(vLocalPos);
  float elev = clamp(dir.y, -0.3, 1.0);
  float h = max(elev, 0.0);
  vec3 sDir = normalize(uSunDir);
  float sunDot = max(dot(dir, sDir), 0.0);
  float airMass = clamp(1.0 / (h + 0.14), 1.0, 7.5);
  float rayleighGlow = clamp((airMass - 1.0) * 0.16 * uRayleigh, 0.0, 1.0);
  vec3 col = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.28, h));
  col = mix(col, uZenithColor, smoothstep(0.16, 0.88, h));
  col = mix(col, uHorizonColor * (0.94 + 0.24 * sunDot), rayleighGlow * 0.62);
  col += uSunColor * (1.0 - h) * (1.0 - h) * (1.0 - h) * (0.1 + 0.34 * uSunsetGlow) * sunDot;
  col = mix(col, uHorizonColor * 0.72, smoothstep(0.0, -0.18, elev));
  col += uSunColor * uMieCoeff * 8.0 * smoothstep(-0.14, 0.06, sDir.y) * (0.3 + 0.7 * sunDot);
  gl_FragColor = vec4(col, 1.0);
}`;