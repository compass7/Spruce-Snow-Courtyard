import * as THREE from 'three';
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
 * Resort Groomed Corduroy & Two-Act Sunset-to-Twilight Snow Terrain Shader!
 * - Uses our 1024x1024 fresh snow PBR albedo + normal map
 * - Injects crisp Groomed Corduroy machine ridges & organic crossing snowboard carve grooves inside the piste!
 * - Act 1 & Act 2 (0..1150m): Dreamy Rosy-Pink / Peach-Gold Sunset Alpenglow snow + dramatic cobalt-indigo shadows
 * - Act 3 & Act 4 (1300..2600m): Shaded canyon piste glides smoothly into velvety Lavender-Blue Twilight snow,
 *   WHILE high elevated flanking mountain ridges (vHeightAbovePiste > 12m) burn with fiery pink "日照金山" Alpenglow!
 * - Outer mountain walls beyond the orange safety B-netting exhibit authentic Altay dark winter scrub/rock speckles!
 */
export function createSnowTerrainMaterial(
  lighting: LightingConfig,
  snowAlbedo: THREE.Texture,
  snowNormal: THREE.Texture,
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

  const material = new THREE.MeshStandardMaterial({
    map: snowAlbedo,
    normalMap: snowNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    color: '#ffffff',
    roughness: 0.78,
    metalness: 0.02,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uShadowTint = uniforms.uShadowTint;
    shader.uniforms.uAlpenglowColor = uniforms.uAlpenglowColor;
    shader.uniforms.uValleyShadeColor = uniforms.uValleyShadeColor;
    shader.uniforms.uFogColor = uniforms.uFogColor;
    shader.uniforms.uIsSunset = uniforms.uIsSunset;
    shader.uniforms.uIsNight = uniforms.uIsNight;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute vec3 aPisteMeta; // x = normalized absDx/halfW, y = heightAbovePiste, z = valleyShade (0..1)
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
        varying vec3 vPisteMeta;
      `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vWorldPos = wp.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
        vPisteMeta = aPisteMeta;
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
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
        varying vec3 vPisteMeta;

        float h2(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        float n2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x),
            mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
      `,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        float pisteRatio = vPisteMeta.x;
        float heightAbove = vPisteMeta.y;
        float valleyShade = vPisteMeta.z;

        float inPiste = 1.0 - smoothstep(0.92, 1.08, pisteRatio);
        float outsideNet = smoothstep(1.12, 1.42, pisteRatio);

        // 1. Crisp Groomed Corduroy machine ridges & organic crossing S-turn board grooves (Concept 03!)
        float corduroy = sin(vWorldPos.x * 18.0 + sin(vWorldPos.z * 0.035) * 2.5) * 0.5 + 0.5;
        float carveGroove1 = smoothstep(0.74, 0.93, n2(vec2(vWorldPos.x * 0.55 + sin(vWorldPos.z * 0.07) * 2.2, vWorldPos.z * 0.09)));
        float carveGroove2 = smoothstep(0.76, 0.94, n2(vec2(vWorldPos.x * 0.65 - cos(vWorldPos.z * 0.05) * 2.0, vWorldPos.z * 0.11 + 7.3)));
        float pisteTexture = (corduroy * 0.085 - (carveGroove1 + carveGroove2) * 0.075) * inPiste;

        // 2. Two-Act Sunset Color Magic (Exact Reference Video!)
        // Act 1/2: Dreamy rosy-pink/peach sunlit snow
        // Act 3/4: Cool velvety lavender-blue canyon piste WHILE high upper ridges burn fiery rose-pink ("日照金山"!)
        vec3 baseSnow = vec3(0.96, 0.97, 1.0);
        if (uIsSunset > 0.5) {
          vec3 sunsetPinkSnow = vec3(1.0, 0.81, 0.78);
          vec3 twilightBlueSnow = vec3(0.72, 0.79, 0.97);

          // High canyon slopes above the valley shadow line catch scorching fiery rose-gold Alpenglow!
          float ridgeSunlit = smoothstep(10.0, 26.0, heightAbove) * smoothstep(-0.15, 0.45, dot(normalize(vWorldNorm), normalize(uSunDir)));
          float effectiveShade = valleyShade * (1.0 - ridgeSunlit * 0.95);

          baseSnow = mix(sunsetPinkSnow, twilightBlueSnow, effectiveShade);
          // Intense fiery rose-pink "日照金山" glow on high sunlit mountain ridges in Act 3!
          vec3 fieryPeak = vec3(1.06, 0.62, 0.64);
          baseSnow = mix(baseSnow, fieryPeak, ridgeSunlit * valleyShade * 0.85);
        } else if (uIsNight > 0.5) {
          baseSnow = vec3(0.68, 0.80, 1.0);
        } else {
          baseSnow = vec3(0.95, 0.98, 1.02);
        }

        baseSnow += pisteTexture;

        // 3. Fine natural Xinjiang / Altay winter scrub & rocky speckles strictly on outer flanking mountain slopes!
        float slopeSteep = 1.0 - clamp(vWorldNorm.y, 0.0, 1.0);
        float rockPat = n2(vWorldPos.xz * 0.58) * 0.55 + n2(vWorldPos.xz * 1.75 + vec2(4.2, 1.8)) * 0.45;
        float speckleMask = outsideNet * smoothstep(0.68 - slopeSteep * 0.22, 0.80 - slopeSteep * 0.16, rockPat);
        vec3 darkScrubCol = uIsSunset > 0.5 ? vec3(0.24, 0.20, 0.26) : vec3(0.22, 0.25, 0.30);
        baseSnow = mix(baseSnow, darkScrubCol, speckleMask * 0.72);

        // 4. Fine snow-crystal micro sparkle catching the low golden sun
        vec2 glintCell = floor(vWorldPos.xz * 12.0);
        float sp = h2(glintCell);
        float sparkle = step(0.991, sp) * (0.45 + 0.55 * sin(uTime * 3.0 + sp * 62.8));
        baseSnow += (uIsSunset > 0.5 ? vec3(0.42, 0.28, 0.22) : vec3(0.28, 0.34, 0.42)) * sparkle * inPiste;

        diffuseColor.rgb *= baseSnow;
      `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        // Luminous snow subsurface scatter (keeps lavender twilight snow & rosy sunset snow glowing & never muddy!)
        float upW = clamp(vWorldNorm.y * 0.5 + 0.5, 0.0, 1.0);
        float valleyShadeEm = vPisteMeta.z;
        float ridgeEm = smoothstep(12.0, 28.0, vPisteMeta.y);
        vec3 scatterCol = uIsSunset > 0.5
          ? mix(vec3(0.32, 0.19, 0.21), vec3(0.24, 0.28, 0.46), valleyShadeEm * (1.0 - ridgeEm * 0.85))
          : (uIsNight > 0.5 ? vec3(0.14, 0.22, 0.42) : vec3(0.22, 0.28, 0.36));

        // Extra fiery rose-pink glow on sunlit mountain ridge peaks ("日照金山" in Act 3!)
        if (uIsSunset > 0.5 && ridgeEm > 0.05) {
          scatterCol += vec3(0.45, 0.14, 0.18) * ridgeEm * valleyShadeEm;
        }
        totalEmissiveRadiance += scatterCol * upW * 0.52 * diffuseColor.rgb;
      `,
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        // Smooth atmospheric horizon depth mist blending far piste smoothly into the sunset mountains
        float camDist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(camDist * 0.00145, 1.55));
        vec3 mistCol = uIsSunset > 0.5
          ? mix(uFogColor, vec3(0.62, 0.62, 0.84), vPisteMeta.z * 0.55)
          : uFogColor;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mistCol, clamp(fogFactor, 0.0, 0.88));
        #include <dithering_fragment>
      `,
      );
  };

  material.customProgramCacheKey = () => 'altay-sunset-piste-v2';
  return { material, uniforms };
}
