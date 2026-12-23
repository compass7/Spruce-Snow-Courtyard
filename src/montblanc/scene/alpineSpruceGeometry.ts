import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createSeededRandom } from '../../utils/math';
import {
  getBarkTexture,
  getDarkEvergreenBoughTextures,
  getForestSpruceBoughTexture,
  getLoosePowder,
} from '../../scene/showcase/courtyardTextures';
import { LightingConfig } from '../types';

export interface AlpineSprucePrototype {
  trunk: THREE.BufferGeometry;
  foliage: THREE.BufferGeometry;
  snow: THREE.BufferGeometry;
}

export interface SpruceMaterialUniforms {
  uSunDir: { value: THREE.Vector3 };
  uFogColor: { value: THREE.Color };
  uShadowTint: { value: THREE.Color };
  uIsSunset: { value: number };
  uIsNight: { value: number };
}

const cachedPrototypes = new Map<string, AlpineSprucePrototype>();

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();

/**
 * Sets uniform RGB vertex color across a geometry (used to bake crown interior AO & snow underside shade).
 */
function paintVertexColor(geo: THREE.BufferGeometry, r: number, g: number, b: number) {
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * Lightweight volumetric 2-vane or 3-vane drooping evergreen bough cluster (extends along +Z, length = 1.0).
 * Preserves Snow Courtyard's organic arched pine spray silhouette at a fraction of the hero Christmas tree's cost.
 */
function createLightBoughTemplate(vanes: 2 | 3): THREE.BufferGeometry {
  const makeFrond = (roll: number, pitchOff: number, liftY: number, wScale: number, droop: number) => {
    const g = new THREE.PlaneGeometry(0.96 * wScale, 1.08, 1, 2);
    g.translate(0, 0.54, 0);
    g.rotateX(Math.PI / 2 + pitchOff);

    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const t = Math.max(0, Math.min(1, z / 1.08));
      const archY = Math.sin(t * Math.PI * 1.08) * -droop + Math.pow(t, 2.6) * 0.11 + liftY;
      const cupY = -Math.abs(x) * 0.16;
      pos.setXYZ(i, x, y + archY + cupY, z);
    }
    if (roll !== 0) g.rotateZ(roll);
    g.computeVertexNormals();
    return g;
  };

  const parts =
    vanes === 3
      ? [
          makeFrond(0.0, 0.0, 0.0, 1.02, 0.17),
          makeFrond(0.62, 0.04, 0.025, 0.88, 0.14),
          makeFrond(-0.62, 0.04, 0.025, 0.88, 0.14),
        ]
      : [
          makeFrond(0.42, 0.02, 0.0, 1.02, 0.16),
          makeFrond(-0.42, 0.02, 0.015, 0.98, 0.15),
        ];

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

/**
 * Lightweight 3D sculpted snow pillow draped over an evergreen spruce bough (z: 0.20 -> 1.04).
 * Rounded organic fan silhouette with gravity-draped side lips & baked underside shade (no boxy edges!).
 */
function createLightSnowMantleTemplate(detail: 'near' | 'far'): THREE.BufferGeometry {
  const segX = detail === 'near' ? 3 : 2;
  const segZ = detail === 'near' ? 3 : 2;
  const geo = new THREE.BoxGeometry(0.76, 0.21, 0.86, segX, 1, segZ);
  geo.translate(0, 0.1, 0.62);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const tZ = Math.max(0, Math.min(1, (z - 0.21) / 0.82));
    const nx = x / 0.33;
    const ny = (y - 0.09) / 0.09;

    const sinZ = Math.max(0.03, Math.sin(tZ * Math.PI));
    const fanWidth = Math.pow(sinZ, 0.56) * 0.94;
    const lobe = 1.0 + 0.14 * Math.sin(tZ * Math.PI * 3.0 + Math.abs(nx) * 1.1);
    x *= fanWidth * lobe;

    const boughT = Math.max(0, Math.min(1, z / 1.08));
    const boughArchY = Math.sin(boughT * Math.PI * 1.08) * -0.17 + Math.pow(boughT, 2.6) * 0.095;

    const edgeDist = Math.min(1, Math.hypot(nx * 0.94, (tZ - 0.48) * 1.8));
    const dome = Math.max(0, 1 - edgeDist * edgeDist) * 0.135;
    const crag =
      Math.sin(x * 14.0 + z * 12.0) * 0.022 +
      Math.cos(z * 19.0 - x * 13.0) * 0.014;
    const drape = -Math.pow(Math.abs(nx), 1.8) * 0.088 - Math.pow(tZ, 2.8) * 0.062;

    if (ny > 0) {
      y = 0.042 + ny * (0.058 + dome) + boughArchY + drape + crag;
    } else {
      y = 0.042 + ny * 0.024 + boughArchY + drape * 1.12;
    }

    pos.setXYZ(i, x, y, z);

    // Bake soft ambient occlusion: brighter on outer domed top, shaded on trunk-side & underside lip
    const shade = (ny > 0 ? 0.86 + 0.14 * (1 - edgeDist) : 0.68) * (0.76 + 0.24 * tZ);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a real-aspect-ratio normalized wild snow-laden alpine spruce prototype
 * (height = 1.0, base radius ≈ 0.28, meant to be scaled nearly uniformly by tree height)
 * modeled after Snow Courtyard's NaturalSnowSpruce & CompanionSnowSpruce (NOT a Christmas tree):
 * - Slender tapering natural spruce profile with fuller lower-mid skirt and delicate vertical leader
 * - Deep dark evergreen needle boughs with baked interior AO
 * - Fluffy sculpted 3D snow mantles draping over ~60% of upper/outer boughs, leaving rich dark-emerald gaps
 */
export function getAlpineSprucePrototype(
  tier: 'near' | 'far',
  variant: number,
): AlpineSprucePrototype {
  const key = `${tier}-${variant}`;
  const existing = cachedPrototypes.get(key);
  if (existing) return existing;

  const rng = createSeededRandom(tier === 'near' ? 5152026 + variant * 9973 : 882101 + variant * 4129);
  const isNear = tier === 'near';
  const baseRadius = 0.275;

  // 1. Slightly organic tapered trunk with bark UV tiling (real aspect ratio)
  const trunk = new THREE.CylinderGeometry(0.006, 0.036, 0.9, isNear ? 7 : 5, isNear ? 6 : 2);
  trunk.translate(0, 0.45, 0);
  const tPos = trunk.attributes.position;
  const tUv = trunk.attributes.uv;
  const bendX = (rng() - 0.5) * 0.012;
  const bendZ = (rng() - 0.5) * 0.012;
  for (let i = 0; i < tPos.count; i++) {
    const h = tPos.getY(i);
    tPos.setX(i, tPos.getX(i) + Math.sin(h * Math.PI) * bendX);
    tPos.setZ(i, tPos.getZ(i) + Math.sin(h * Math.PI) * bendZ);
    tUv.setY(i, tUv.getY(i) * 5.5);
  }
  trunk.computeVertexNormals();

  // 2. Bough foliage + draped 3D snow mantles (lush overlapping whorls matching Snow Courtyard spruces)
  const boughTemplate = createLightBoughTemplate(2);
  const mantleTemplate = createLightSnowMantleTemplate(tier);

  const foliageParts: THREE.BufferGeometry[] = [];
  const snowParts: THREE.BufferGeometry[] = [];

  const startY = 0.08;
  const spanY = 0.88;
  const whorls = isNear ? 18 : 11;

  for (let w = 0; w < whorls; w++) {
    const s = w / (whorls - 1);
    const yBase = startY + s * spanY;
    // Full lush wild spruce silhouette (matching Snow Courtyard NaturalSnowSpruce)
    const skirtEase = 0.88 + 0.12 * Math.sin((Math.min(1, s * 3.5) * Math.PI) / 2);
    const silhouette = baseRadius * (0.16 + 0.96 * (1 - Math.pow(s, 1.38))) * skirtEase;
    const count = isNear
      ? Math.max(4, Math.round(9.8 - s * 5.2))
      : Math.max(3, Math.round(6.2 - s * 2.6));
    const yawOff = w * 2.39996 + rng() * 0.55;

    for (let b = 0; b < count; b++) {
      const yaw = yawOff + (b / count) * Math.PI * 2 + (rng() - 0.5) * 0.38;
      const len = silhouette * (0.82 + rng() * 0.36);
      const wid = Math.max(0.085, len * (isNear ? 0.92 : 1.06));
      // Lower boughs sag gracefully under snow weight; upper boughs angle slightly upward
      const pitch = 0.30 * (1 - s * 1.44) + (rng() - 0.5) * 0.18;
      const roll = (rng() - 0.5) * 0.32;
      const y = yBase + (rng() - 0.5) * 0.028;

      const bx = Math.sin(yaw) * 0.012;
      const bz = Math.cos(yaw) * 0.012;

      // Evergreen bough (true world-proportional scaling!)
      const bg = boughTemplate.clone();
      _pos.set(bx, y, bz);
      _euler.set(pitch, yaw, roll, 'YXZ');
      _quat.setFromEuler(_euler);
      _scl.set(wid, wid * 0.92, len * 1.06);
      _mat4.compose(_pos, _quat, _scl);
      bg.applyMatrix4(_mat4);

      const ao = 0.54 + s * 0.34 + rng() * 0.16;
      paintVertexColor(bg, ao * 0.84, ao * 1.0, ao * 0.88);
      foliageParts.push(bg);

      // Plush 3D snow pillow resting atop ~66% of near boughs (rich dark-emerald gaps peeking beneath)
      const snowChance = isNear ? (s < 0.93 ? 0.66 : 0.52) : (s > 0.12 && s < 0.92 ? 0.48 : 0.28);
      if (rng() < snowChance) {
        const sg = mantleTemplate.clone();
        _pos.set(bx, y + 0.01, bz);
        _euler.set(pitch + 0.06, yaw, roll * 0.5, 'YXZ');
        _quat.setFromEuler(_euler);
        _scl.set(
          wid * (0.86 + rng() * 0.22),
          wid * (0.84 + rng() * 0.28),
          len * (0.96 + rng() * 0.14),
        );
        _mat4.compose(_pos, _quat, _scl);
        sg.applyMatrix4(_mat4);

        const sCol = sg.attributes.color;
        const heightGain = 0.78 + 0.24 * s;
        for (let ci = 0; ci < sCol.count; ci++) {
          const v = Math.min(1, sCol.getX(ci) * heightGain);
          sCol.setXYZ(ci, v, v, v);
        }
        snowParts.push(sg);
      }
    }
  }

  // Dark inner core volume sprays so spruce silhouettes read lush, dense, and never gappy
  const coreCount = isNear ? 24 : 10;
  for (let i = 0; i < coreCount; i++) {
    const s = 0.04 + (i / coreCount) * 0.84;
    const y = startY + s * spanY * 0.92;
    const yaw = i * 2.39996 + rng() * 0.6;
    const len = baseRadius * (1 - s * 0.72) * 0.72;
    const bg = boughTemplate.clone();
    _pos.set(0, y, 0);
    _euler.set(0.22, yaw, 0, 'YXZ');
    _quat.setFromEuler(_euler);
    _scl.set(len * 0.96, len * 0.82, len);
    _mat4.compose(_pos, _quat, _scl);
    bg.applyMatrix4(_mat4);
    paintVertexColor(bg, 0.26, 0.34, 0.3);
    foliageParts.push(bg);
  }

  // Full tapering spruce spire leader tip + snow crown tuft
  const leaderSprays = isNear ? 6 : 4;
  for (let i = 0; i < leaderSprays; i++) {
    const u = i / leaderSprays;
    const yaw = i * 2.39996 + rng() * 0.3;
    const bg = boughTemplate.clone();
    _pos.set(0, 0.89 + u * 0.08, 0);
    _euler.set(-0.78 - u * 0.25, yaw, 0, 'YXZ');
    _quat.setFromEuler(_euler);
    const sc = 0.082 * (1 - u * 0.45);
    _scl.set(sc, sc * 0.95, sc * 1.15);
    _mat4.compose(_pos, _quat, _scl);
    bg.applyMatrix4(_mat4);
    paintVertexColor(bg, 0.74, 0.9, 0.8);
    foliageParts.push(bg);
  }

  const tipSnow = mantleTemplate.clone();
  _pos.set(0, 0.955, 0);
  _euler.set(-0.32, rng() * Math.PI * 2, 0, 'YXZ');
  _quat.setFromEuler(_euler);
  _scl.set(0.068, 0.062, 0.082);
  _mat4.compose(_pos, _quat, _scl);
  tipSnow.applyMatrix4(_mat4);
  snowParts.push(tipSnow);

  boughTemplate.dispose();
  mantleTemplate.dispose();

  const foliage = mergeGeometries(foliageParts, false);
  foliageParts.forEach((p) => p.dispose());
  foliage.computeVertexNormals();

  const snow = mergeGeometries(snowParts, false);
  snowParts.forEach((p) => p.dispose());
  snow.computeVertexNormals();

  const proto: AlpineSprucePrototype = { trunk, foliage, snow };
  cachedPrototypes.set(key, proto);
  return proto;
}

const FOG_AND_VALLEY_GLSL = /* glsl */ `
  float spruceValleyShade(float z) {
    float d = max(0.0, -z);
    float t = clamp((d - 1080.0) / (1460.0 - 1080.0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }
  vec3 applyAlpineSpruceFog(vec3 rgb, vec3 worldPos, vec3 fogCol, float isSunset) {
    float camDist = length(cameraPosition - worldPos);
    float fogFactor = 1.0 - exp(-pow(max(camDist * 0.00145, 0.0001), 1.55));
    float vShade = spruceValleyShade(worldPos.z);
    vec3 mistCol = isSunset > 0.5
      ? mix(fogCol, vec3(0.62, 0.62, 0.84), vShade * 0.55)
      : fogCol;
    return mix(rgb, mistCol, clamp(fogFactor, 0.0, 0.88));
  }
`;

const WORLD_POS_VERTEX_INJECT = /* glsl */ `
  #include <begin_vertex>
  vec4 spruceWp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    spruceWp = instanceMatrix * spruceWp;
  #endif
  spruceWp = modelMatrix * spruceWp;
  vSpruceWorldPos = spruceWp.xyz;
  vec3 spruceN = objectNormal;
  #ifdef USE_INSTANCING
    spruceN = mat3(instanceMatrix) * spruceN;
  #endif
  vSpruceWorldNorm = normalize(mat3(modelMatrix) * spruceN);
`;

/**
 * Shared Courtyard-aligned materials for Alpine Snow Spruces:
 * - Bark: dark rough spruce bark with alpine atmospheric horizon fog
 * - Near Foliage: Snow Courtyard dark velvety Norway spruce needles (deep emerald vs snow contrast)
 * - Far Foliage: Snow-dusted dark forest spruce fronds for lush hillside backdrop
 * - Snow Mantles: Matte powder snow shader matching Snow Courtyard & AlpineTerrain with valley twilight & fog
 */
export function createAlpineSpruceMaterials(lighting: LightingConfig) {
  const uniforms: SpruceMaterialUniforms = {
    uSunDir: { value: new THREE.Vector3(...lighting.sunDirection).normalize() },
    uFogColor: { value: new THREE.Color(lighting.fogColor) },
    uShadowTint: { value: new THREE.Color(lighting.shadowTint) },
    uIsSunset: { value: lighting.isSunsetMode ? 1.0 : 0.0 },
    uIsNight: { value: lighting.id === 'aurora' ? 1.0 : 0.0 },
  };

  const injectFogOnly = (mat: THREE.MeshStandardMaterial, cacheKey: string) => {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vSpruceWorldPos;\nvarying vec3 vSpruceWorldNorm;`,
        )
        .replace('#include <begin_vertex>', WORLD_POS_VERTEX_INJECT);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform vec3 uSunDir, uFogColor, uShadowTint;
          uniform float uIsSunset, uIsNight;
          varying vec3 vSpruceWorldPos;
          varying vec3 vSpruceWorldNorm;
          ${FOG_AND_VALLEY_GLSL}
        `,
        )
        .replace(
          '#include <dithering_fragment>',
          /* glsl */ `
          gl_FragColor.rgb = applyAlpineSpruceFog(gl_FragColor.rgb, vSpruceWorldPos, uFogColor, uIsSunset);
          #include <dithering_fragment>
        `,
        );
    };
    mat.customProgramCacheKey = () => cacheKey;
  };

  // 1. Bark Material
  const barkTex = getBarkTexture();
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    bumpMap: barkTex,
    bumpScale: 0.05,
    color: '#9e8470',
    roughness: 0.96,
    metalness: 0.0,
  });
  injectFogOnly(barkMat, 'alpine-spruce-bark-v1');

  // 2. Near Evergreen Foliage Material (Snow Courtyard deep dark Norway spruce needles!)
  const { map: darkNeedleMap, bumpMap: darkNeedleBump } = getDarkEvergreenBoughTextures();
  const nearFoliageMat = new THREE.MeshStandardMaterial({
    map: darkNeedleMap,
    bumpMap: darkNeedleBump,
    bumpScale: 0.035,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });
  nearFoliageMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vSpruceWorldPos;\nvarying vec3 vSpruceWorldNorm;`,
      )
      .replace('#include <begin_vertex>', WORLD_POS_VERTEX_INJECT);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec3 uSunDir, uFogColor, uShadowTint;
        uniform float uIsSunset, uIsNight;
        varying vec3 vSpruceWorldPos;
        varying vec3 vSpruceWorldNorm;
        ${FOG_AND_VALLEY_GLSL}
      `,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        // Rich deep Nordic spruce tint adapted cleanly to Sunset / Daylight / Blue Hour
        float vShadeF = spruceValleyShade(vSpruceWorldPos.z);
        vec3 pineTint = uIsNight > 0.5
          ? vec3(0.56, 0.72, 0.92)
          : (uIsSunset > 0.5
              ? mix(vec3(1.12, 1.0, 0.94), vec3(0.76, 0.84, 1.04), vShadeF * 0.75)
              : vec3(1.06, 1.12, 1.04));
        diffuseColor.rgb *= pineTint;
      `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        // Subtle cool-sky needle bounce so deep shadow foliage never crushes to flat black
        float upF = clamp(vSpruceWorldNorm.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 needleFill = uIsNight > 0.5 ? vec3(0.05, 0.09, 0.16) : vec3(0.04, 0.075, 0.065);
        totalEmissiveRadiance += needleFill * (0.4 + 0.6 * upF) * diffuseColor.rgb;
      `,
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        gl_FragColor.rgb = applyAlpineSpruceFog(gl_FragColor.rgb, vSpruceWorldPos, uFogColor, uIsSunset);
        #include <dithering_fragment>
      `,
      );
  };
  nearFoliageMat.customProgramCacheKey = () => 'alpine-spruce-near-foliage-v1';

  // 3. Far Forest Foliage Material (snow-dusted evergreen fronds)
  const farFoliageMat = new THREE.MeshStandardMaterial({
    map: getForestSpruceBoughTexture(),
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
    color: '#d8e6f8',
  });
  injectFogOnly(farFoliageMat, 'alpine-spruce-far-foliage-v1');

  // 4. Matte Powder Snow Mantle Material (matches Snow Courtyard bough/powder look + Alpine lighting & fog)
  const fuzz = getLoosePowder();
  const snowMantleMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.0,
  });
  snowMantleMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      uFuzz: { value: fuzz },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vSpruceWorldPos;\nvarying vec3 vSpruceWorldNorm;`,
      )
      .replace('#include <begin_vertex>', WORLD_POS_VERTEX_INJECT);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec3 uSunDir, uFogColor, uShadowTint;
        uniform float uIsSunset, uIsNight;
        uniform sampler2D uFuzz;
        varying vec3 vSpruceWorldPos;
        varying vec3 vSpruceWorldNorm;
        ${FOG_AND_VALLEY_GLSL}
      `,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec3 N = normalize(vSpruceWorldNorm);
        float up = smoothstep(-0.28, 0.90, N.y);
        float vShadeS = spruceValleyShade(vSpruceWorldPos.z);
        float grain = texture2D(uFuzz, vSpruceWorldPos.xz * 0.72 + vSpruceWorldPos.y * 0.35).b;

        vec3 shadeCol;
        vec3 hiCol;
        if (uIsSunset > 0.5) {
          shadeCol = mix(vec3(0.65, 0.72, 0.89), vec3(0.54, 0.64, 0.88), vShadeS);
          hiCol = mix(vec3(1.0, 0.93, 0.91), vec3(0.84, 0.89, 0.99), vShadeS);
        } else if (uIsNight > 0.5) {
          shadeCol = vec3(0.50, 0.64, 0.88);
          hiCol = vec3(0.88, 0.93, 1.0);
        } else {
          shadeCol = vec3(0.72, 0.83, 0.96);
          hiCol = vec3(0.99, 1.0, 1.01);
        }
        vec3 snowCol = mix(shadeCol, hiCol, 0.24 + 0.76 * up);
        snowCol *= 0.92 + 0.16 * grain;
        diffuseColor.rgb *= snowCol;
      `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        vec3 N_em = normalize(vSpruceWorldNorm);
        float upEm = clamp(N_em.y * 0.55 + 0.45, 0.0, 1.0);
        float sunCatch = smoothstep(0.05, 0.76, dot(N_em, normalize(uSunDir)));
        float vShadeEm = spruceValleyShade(vSpruceWorldPos.z);

        vec3 skyFill = uIsSunset > 0.5
          ? mix(vec3(0.68, 0.62, 0.80), vec3(0.48, 0.58, 0.84), vShadeEm)
          : (uIsNight > 0.5 ? vec3(0.38, 0.54, 0.84) : vec3(0.68, 0.80, 0.94));
        float fillScale = uIsNight > 0.5 ? 0.88 : (uIsSunset > 0.5 ? 0.68 : 0.42);
        vec3 scatter = skyFill * (0.22 + 0.34 * upEm) * fillScale;

        // Warm sunset grazing rim on snow pillows facing the low sun
        if (uIsSunset > 0.5) {
          scatter += vec3(0.32, 0.16, 0.11) * sunCatch * (1.0 - vShadeEm * 0.75);
        }
        totalEmissiveRadiance += scatter * diffuseColor.rgb;
      `,
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        #include <aomap_fragment>
        reflectedLight.directSpecular = vec3(0.0);
        reflectedLight.indirectSpecular = vec3(0.0);
        vec3 direct = reflectedLight.directDiffuse;
        float peak = max(max(direct.r, direct.g), direct.b);
        float excess = max(0.0, peak - 0.45);
        reflectedLight.directDiffuse *= (peak - excess + excess / (1.0 + 2.0 * excess)) / max(peak, 0.0001);
      `,
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        gl_FragColor.rgb = applyAlpineSpruceFog(gl_FragColor.rgb, vSpruceWorldPos, uFogColor, uIsSunset);
        #include <dithering_fragment>
      `,
      );
  };
  snowMantleMat.customProgramCacheKey = () => 'alpine-spruce-snow-v1';

  return {
    uniforms,
    barkMat,
    nearFoliageMat,
    farFoliageMat,
    snowMantleMat,
    dispose: () => {
      barkMat.dispose();
      nearFoliageMat.dispose();
      farFoliageMat.dispose();
      snowMantleMat.dispose();
    },
  };
}
