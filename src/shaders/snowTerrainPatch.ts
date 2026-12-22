import * as THREE from 'three';

export interface TerrainSnowUniforms {
  uSnowCover: { value: number };
  uGrassColor: { value: THREE.Color };
  uMeadowAccent: { value: THREE.Color };
  uRockColor: { value: THREE.Color };
  uSnowColor: { value: THREE.Color };
  uTime: { value: number };
}

/**
 * Patches a Three.js MeshStandardMaterial to blend rock, seasonal alpine grass/autumn ground,
 * and sparkling snow based on world slope (normal.y), elevation, and uSnowCover.
 */
export function createSeasonalTerrainMaterial(): {
  material: THREE.MeshStandardMaterial;
  uniforms: TerrainSnowUniforms;
} {
  const uniforms: TerrainSnowUniforms = {
    uSnowCover: { value: 1.0 },
    uGrassColor: { value: new THREE.Color('#6ca859') },
    uMeadowAccent: { value: new THREE.Color('#8ec46a') },
    uRockColor: { value: new THREE.Color('#5a6778') },
    uSnowColor: { value: new THREE.Color('#eef5ff') },
    uTime: { value: 0 },
  };

  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.86,
    metalness: 0.04,
    flatShading: true,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnowCover = uniforms.uSnowCover;
    shader.uniforms.uGrassColor = uniforms.uGrassColor;
    shader.uniforms.uMeadowAccent = uniforms.uMeadowAccent;
    shader.uniforms.uRockColor = uniforms.uRockColor;
    shader.uniforms.uSnowColor = uniforms.uSnowColor;
    shader.uniforms.uTime = uniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
      `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vec4 wpSnow = modelMatrix * vec4(transformed, 1.0);
        vWorldPos = wpSnow.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
      `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uSnowCover;
        uniform vec3 uGrassColor;
        uniform vec3 uMeadowAccent;
        uniform vec3 uRockColor;
        uniform vec3 uSnowColor;
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;

        float snowHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
      `,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        float slopeY = clamp(vWorldNorm.y, 0.0, 1.0);
        float patchNoise = sin(vWorldPos.x * 0.14) * cos(vWorldPos.z * 0.14) * 0.5 + 0.5;
        vec3 seasonalBase = mix(uGrassColor, uMeadowAccent, patchNoise);

        // Steep Rockies cliffs show crisp alpine slate rock
        float rockMask = 1.0 - smoothstep(0.56, 0.80, slopeY);
        vec3 baseCol = mix(seasonalBase, uRockColor, rockMask);

        // High mountain peaks keep permanent alpine snow caps even in summer!
        float altitudeFactor = smoothstep(9.0, 26.0, vWorldPos.y);
        float effectiveSnow = clamp(uSnowCover * 1.15 + altitudeFactor * 0.82 - rockMask * 0.45, 0.0, 1.0);
        float snowLine = smoothstep(0.32, 0.62, effectiveSnow + (patchNoise - 0.5) * 0.14);

        // Subtle glacial blue shadow tint on steep snowy slopes
        vec3 snowTint = mix(vec3(0.84, 0.91, 0.99), uSnowColor, smoothstep(0.6, 0.95, slopeY));
        vec3 finalCol = mix(baseCol, snowTint, snowLine);

        // Subtle snow crystal sparkle
        if (snowLine > 0.4) {
          vec2 cell = floor(vWorldPos.xz * 6.0);
          float sp = snowHash(cell);
          float glint = step(0.986, sp) * (0.5 + 0.5 * sin(uTime * 3.0 + sp * 40.0));
          finalCol += vec3(0.18, 0.22, 0.28) * glint * snowLine;
        }

        diffuseColor.rgb *= finalCol;
      `,
      );
  };

  material.customProgramCacheKey = () => 'seasonal-alpine-terrain-v1';
  return { material, uniforms };
}
