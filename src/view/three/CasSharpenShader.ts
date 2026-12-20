import * as THREE from 'three';

export const CasSharpenShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uSharpness: { value: 0.5 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexelSize;
    uniform float uSharpness;
    varying vec2 vUv;

    void main() {
      vec4 center = texture2D(tDiffuse, vUv);
      vec3 e = center.rgb;
      vec3 b = texture2D(tDiffuse, vUv + vec2(0.0, -uTexelSize.y)).rgb;
      vec3 d = texture2D(tDiffuse, vUv + vec2(-uTexelSize.x, 0.0)).rgb;
      vec3 f = texture2D(tDiffuse, vUv + vec2(uTexelSize.x, 0.0)).rgb;
      vec3 h = texture2D(tDiffuse, vUv + vec2(0.0, uTexelSize.y)).rgb;

      vec3 mn = min(min(min(d, e), min(f, b)), h);
      vec3 mx = max(max(max(d, e), max(f, b)), h);

      vec3 amp = clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-5)), 0.0, 1.0);
      amp = sqrt(amp);

      float peak = -1.0 / mix(8.0, 5.0, clamp(uSharpness, 0.0, 1.0));
      vec3 w = amp * peak;
      vec3 rcpW = 1.0 / (1.0 + 4.0 * w);
      vec3 sharpened = clamp((e + (b + d + f + h) * w) * rcpW, 0.0, 1.0);

      gl_FragColor = vec4(sharpened, center.a);
    }
  `
};