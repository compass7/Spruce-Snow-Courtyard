import * as THREE from 'three';
import { LightingConfig } from '../types';

/**
 * Altay / Xinjiang Golden Sunset Sky Dome Shader:
 * - Upper twilight periwinkle-indigo -> dreamy lavender -> glowing peach-rose & golden horizon
 * - Radiant low-angle golden sunset sun disc with wide Mie atmospheric scattering halo
 * - Seamless 360° rolling snowy sunset mountain panorama along the distant horizon band
 * - Supports 3 moods: 'alpenglow' (Sunset Gold-Pink), 'summit' (Bluebird Day), 'aurora' (Blue Hour Night)
 */
export function createAlpineSkyMaterial(
  lighting: LightingConfig,
  duskPanoTex: THREE.Texture,
  nightPanoTex: THREE.Texture,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(...lighting.sunDirection).normalize() },
      uZenithColor: { value: new THREE.Color(lighting.zenithColor) },
      uMidSkyColor: { value: new THREE.Color(lighting.midSkyColor) },
      uHorizonColor: { value: new THREE.Color(lighting.horizonColor) },
      uSunColor: { value: new THREE.Color(lighting.sunColor) },
      uIsSunset: { value: lighting.isSunsetMode ? 1.0 : 0.0 },
      uIsNight: { value: lighting.id === 'aurora' ? 1.0 : 0.0 },
      uValleyShade: { value: 0.0 },
      uDuskPano: { value: duskPanoTex },
      uNightPano: { value: nightPanoTex },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = clipPos.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uIsSunset;
      uniform float uIsNight;
      uniform float uValleyShade;
      uniform sampler2D uDuskPano;
      uniform sampler2D uNightPano;

      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.35, 1.0);

        // 3-band atmospheric sunset / alpine sky gradient
        vec3 skyCol = mix(uHorizonColor, uMidSkyColor, smoothstep(-0.02, 0.24, h));
        skyCol = mix(skyCol, uZenithColor, smoothstep(0.18, 0.72, h));

        // Subtle shift toward deeper twilight violet as rider descends into Act 3/4 valley!
        if (uIsSunset > 0.5) {
          vec3 deepTwilightMid = vec3(0.42, 0.44, 0.70);
          vec3 deepTwilightHor = vec3(0.98, 0.68, 0.52);
          vec3 valleySky = mix(deepTwilightHor, deepTwilightMid, smoothstep(-0.02, 0.26, h));
          valleySky = mix(valleySky, vec3(0.14, 0.21, 0.46), smoothstep(0.20, 0.72, h));
          skyCol = mix(skyCol, valleySky, uValleyShade * 0.52);
        }

        // Seamless panoramic distant rolling Altay snowy mountains projected onto lower horizon band
        float azimuth = atan(dir.x, abs(dir.x) < 1e-5 && abs(dir.z) < 1e-5 ? -1.0 : -dir.z);
        float panoU = (azimuth / (2.0 * 3.14159265)) * 2.0 + 0.5;
        float panoV = clamp((dir.y + 0.14) / 0.36, 0.01, 0.99);

        vec3 duskPano = texture2D(uDuskPano, vec2(panoU, panoV)).rgb;
        vec3 nightPano = texture2D(uNightPano, vec2(panoU, panoV)).rgb;

        // Grade the mountain horizon seamlessly to match Sunset / Day / Night preset
        vec3 mountainCol = duskPano;
        if (uIsSunset > 0.5) {
          // Warm peach-gold rim & rosy haze on rolling Altay mountains
          mountainCol = duskPano * vec3(1.16, 0.98, 0.94) + vec3(0.06, 0.02, 0.01);
          mountainCol = mix(mountainCol, mountainCol * vec3(0.84, 0.86, 1.04), uValleyShade * 0.42);
        } else if (uIsNight > 0.5) {
          mountainCol = nightPano * vec3(0.95, 1.0, 1.08);
        } else {
          // Crisp sunny bluebird day
          mountainCol = duskPano * vec3(1.18, 1.24, 1.38) + vec3(0.06, 0.10, 0.16);
        }

        // Blend mountain panorama gently into sky above the ridge line
        float panoMask = 1.0 - smoothstep(0.04, 0.22, dir.y);
        vec3 col = mix(skyCol, mountainCol, panoMask * 0.88);

        // Soft drifting sunset cirrus wisps high in the sky
        if (h > 0.06 && uIsNight < 0.5) {
          vec2 cloudUv = dir.xz / (h + 0.18) * 1.45 + vec2(uTime * 0.006, 0.0);
          float c1 = noise2(cloudUv * 2.2);
          float c2 = noise2(cloudUv * 4.8 + vec2(c1 * 1.4));
          float wisp = smoothstep(0.56, 0.86, c1 * 0.65 + c2 * 0.35) * smoothstep(0.06, 0.22, h) * (1.0 - smoothstep(0.38, 0.72, h));
          vec3 wispTint = uIsSunset > 0.5 ? vec3(1.0, 0.76, 0.68) : vec3(1.0, 1.0, 1.0);
          col = mix(col, wispTint, wisp * 0.28);
        }

        // CRISP REFINED LOW-ANGLE GOLDEN SUNSET SUN DISC + DELICATE MIE HALO (matches video & Concept 03!)
        vec3 sunDirN = normalize(uSunDir);
        float sunDot = max(dot(dir, sunDirN), 0.0001);
        float sunCore = smoothstep(0.99935, 0.99985, sunDot);
        float sunInnerHalo = pow(sunDot, 240.0) * (uIsSunset > 0.5 ? 0.52 : 0.3);
        float sunWideGlow = pow(sunDot, 22.0) * (uIsSunset > 0.5 ? 0.34 : 0.16);
        float sunBand = pow(sunDot, 4.0) * smoothstep(0.28, -0.02, h) * (uIsSunset > 0.5 ? 0.24 : 0.06);

        if (uIsNight < 0.5) {
          vec3 coreCol = uIsSunset > 0.5 ? vec3(1.65, 1.38, 0.78) : vec3(1.75, 1.72, 1.6);
          vec3 haloCol = uIsSunset > 0.5 ? vec3(1.0, 0.62, 0.32) : vec3(1.0, 0.96, 0.88);
          col += haloCol * (sunWideGlow + sunBand) + coreCol * (sunInnerHalo * 0.55 + sunCore * 1.45);
        } else {
          // Crisp starlight sky in Blue Hour Night-Skiing mode
          if (h > 0.1) {
            vec2 starCell = floor(dir.xz / (h + 0.2) * 140.0);
            float rnd = hash21(starCell);
            if (rnd > 0.994) {
              float tw = 0.55 + 0.45 * sin(uTime * 2.8 + rnd * 60.0);
              col += vec3(0.85, 0.92, 1.0) * tw * smoothstep(0.1, 0.35, h) * 0.9;
            }
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
