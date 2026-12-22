import * as THREE from 'three';

export const auroraVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // Gentle waving ribbon motion across the Nordic night sky
    float wave1 = sin(uv.x * 7.0 + uTime * 0.35 + uPhase) * 8.5;
    float wave2 = cos(uv.x * 13.0 - uTime * 0.24 + uPhase * 1.7) * 4.2;
    pos.z += wave1 + wave2;
    pos.y += sin(uv.x * 5.0 + uTime * 0.2 + uPhase) * 3.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const auroraFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uPhase;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    if (uIntensity <= 0.005) discard;

    // Vertical curtain streaks characteristic of Tromso / Lapland Aurora Borealis
    float xCoord = vUv.x * 9.5 + uPhase;
    float curtain1 = fbm(vec2(xCoord + uTime * 0.09, vUv.y * 1.4 - uTime * 0.14));
    float curtain2 = fbm(vec2(xCoord * 2.1 - uTime * 0.07, vUv.y * 2.2 - uTime * 0.19));
    float rays = pow(clamp(curtain1 * 0.65 + curtain2 * 0.55, 0.0, 1.0), 1.65);

    // Fine vertical shimmer ribbons
    float shimmer = 0.65 + 0.35 * sin(vUv.x * 68.0 + uTime * 1.2 + curtain1 * 8.0);

    // Vertical envelope: sharp bright lower rim, long ghostly upward tail
    float bottomEdge = smoothstep(0.0, 0.18, vUv.y);
    float topFade = pow(1.0 - smoothstep(0.18, 1.0, vUv.y), 1.55);
    float edgeFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));

    // Emerald green bottom -> glacial cyan mid -> Nordic violet upper crown
    vec3 colBottom = vec3(0.14, 1.05, 0.56);
    vec3 colMid = vec3(0.08, 0.85, 0.95);
    vec3 colTop = vec3(0.62, 0.24, 1.05);

    vec3 col = mix(colBottom, colMid, smoothstep(0.12, 0.5, vUv.y));
    col = mix(col, colTop, smoothstep(0.45, 0.9, vUv.y));

    float alpha = rays * shimmer * bottomEdge * topFade * edgeFade * uIntensity * 1.25;
    gl_FragColor = vec4(col * (1.15 + rays * 0.65), clamp(alpha, 0.0, 0.92));
  }
`;

export function createAuroraMaterial(phase = 0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: auroraVertexShader,
    fragmentShader: auroraFragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uPhase: { value: phase },
    },
  });
}
