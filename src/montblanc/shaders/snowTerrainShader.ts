import * as THREE from 'three';
import { getLoosePowder, getSnowPBRTextures } from '../../scene/showcase/courtyardTextures';
import { LightingConfig } from '../types';

export interface SnowTerrainUniforms {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uShadowTint: { value: THREE.Color };
  uAlpenglowColor: { value: THREE.Color };
  uValleyShadeColor: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uIsSunset: { value: number };
  uIsNight: { value: number };
}

/**
 * Courtyard-Grade Matte Powder Snow & Groomed Alpine Piste Shader:
 * - Shares the Snow Courtyard's procedural multi-scale loose powder texture (`uFuzz`)
 *   and PBR snow albedo (`uPowder`) sampled in world space for consistent tactile powder.
 * - Three physical snow zones:
 *   1. Core Groomed Piste: fine compacted snow with normal-mapped corduroy ridges aligned
 *      strictly along the curving piste centerline + subtle crossing carve tracks.
 *   2. Piste-Edge Berm: looser pushed powder bank with soft B-net contact shading.
 *   3. Off-Piste Mountain Walls: wind-scoured sastrugi snowdrifts & loose leeward powder.
 * - Pure matte diffuse response (zero plastic specular, soft highlight shoulder compression)
 *   with courtyard-style cool skylight scatter, grazing rim, and two-act sunset/twilight depth.
 */
export function createSnowTerrainMaterial(
  lighting: LightingConfig,
): { material: THREE.MeshStandardMaterial; uniforms: SnowTerrainUniforms } {
  const uniforms: SnowTerrainUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(...lighting.sunDirection).normalize() },
    uShadowTint: { value: new THREE.Color(lighting.shadowTint) },
    uAlpenglowColor: { value: new THREE.Color(lighting.alpenglowColor) },
    uValleyShadeColor: { value: new THREE.Color(lighting.valleyShadeColor) },
    uFogColor: { value: new THREE.Color(lighting.fogColor) },
    uIsSunset: { value: lighting.isSunsetMode ? 1.0 : 0.0 },
    uIsNight: { value: lighting.id === 'aurora' ? 1.0 : 0.0 },
  };

  const snow = getSnowPBRTextures();
  const fuzz = getLoosePowder();

  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 1.0,
    metalness: 0.0,
  });

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      uPowder: { value: snow.map },
      uFuzz: { value: fuzz },
    });

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute vec4 aTerrainDetail; // x = absDx/halfW, y = heightAbovePiste, z = valleyShade, w = hollowAO
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
        varying vec4 vTerrainDetail;
        varying vec2 vPisteCoord; // x = local lateral dx (m), y = cumulative arc length along course (m)
      `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vWorldPos = wp.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
        vTerrainDetail = aTerrainDetail;
        vPisteCoord = uv;
      `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uShadowTint;
        uniform vec3 uAlpenglowColor;
        uniform vec3 uValleyShadeColor;
        uniform vec3 uFogColor;
        uniform float uIsSunset;
        uniform float uIsNight;
        uniform sampler2D uPowder;
        uniform sampler2D uFuzz;

        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
        varying vec4 vTerrainDetail;
        varying vec2 vPisteCoord;

        float snowHash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float snowNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(snowHash(i), snowHash(i + vec2(1.0, 0.0)), u.x),
            mix(snowHash(i + vec2(0.0, 1.0)), snowHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
      `,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec3 N = normalize(vWorldNorm);
        vec3 P = vWorldPos;
        float viewDist = length(vViewPosition);

        float pisteRatio = vTerrainDetail.x;
        float heightAbove = vTerrainDetail.y;
        float valleyShade = vTerrainDetail.z;
        float hollowAO = clamp(vTerrainDetail.w, 0.62, 1.0);

        float inPiste = 1.0 - smoothstep(0.86, 1.02, pisteRatio);
        float bermMask = smoothstep(0.82, 0.98, pisteRatio) * (1.0 - smoothstep(1.06, 1.32, pisteRatio));
        float offPiste = smoothstep(1.02, 1.24, pisteRatio);

        // Distance-aware LOD factors matching Snow Courtyard
        float detail = 1.0 - 0.65 * smoothstep(10.0, 58.0, viewDist);
        float nearDetail = 1.0 - smoothstep(18.0, 38.0, viewDist);

        // 1. Courtyard-style World-Space Wind-Swept Powder & Clump Micro-Relief
        vec2 sweep = vec2(P.x - 0.42 * P.z, P.z + 0.34 * P.x - 0.48 * P.y);
        float shelter = snowNoise(sweep * vec2(0.24, 0.14)) * 0.6 + snowNoise(sweep * vec2(0.76, 0.46)) * 0.4;
        sweep.x += 0.14 * (shelter - 0.5);

        vec4 wisps = texture2D(uFuzz, sweep * vec2(0.42, 0.135));
        float drift = texture2D(uPowder, sweep * vec2(0.11, 0.068)).r;
        vec4 tufts = texture2D(uFuzz, P.xz * 0.46);
        vec4 grains = nearDetail > 0.001
          ? texture2D(uFuzz, vec2(P.x + 0.48 * P.y, P.z - 0.66 * P.y) * 1.24)
          : vec4(0.5);

        // Loose powder distribution: compacted inside groomed piste, fluffy on berms & leeward off-piste slopes
        float leeward = smoothstep(-0.08, 0.55, dot(N.xz, vec2(-0.75, -0.66)));
        float offBroken = max(leeward * 0.68, 1.0 - smoothstep(0.68, 0.99, hollowAO));
        float looseBase = mix(0.22, offBroken, offPiste);
        looseBase = max(looseBase, bermMask * 0.78);
        float loose = looseBase * (0.40 + 0.60 * smoothstep(0.18, 0.82, shelter));

        vec3 slope = vec3(tufts.r - 0.5, 0.0, tufts.g - 0.5);
        slope *= 0.082 + 0.31 * loose;
        slope += vec3(1.0, 0.0, -0.42) * (wisps.r - 0.5) * (0.095 + 0.075 * offPiste) * (1.0 - loose * 0.7);
        slope = (slope + vec3(grains.r - 0.5, 0.0, grains.g - 0.5) * (0.085 * nearDetail)) * detail;

        // 2. Piste-Aligned 3D Normal-Mapped Corduroy Grooming & Organic Crossing Carve Grooves
        float cordFade = (1.0 - smoothstep(12.0, 52.0, viewDist)) * inPiste;
        float cordPhase = vPisteCoord.x * 28.0 + sin(vPisteCoord.y * 0.045) * 0.65;
        // Band-limit high-frequency corduroy ridges via screen-space derivatives to prevent moire flicker
        float cordAA = 1.0 - smoothstep(0.65, 2.2, fwidth(cordPhase));
        float cordFadeAA = cordFade * cordAA;
        float cordWave = sin(cordPhase);
        float cordSlope = cos(cordPhase);

        // Subtle crossing old snowboard / ski carve tracks following course arc length
        float grooveAPhase = vPisteCoord.x * 0.85 + sin(vPisteCoord.y * 0.085) * 3.1;
        float grooveBPhase = vPisteCoord.x * 1.05 - cos(vPisteCoord.y * 0.062 + 1.4) * 2.8;
        float grooveA = sin(grooveAPhase);
        float grooveB = sin(grooveBPhase);
        float carveTrack = (smoothstep(0.84, 0.98, grooveA) + smoothstep(0.86, 0.985, grooveB) * 0.8) * inPiste;
        float carveFade = (1.0 - smoothstep(24.0, 96.0, viewDist)) * (1.0 - smoothstep(0.9, 2.6, fwidth(grooveAPhase)));

        // Perturb slope laterally across corduroy ridges & carve grooves so raking sun sculpts real relief!
        slope.x += cordSlope * 0.075 * cordFadeAA;
        slope.x += (cos(grooveAPhase) * 0.048) * carveTrack * carveFade;

        // 3. Base Snow Albedo (Clean Courtyard Snow Tone + Natural Preset Adaptation)
        float up = smoothstep(-0.32, 0.92, N.y);
        float sunDot = dot(N, normalize(uSunDir));
        float ridgeSunlit = smoothstep(11.0, 28.0, heightAbove) * smoothstep(-0.12, 0.45, sunDot);
        float effectiveShade = valleyShade * (1.0 - ridgeSunlit * 0.92);

        vec3 shadeBase;
        vec3 hiBase;
        if (uIsSunset > 0.5) {
          // Clean snowy white-ivory highlights with crisp cobalt-lavender shadows; warm rose-gold comes from sun & scatter
          vec3 sunlitShade = vec3(0.68, 0.74, 0.89);
          vec3 valleyShadeTint = vec3(0.58, 0.66, 0.88);
          shadeBase = mix(sunlitShade, valleyShadeTint, effectiveShade);

          vec3 sunlitHi = vec3(0.99, 0.94, 0.93);
          vec3 valleyHi = vec3(0.84, 0.88, 0.98);
          hiBase = mix(sunlitHi, valleyHi, effectiveShade);
          // Warm alpenglow on elevated canyon ridges ("日照金山")
          hiBase = mix(hiBase, vec3(1.03, 0.79, 0.76), ridgeSunlit * valleyShade * 0.78);
        } else if (uIsNight > 0.5) {
          // Blue-hour Nordic snow matching Snow Courtyard night tone
          shadeBase = mix(vec3(0.56, 0.68, 0.88), uShadowTint, 0.36);
          hiBase = vec3(0.88, 0.93, 1.0);
        } else {
          // Crisp alpine bluebird snow
          shadeBase = vec3(0.74, 0.84, 0.96);
          hiBase = vec3(0.99, 1.0, 1.01);
        }

        vec3 snowTone = mix(shadeBase, hiBase, 0.20 + 0.80 * up);

        // Micro powder contrast (exact courtyard formula tuned for alpine scale)
        float veil = (wisps.b - 0.5) * (0.105 + 0.115 * shelter) * (1.0 - loose);
        float grain = (tufts.b - 0.5) * (0.048 + 0.38 * loose)
                    + ((grains.b - 0.5) * (0.095 + 0.115 * loose) + (grains.a - 0.5) * 0.058) * nearDetail;
        snowTone *= 1.0 + 0.22 * (drift - 0.86) + (veil + grain) * detail;

        // Subtle corduroy groove darkening + carve track compression (slightly cooler compacted snow)
        snowTone *= 1.0 + cordWave * 0.022 * cordFadeAA;
        snowTone *= mix(vec3(1.0), vec3(0.91, 0.94, 0.98), carveTrack * 0.42 * carveFade);

        // Compacted core piste slightly smoother & cooler-brighter vs fluffy powder berm
        snowTone *= mix(vec3(1.0), vec3(0.965, 0.978, 1.0), inPiste * 0.32);

        // Baked hollow AO + subtle contact shade under the B-netting snow berm line (avoid pow(neg, 2.0) NaN)
        float netDist = (pisteRatio - 1.0) * 16.0;
        float netContact = 1.0 - 0.20 * exp(-(netDist * netDist));
        float ao = hollowAO * netContact;
        snowTone *= mix(vec3(ao), vec3(ao * ao, ao, sqrt(ao)), 0.32);

        // Gentle wind-scoured blue-grey snow compression on very steep high canyon faces (no muddy blotches)
        float steepFace = offPiste * smoothstep(0.28, 0.62, 1.0 - N.y);
        float sastrugiBand = snowNoise(sweep * vec2(0.18, 0.09));
        snowTone = mix(snowTone, shadeBase * 0.90, steepFace * smoothstep(0.42, 0.82, sastrugiBand) * 0.38);

        diffuseColor.rgb *= snowTone;
      `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        // Apply courtyard-style perturbed powder + corduroy normal into Three.js lighting!
        vec3 snowN = normalize(N + slope - N * dot(N, slope));
        normal = normalize(mat3(viewMatrix) * snowN);

        vec3 sunDirN = normalize(uSunDir);
        vec3 viewDirW = normalize(cameraPosition - P);
        float sky = saturate(snowN.y);
        float sun = dot(snowN, sunDirN);
        float relief = smoothstep(-0.46, 0.56, sun);

        float valleyShadeEm = vTerrainDetail.z;
        float ridgeEm = smoothstep(11.0, 28.0, vTerrainDetail.y) * smoothstep(-0.12, 0.45, sun);
        float effShadeEm = valleyShadeEm * (1.0 - ridgeEm * 0.92);

        vec3 skyBounce;
        if (uIsSunset > 0.5) {
          skyBounce = mix(vec3(0.76, 0.68, 0.82), vec3(0.56, 0.66, 0.90), effShadeEm);
        } else if (uIsNight > 0.5) {
          skyBounce = vec3(0.42, 0.58, 0.86);
        } else {
          skyBounce = vec3(0.78, 0.87, 0.97);
        }

        // Soft sky subsurface bounce (brighter in twilight/night, restrained in high-sun daylight)
        float scatterScale = uIsNight > 0.5 ? 0.95 : (uIsSunset > 0.5 ? 0.78 : 0.46);
        vec3 scatter = skyBounce * (0.18 + 0.34 * sky) * (0.68 + 0.38 * relief) * scatterScale;

        // Low-angle sunset grazing warmth catching corduroy ridges, berms, and high mountain peaks
        if (uIsSunset > 0.5) {
          float warmCatch = smoothstep(0.02, 0.74, sun) * (1.0 - effShadeEm * 0.78);
          scatter += vec3(0.30, 0.16, 0.12) * warmCatch;
          scatter += vec3(0.34, 0.12, 0.14) * ridgeEm * valleyShadeEm * 0.85;
        }

        // Multiple scattering grazing silhouette glow (exact courtyard soft-powder rim, zero wet glare)
        float grazing = 1.0 - saturate(dot(N, viewDirW));
        scatter += skyBounce * (0.085 + 0.055 * loose) * grazing * grazing * up * (uIsNight > 0.5 ? 0.9 : 0.75);

        // Delicate view-dependent snow crystal sparkle in near/mid sunlit field (NaN-safe & anti-aliased)
        float sparkDist = 1.0 - smoothstep(8.0, 32.0, viewDist);
        vec2 sparkCoord = P.xz * 7.5;
        float sparkAA = 1.0 - smoothstep(0.35, 1.15, max(fwidth(sparkCoord.x), fwidth(sparkCoord.y)));
        if (sparkDist > 0.01 && sparkAA > 0.01) {
          vec3 halfSum = sunDirN + viewDirW;
          float halfLen = length(halfSum);
          vec3 halfV = halfLen > 0.001 ? (halfSum / halfLen) : snowN;
          float specAlign = pow(max(0.0001, saturate(dot(snowN, halfV))), 5.0);
          vec2 cellA = floor(sparkCoord);
          vec2 cellF = fract(sparkCoord) - 0.5;
          float sp = snowHash(cellA);
          float cellMask = smoothstep(0.42, 0.12, length(cellF));
          float glint = smoothstep(0.968, 0.996, sp) * cellMask * (0.45 + 0.55 * sin(uTime * 2.2 + sp * 62.8));
          vec3 glintCol = uIsSunset > 0.5 ? vec3(0.42, 0.28, 0.20) : (uIsNight > 0.5 ? vec3(0.28, 0.38, 0.55) : vec3(0.38, 0.44, 0.52));
          scatter += glintCol * glint * (0.28 + 0.72 * specAlign) * sparkDist * sparkAA * up;
        }

        totalEmissiveRadiance += scatter * diffuseColor.rgb;
      `,
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        #include <aomap_fragment>
        // Matte powder snow response (identical to Snow Courtyard): eliminate plastic specular & soften hot sun peaks
        reflectedLight.directSpecular = vec3(0.0);
        reflectedLight.indirectSpecular = vec3(0.0);
        vec3 direct = reflectedLight.directDiffuse;
        float peak = max(max(direct.r, direct.g), direct.b);
        float excess = max(0.0, peak - 0.45);
        reflectedLight.directDiffuse *= (peak - excess + excess / (1.0 + 2.05 * excess)) / max(peak, 0.0001);
      `,
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        // Smooth atmospheric horizon depth mist matching panorama & distant spruces
        float camDist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(max(camDist * 0.00145, 0.0001), 1.55));
        vec3 mistCol = uIsSunset > 0.5
          ? mix(uFogColor, vec3(0.62, 0.62, 0.84), vTerrainDetail.z * 0.55)
          : uFogColor;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mistCol, clamp(fogFactor, 0.0, 0.88));
        #include <dithering_fragment>
      `,
      );
  };

  material.customProgramCacheKey = () => 'alpine-courtyard-snow-piste-v4';
  return { material, uniforms };
}
