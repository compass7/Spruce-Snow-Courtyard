import * as THREE from 'three';

export const waterIceVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uIceFreeze;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float waveAmp = (1.0 - uIceFreeze) * 0.09;
    pos.y += sin(pos.x * 0.7 + uTime * 1.8) * waveAmp + cos(pos.z * 0.85 - uTime * 1.4) * waveAmp;
    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const waterIceFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uIceFreeze;
  uniform vec3 uWaterColor;
  uniform vec3 uIceColor;
  uniform vec3 uSkyTint;
  uniform float uNightFactor;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec2 p = vWorldPos.xz * 0.22;
    // Animated water ripples
    float ripple = sin(p.x * 4.0 + uTime * 2.0) * cos(p.y * 4.5 - uTime * 1.6);
    vec3 waterCol = uWaterColor + vec3(0.06, 0.09, 0.11) * ripple;

    // Fresnel-like sky & aurora reflection tint
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 2.4);
    waterCol = mix(waterCol, uSkyTint * 1.1, clamp(fresnel * 0.65, 0.0, 0.75));

    // Frozen glacial ice with subtle crystalline veins & snow-dusted rim
    float crack = abs(sin(p.x * 3.1 + sin(p.y * 2.4)) + cos(p.y * 3.7 - p.x * 1.2));
    float iceLine = smoothstep(0.14, 0.0, crack) * 0.25;
    float edgeDist = length(vUv - 0.5) * 2.0;
    float snowRim = smoothstep(0.72, 0.98, edgeDist);
    vec3 iceCol = mix(uIceColor + iceLine, vec3(0.92, 0.96, 1.0), snowRim * 0.65);
    // Faint aurora & sky reflection on smooth winter ice
    iceCol = mix(iceCol, uSkyTint * 1.05, fresnel * 0.42);
    iceCol *= mix(1.0, 0.48, uNightFactor);
    waterCol *= mix(1.0, 0.42, uNightFactor);

    vec3 col = mix(waterCol, iceCol, uIceFreeze);
    float alpha = mix(0.84, 0.96, uIceFreeze);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createWaterIceMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: waterIceVertexShader,
    fragmentShader: waterIceFragmentShader,
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uIceFreeze: { value: 1.0 },
      uWaterColor: { value: new THREE.Color('#1ab5b5') },
      uIceColor: { value: new THREE.Color('#b7daf0') },
      uSkyTint: { value: new THREE.Color('#3b7cb8') },
      uNightFactor: { value: 0.5 },
    },
  });
}
