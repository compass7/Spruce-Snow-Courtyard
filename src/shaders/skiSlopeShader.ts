import * as THREE from 'three';

export interface SkiSlopeUniforms {
  uTime: { value: number };
  uNightFactor: { value: number };
}

/**
 * Custom low-poly Riders Republic-style ski slope shader.
 * Reads per-vertex attributes:
 * - aTrackOffset: signed lateral distance from S-curve centerline
 * - aMeadowFactor: 0..1 sub-alpine meadow blend (Zone 3: white snow ribbon flanked by bright green grass & dirt!)
 * - aCliffFactor: 0..1 granite rock prominence on steeper slopes
 */
export function createSkiSlopeMaterial(): {
  material: THREE.MeshStandardMaterial;
  uniforms: SkiSlopeUniforms;
} {
  const uniforms: SkiSlopeUniforms = {
    uTime: { value: 0 },
    uNightFactor: { value: 0 },
  };

  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.84,
    metalness: 0.04,
    flatShading: true,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uNightFactor = uniforms.uNightFactor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute float aTrackOffset;
        attribute float aMeadowFactor;
        attribute float aCliffFactor;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
        varying float vTrackOffset;
        varying float vMeadowFactor;
        varying float vCliffFactor;
      `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vec4 wpSki = modelMatrix * vec4(transformed, 1.0);
        vWorldPos = wpSki.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
        vTrackOffset = aTrackOffset;
        vMeadowFactor = aMeadowFactor;
        vCliffFactor = aCliffFactor;
      `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uNightFactor;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;
        varying float vTrackOffset;
        varying float vMeadowFactor;
        varying float vCliffFactor;

        float skiHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
      `,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        float slopeY = clamp(vWorldNorm.y, 0.0, 1.0);
        float absOff = abs(vTrackOffset);
        float organicWave = sin(vWorldPos.z * 0.09 + vWorldPos.x * 0.07) * 2.2
                          + cos(vWorldPos.z * 0.21 - vWorldPos.x * 0.14) * 1.1;

        // Crisp high-alpine powder snow (subtle cool glacier blue tint in slopes/shadows)
        vec3 snowBright = vec3(0.95, 0.97, 1.0);
        vec3 snowShadowTint = vec3(0.79, 0.87, 0.97);
        vec3 snowCol = mix(snowShadowTint, snowBright, smoothstep(0.62, 0.95, slopeY));

        // Groomed snow ribbon subtle carved corduroy stripes near centerline
        float ribbonEdge = 10.8 + organicWave;
        float onRibbon = 1.0 - smoothstep(ribbonEdge - 2.4, ribbonEdge + 2.8, absOff);
        float dirtRim = smoothstep(ribbonEdge - 1.4, ribbonEdge + 0.8, absOff)
                      * (1.0 - smoothstep(ribbonEdge + 0.8, ribbonEdge + 4.8, absOff));

        // Riders Republic Zone 3 alpine meadow palette (vibrant lime/olive spring grass + sandy mountain dirt edge)
        float grassPatch = sin(vWorldPos.x * 0.12) * cos(vWorldPos.z * 0.12) * 0.5 + 0.5;
        vec3 meadowGreen = mix(vec3(0.32, 0.56, 0.24), vec3(0.49, 0.69, 0.28), grassPatch);
        vec3 trailDirt = vec3(0.60, 0.52, 0.39);

        // Blend snow ribbon -> dirt shoulder -> alpine green meadow as vMeadowFactor rises!
        float meadowMask = (1.0 - onRibbon) * clamp(vMeadowFactor, 0.0, 1.0);
        vec3 surfaceCol = mix(snowCol, meadowGreen, meadowMask);
        surfaceCol = mix(surfaceCol, trailDirt, dirtRim * clamp(vMeadowFactor, 0.0, 1.0) * 0.62);

        // Dramatic Canadian Rockies dark granite rock on steep canyon walls & cliff drop faces
        float rockThreshold = mix(0.64, 0.78, clamp(vCliffFactor, 0.0, 1.0));
        float rockMask = 1.0 - smoothstep(rockThreshold - 0.14, rockThreshold + 0.06, slopeY);
        vec3 graniteRock = mix(vec3(0.28, 0.33, 0.40), vec3(0.43, 0.48, 0.55), grassPatch);
        surfaceCol = mix(surfaceCol, graniteRock, rockMask);

        // Crisp sun-sparkle glint on snowy surfaces
        float snowPresence = (1.0 - meadowMask) * (1.0 - rockMask);
        if (snowPresence > 0.35) {
          vec2 cell = floor(vWorldPos.xz * 4.5);
          float sp = skiHash(cell);
          float glint = step(0.985, sp) * (0.5 + 0.5 * sin(uTime * 3.5 + sp * 35.0));
          surfaceCol += vec3(0.22, 0.26, 0.32) * glint * snowPresence * (1.0 - uNightFactor * 0.4);
        }

        diffuseColor.rgb *= surfaceCol;
      `,
      );
  };

  material.customProgramCacheKey = () => 'riders-republic-ski-slope-v1';
  return { material, uniforms };
}
