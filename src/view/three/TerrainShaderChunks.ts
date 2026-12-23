export const TERRAIN_DETAIL_UNIFORMS = {
  uTerrainDetailDist: { value: 48.0 },
  uTerrainFastMode: { value: 0.0 },
  uEarthDetailsMask: { value: 1.0 },
  uStudioGrid: { value: 0.0 }
};

export function buildTerrainHeaderGlsl(roadCount: number): string {
  return `uniform vec4 uRoads[${roadCount}];
      uniform float uRoadHalfW[${roadCount}];
      uniform highp sampler2DArray uDiffArray;
      uniform highp sampler2DArray uNormArray;
      uniform sampler2D uArmAsphalt;
      uniform float uTerrainDetailDist;
      uniform float uTerrainFastMode;
      uniform float uEarthDetailsMask;
      uniform float uStudioGrid;
      varying vec4 vSurfWeights;
      varying vec3 vTerrainWorld;
      varying float vTerrainCamDist;

      float hash21Ter(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float valueNoiseTer(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21Ter(i), hash21Ter(i + vec2(1.0, 0.0)), u.x),
          mix(hash21Ter(i + vec2(0.0, 1.0)), hash21Ter(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void evalRoadSurface(
        vec2 p,
        float camDist,
        out float asphaltMask,
        out float curbMask,
        out float lineMask,
        out float wearMask
      ) {
        if (uEarthDetailsMask < 0.5 || abs(p.x) > 654.0 || abs(p.y) > 654.0) {
          asphaltMask = 0.0; curbMask = 0.0; lineMask = 0.0; wearMask = 0.0;
          return;
        }
        float rCenter = length(p);
        float outsidePlaza = smoothstep(24.8, 25.3, rCenter);
        float ringD = abs(rCenter - 31.3) - 6.2;
        float minSigned = ringD;
        float secondSigned = 999.0;
        float bestAlong = 0.0;
        float bestCenterDist = 99.0;
        bool bestIsRing = true;

        bool outsideInner = abs(p.x) > 260.0 || abs(p.y) > 260.0;
        for (int i = 0; i < ${roadCount}; i++) {
          if (outsideInner && i >= 2) break;
          vec4 seg = uRoads[i];
          vec2 bMin = min(seg.xy, seg.zw) - 10.0;
          vec2 bMax = max(seg.xy, seg.zw) + 10.0;
          if (p.x < bMin.x || p.x > bMax.x || p.y < bMin.y || p.y > bMax.y) continue;
          vec2 ab = seg.zw - seg.xy;
          float lenSq = max(0.001, dot(ab, ab));
          float h = clamp(dot(p - seg.xy, ab) / lenSq, 0.0, 1.0);
          float d = length(p - seg.xy - ab * h);
          float sd = d - uRoadHalfW[i];
          if (sd < minSigned) {
            secondSigned = minSigned;
            minSigned = sd;
            bestAlong = h * sqrt(lenSq);
            bestCenterDist = d;
            bestIsRing = false;
          } else if (sd < secondSigned) {
            secondSigned = sd;
          }
        }

        float brGap1 = max(smoothstep(11.2, 13.4, abs(p.x + 68.0)), smoothstep(5.8, 8.2, abs(p.y + 125.0)));
        float brGap2 = max(smoothstep(11.2, 13.4, abs(p.x + 86.0)), smoothstep(6.8, 9.2, abs(p.y + 245.0)));
        float brCut = clamp(min(brGap1, brGap2), 0.0, 1.0);
        asphaltMask = (1.0 - smoothstep(-0.14, 0.14, minSigned)) * outsidePlaza * brCut;
        curbMask = smoothstep(-0.08, 0.24, minSigned) * (1.0 - smoothstep(2.15, 2.75, minSigned)) * outsidePlaza * brCut;
        if (camDist > (uTerrainDetailDist * 3.2)) {
          lineMask = 0.0;
          wearMask = 0.0;
          return;
        }

        float clearOfJunction = smoothstep(0.4, 2.4, secondSigned);
        float edgeLine = (1.0 - smoothstep(0.04, 0.12, abs(minSigned + 0.5))) * clearOfJunction;

        float dashPhase = fract(bestAlong / 9.0);
        float dashAA = smoothstep(0.42, 0.45, dashPhase) * (1.0 - smoothstep(0.95, 0.98, dashPhase));
        float dashBand = dashAA * (1.0 - smoothstep(0.04, 0.12, bestCenterDist)) * (bestIsRing ? 0.0 : 1.0) * clearOfJunction;

        float ringAngle01 = atan(p.y, p.x) / 6.2831853 + 0.5;
        float ringPhase = fract(ringAngle01 * 24.0);
        float ringAA = smoothstep(0.38, 0.42, ringPhase) * (1.0 - smoothstep(0.88, 0.92, ringPhase));
        float ringDash = ringAA * (1.0 - smoothstep(0.04, 0.12, abs(rCenter - 31.3))) * (bestIsRing ? 1.0 : 0.0) * clearOfJunction;

        lineMask = clamp(edgeLine + dashBand + ringDash, 0.0, 1.0) * asphaltMask;
        wearMask = (1.0 - smoothstep(0.3, 1.3, abs(minSigned + 2.6))) * asphaltMask * 0.14;
      }
      `;
}

export const TERRAIN_MAP_FRAGMENT = `#include <map_fragment>
      vec4 tw = max(vSurfWeights, vec4(0.0));
      float twSum = tw.x + tw.y + tw.z + tw.w;
      if (twSum > 1.0) tw /= twSum;
      float twConcrete = max(0.0, 1.0 - (tw.x + tw.y + tw.z + tw.w));
      vec2 uvNat = vec2(vTerrainWorld.x, -vTerrainWorld.z) * 0.085;
      vec2 uvNatFar = uvNat * 0.29 + vec2(0.41, 0.73);
      vec2 uvUrb = uvNat * 4.0;

      vec2 dNatX = dFdx(uvNat);
      vec2 dNatY = dFdy(uvNat);
      vec2 dFarX = dNatX * 0.29;
      vec2 dFarY = dNatY * 0.29;
      vec2 dUrbX = dNatX * 4.0;
      vec2 dUrbY = dNatY * 4.0;

      bool fastTer = uTerrainFastMode > 0.5;
      float natMix = 0.0;
      float macroTint = 1.0;
      if ((tw.x > 0.002 || tw.y > 0.002 || tw.z > 0.002) && (!fastTer || vTerrainCamDist < 48.0)) {
        float tintFade = fastTer ? smoothstep(48.0, 28.0, vTerrainCamDist) : 1.0;
        natMix = smoothstep(0.24, 0.76, valueNoiseTer(vTerrainWorld.xz * 0.024)) * 0.5 * tintFade;
        macroTint = mix(1.0, 0.86 + 0.28 * valueNoiseTer(vTerrainWorld.xz * 0.015 + vec2(4.2, -2.7)), tintFade);
      }
      vec3 cGrass = vec3(0.0); vec3 cSand = vec3(0.0); vec3 cMud = vec3(0.0); vec3 cCob = vec3(0.0); vec3 cCon = vec3(0.0);
      bool nearDual = vTerrainCamDist < (fastTer ? 14.0 : uTerrainDetailDist * 1.15);
      if (tw.x > 0.002) {
        vec3 gA = textureGrad(uDiffArray, vec3(uvNat, 0.0), dNatX, dNatY).rgb;
        vec3 gCol = nearDual ? mix(gA, textureGrad(uDiffArray, vec3(uvNatFar, 0.0), dFarX, dFarY).rgb, natMix) : gA;
        cGrass = gCol * vec3(0.96, 1.08, 0.91) * macroTint;
      }
      if (tw.y > 0.002) {
        vec3 sA = textureGrad(uDiffArray, vec3(uvNat * 0.74, 2.0), dNatX * 0.74, dNatY * 0.74).rgb;
        vec3 sCol = nearDual ? mix(sA, textureGrad(uDiffArray, vec3(uvNatFar * 0.74, 2.0), dFarX * 0.74, dFarY * 0.74).rgb, natMix) : sA;
        cSand = sCol * (0.94 + 0.12 * macroTint);
      }
      if (tw.z > 0.002) {
        vec3 mA = textureGrad(uDiffArray, vec3(uvNat * 1.32, 1.0), dNatX * 1.32, dNatY * 1.32).rgb;
        cMud = nearDual ? mix(mA, textureGrad(uDiffArray, vec3(uvNatFar * 1.32, 1.0), dFarX * 1.32, dFarY * 1.32).rgb, natMix) : mA;
      }
      if (tw.w > 0.002) cCob = textureGrad(uDiffArray, vec3(uvUrb, 3.0), dUrbX, dUrbY).rgb;

      float gRoadAsph, gRoadCurb, gRoadLine, gRoadWear;
      evalRoadSurface(vTerrainWorld.xz, vTerrainCamDist, gRoadAsph, gRoadCurb, gRoadLine, gRoadWear);
      if (twConcrete > 0.002 || gRoadCurb > 0.002) {
        cCon = textureGrad(uDiffArray, vec3(uvUrb, 4.0), dUrbX, dUrbY).rgb;
      }
      vec3 baseAlbedo = cGrass * tw.x + cSand * tw.y + cMud * tw.z + cCob * tw.w + cCon * twConcrete;

      vec3 cRoad = vec3(0.0);
      float gAsphRoughSample = 0.5;
      if (gRoadAsph > 0.002) {
        vec2 armAsph = vTerrainCamDist < (fastTer ? 32.0 : 85.0)
          ? textureGrad(uArmAsphalt, uvUrb * 0.85, dUrbX * 0.85, dUrbY * 0.85).rg
          : vec2(0.8, 0.55);
        gAsphRoughSample = armAsph.g;
        float aoAsph = 0.78 + 0.22 * armAsph.r;
        vec3 cAsph = textureGrad(uDiffArray, vec3(uvUrb * 0.85, 5.0), dUrbX * 0.85, dUrbY * 0.85).rgb * (0.72 - gRoadWear) * aoAsph;
        vec3 weatheredPaint = mix(vec3(0.66, 0.65, 0.61), vec3(0.79, 0.78, 0.73), clamp(cAsph.r * 3.5, 0.3, 1.0));
        cRoad = mix(cAsph, weatheredPaint, gRoadLine * 0.72);
      }
      float lakeWet = (1.0 - smoothstep(-0.52, 0.28, vTerrainWorld.y)) * (1.0 - smoothstep(47.0, 58.5, length(vTerrainWorld.xz - vec2(-340.0, -110.0))));
      float marshWet = (1.0 - smoothstep(13.5, 14.35, vTerrainWorld.y)) * (1.0 - smoothstep(50.0, 68.0, length(vTerrainWorld.xz - vec2(-152.0, -660.0))));
      float cityWetBox = (1.0 - smoothstep(38.0, 62.0, length(vTerrainWorld.xz - vec2(-58.0, -71.0))));
      float cityMarshWet = (1.0 - smoothstep(-0.35, 0.38, vTerrainWorld.y)) * cityWetBox;
      float gShoreWet = clamp(max(max(lakeWet, marshWet), cityMarshWet), 0.0, 1.0) * uEarthDetailsMask;
      vec3 finalAlbedo = mix(baseAlbedo, cCon, gRoadCurb);
      finalAlbedo = mix(finalAlbedo, finalAlbedo * vec3(0.45, 0.47, 0.49), gShoreWet * 0.80);
      if (uStudioGrid > 0.5 && vTerrainCamDist < 380.0) {
        vec2 fw10 = max(vec2(0.002), (abs(dNatX) + abs(dNatY)) * 1.1765);
        vec2 fw50 = fw10 * 0.2;
        vec2 g10 = abs(fract(vTerrainWorld.xz * 0.1 - 0.5) - 0.5) / fw10;
        vec2 g50 = abs(fract(vTerrainWorld.xz * 0.02 - 0.5) - 0.5) / fw50;
        float line10 = 1.0 - min(min(g10.x, g10.y), 1.0);
        float line50 = 1.0 - min(min(g50.x, g50.y), 1.0);
        float fade = smoothstep(380.0, 90.0, vTerrainCamDist);
        finalAlbedo = mix(finalAlbedo, vec3(0.55, 0.78, 0.92), line10 * 0.16 * fade);
        finalAlbedo = mix(finalAlbedo, vec3(0.22, 0.74, 0.98), line50 * 0.34 * fade);
      }
      diffuseColor.rgb *= mix(finalAlbedo, cRoad, gRoadAsph);`;

export const TERRAIN_NORMAL_FRAGMENT = `#include <normal_fragment_maps>
      float gNormLim = uTerrainFastMode > 0.5 ? min(16.0, uTerrainDetailDist) : uTerrainDetailDist;
      if (vTerrainCamDist < gNormLim) {
        vec2 nSum = vec2(0.0);
        if (tw.x > 0.002) {
          nSum += mix(textureGrad(uNormArray, vec3(uvNat, 0.0), dNatX, dNatY).xy, textureGrad(uNormArray, vec3(uvNatFar, 0.0), dFarX, dFarY).xy, natMix) * tw.x;
        }
        if (tw.y > 0.002) {
          nSum += mix(textureGrad(uNormArray, vec3(uvNat * 0.74, 2.0), dNatX * 0.74, dNatY * 0.74).xy, textureGrad(uNormArray, vec3(uvNatFar * 0.74, 2.0), dFarX * 0.74, dFarY * 0.74).xy, natMix) * tw.y;
        }
        if (tw.z > 0.002) {
          nSum += mix(textureGrad(uNormArray, vec3(uvNat * 1.32, 1.0), dNatX * 1.32, dNatY * 1.32).xy, textureGrad(uNormArray, vec3(uvNatFar * 1.32, 1.0), dFarX * 1.32, dFarY * 1.32).xy, natMix) * tw.z;
        }
        if (tw.w > 0.002) nSum += textureGrad(uNormArray, vec3(uvUrb, 3.0), dUrbX, dUrbY).xy * tw.w;
        vec2 nCon = (twConcrete > 0.002 || gRoadCurb > 0.002)
          ? textureGrad(uNormArray, vec3(uvUrb, 4.0), dUrbX, dUrbY).xy
          : vec2(0.5);
        vec2 nBase = nSum + nCon * twConcrete;
        vec2 nAsph = gRoadAsph > 0.002
          ? textureGrad(uNormArray, vec3(uvUrb * 0.85, 5.0), dUrbX * 0.85, dUrbY * 0.85).xy
          : vec2(0.5);
        vec2 nMix = mix(mix(nBase, nCon, gRoadCurb), nAsph, gRoadAsph);
        vec2 nSigned = (nMix * 2.0 - 1.0) * 0.7 * smoothstep(gNormLim, gNormLim * 0.65, vTerrainCamDist);
        normal = normalize(normal + (viewMatrix * vec4(nSigned.x, 0.0, -nSigned.y, 0.0)).xyz);
      }`;
