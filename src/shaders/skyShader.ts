import * as THREE from 'three';

export const skyVertexShader = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

/**
 * Photorealistic Panoramic Mountain-Forest Sky Dome Shader:
 * Seamlessly projects our generated Blue Hour & Alpenglow Dusk snow-forested alpine
 * horizon panoramas onto the sky dome, dynamically graded across the full 24h cycle
 * (Blue Hour / Alpenglow Dusk / Crisp Winter Noon / Midnight Aurora) with zero seam.
 */
export const skyFragmentShader = /* glsl */ `
  uniform sampler2D uBlueHourTex;
  uniform sampler2D uDuskTex;
  uniform float uDuskWeight;
  uniform float uDayWeight;
  uniform float uMidnightWeight;
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uStarFactor;
  uniform float uTime;

  varying vec3 vWorldDir;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, -0.25, 1.0);

    // Seamless spherical projection onto horizon panorama strip
    // Wrap 2x around 360° with MirroredRepeatWrapping so mountain ridges look crisp & natural!
    float azimuth = atan(dir.x, -dir.z); // -PI..PI, 0 = straight ahead (-Z)
    float u = (azimuth / (2.0 * 3.14159265)) * 2.0 + 0.5;

    // Map elevation [-0.04 .. +0.46] cleanly across the panorama height so snow-forested
    // mountain ridges sit at the exact natural elevation behind the chalet & village treeline!
    float v = clamp((dir.y + 0.04) / 0.50, 0.01, 0.99);

    vec3 bluePano = texture2D(uBlueHourTex, vec2(u, v)).rgb;
    vec3 duskPano = texture2D(uDuskTex, vec2(u, v)).rgb;

    // Base procedural gradient for upper zenith above panorama top
    vec3 gradCol = mix(uHorizonColor, uMidColor, smoothstep(-0.04, 0.28, h));
    gradCol = mix(gradCol, uZenithColor, smoothstep(0.22, 0.85, h));

    // Blend Blue Hour & Alpenglow Dusk panoramas
    vec3 panoCol = mix(bluePano, duskPano, uDuskWeight);

    // Daylight grade (bright crisp alpine snow-forested mountains at Winter Noon!)
    vec3 dayPano = mix(duskPano, bluePano, 0.45);
    dayPano = dayPano * vec3(1.55, 1.62, 1.72) + vec3(0.08, 0.12, 0.18);
    panoCol = mix(panoCol, dayPano, uDayWeight * 0.85);

    // Midnight deeper sapphire grade
    panoCol *= mix(1.0, 0.68, uMidnightWeight);

    // Smoothly merge panorama into procedural zenith sky high overhead
    float panoBlend = 1.0 - smoothstep(0.32, 0.56, dir.y);
    vec3 col = mix(gradCol, panoCol, panoBlend);

    // Soft sun halo during daytime / dusk
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunVis = smoothstep(-0.1, 0.08, uSunDir.y);
    float sunDisc = smoothstep(0.9985, 0.9994, sunDot) * sunVis;
    float sunGlow = pow(sunDot, 12.0) * 0.32 * sunVis + pow(sunDot, 90.0) * 0.45 * sunVis;
    col += uSunColor * (sunGlow + sunDisc * 1.8);

    // Subtle crisp starfield ONLY at deep late night / midnight (keep Blue Hour twilight sky clean!)
    if (uStarFactor > 0.05 && h > 0.14) {
      vec3 starGrid = floor(dir * 310.0);
      float rnd = hash31(starGrid);
      if (rnd > 0.9958) {
        vec3 cellCenter = (starGrid + 0.5) / 310.0;
        float dist = length(dir - normalize(cellCenter)) * 310.0;
        float starMask = smoothstep(0.36, 0.04, dist);
        float twinkle = 0.6 + 0.4 * sin(uTime * (1.8 + fract(rnd * 97.3) * 3.5) + rnd * 62.8);
        float horizonFade = smoothstep(0.14, 0.36, h);
        vec3 starTint = mix(vec3(0.8, 0.9, 1.0), vec3(1.0, 0.94, 0.84), fract(rnd * 31.7));
        col += starTint * starMask * twinkle * horizonFade * uStarFactor * 0.95;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createSkyMaterial(
  blueHourTex: THREE.Texture,
  duskTex: THREE.Texture,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: skyVertexShader,
    fragmentShader: skyFragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uBlueHourTex: { value: blueHourTex },
      uDuskTex: { value: duskTex },
      uDuskWeight: { value: 0.0 },
      uDayWeight: { value: 0.0 },
      uMidnightWeight: { value: 0.0 },
      uZenithColor: { value: new THREE.Color('#0a2057') },
      uMidColor: { value: new THREE.Color('#143985') },
      uHorizonColor: { value: new THREE.Color('#1f4fa3') },
      uSunDir: { value: new THREE.Vector3(-0.3, -0.18, -0.9) },
      uSunColor: { value: new THREE.Color('#ffdca8') },
      uStarFactor: { value: 0.0 },
      uTime: { value: 0 },
    },
  });
}
