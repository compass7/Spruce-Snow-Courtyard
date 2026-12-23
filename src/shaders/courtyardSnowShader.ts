import * as THREE from 'three';
import {
  gazeboCenter, pergolaCenter, postX, postZ, benchOffset, benchLength,
  leftSpruce, treeBase, gatePostX, fenceZ, frontFenceLeftX, frontFenceRightX,
  snowmanBase, snowmanScale, bottomBall,
} from '../scene/showcase/courtyardHeight';
import { getLoosePowder, getSnowPBRTextures } from '../scene/showcase/courtyardTextures';
import { envRuntime } from '../store/useWorldStore';

const blueShadow = new THREE.Color('#355ca8');
const dayShadow = new THREE.Color('#8eb4de');
const duskShadow = new THREE.Color('#6f689e');
const blueSky = new THREE.Color('#6c95d6');
const daySky = new THREE.Color('#d2e4f7');
const duskSky = new THREE.Color('#b6a5cc');

function snowLight() {
  return {
    uTime: { value: 0 },
    uShadowBlue: { value: blueShadow.clone() },
    uSnowHighlight: { value: new THREE.Color('#fbfdff') },
    uSkyBounce: { value: blueSky.clone() },
    uNightFactor: { value: 0.88 },
    uDusk: { value: 0 },
    uLightDir: { value: envRuntime.dayNight.lightDirection },
    uGazeboLit: { value: 1 },
  };
}

export function updateSnowLight(u: ReturnType<typeof snowLight>, time: number, lit: boolean) {
  const dn = envRuntime.dayNight;
  const dusk = Math.max(0, 1 - Math.abs(envRuntime.effectiveTime - 17.5) / 2.2);
  u.uTime.value = time;
  u.uNightFactor.value = dn.nightFactor;
  u.uDusk.value = dusk;
  u.uGazeboLit.value = lit ? 1 : 0;
  u.uShadowBlue.value.copy(dayShadow).lerp(blueShadow, dn.nightFactor).lerp(duskShadow, dusk * 0.72);
  u.uSkyBounce.value.copy(daySky).lerp(blueSky, dn.nightFactor).lerp(duskSky, dusk * 0.65);
  u.uSnowHighlight.value.set('#fbfdff').lerp(dn.horizon, dusk * 0.24);
}

const common = /* glsl */ `
  uniform float uTime, uNightFactor, uGazeboLit, uDusk;
  uniform vec3 uShadowBlue, uSnowHighlight, uSkyBounce, uLightDir;
  varying vec3 vSnowWorldPos;
  varying vec3 vSnowWorldNorm;
  varying vec2 vSurface;

  float snowHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float snowNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(snowHash(i), snowHash(i + vec2(1.0, 0.0)), u.x),
      mix(snowHash(i + vec2(0.0, 1.0)), snowHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
`;

const locations = /* glsl */ `
  vec2 ground = vSnowWorldPos.xz;
  vec2 gazeboLocal = ground - vec2(${gazeboCenter.x}, ${gazeboCenter.z});
  vec2 treeLocal = ground - vec2(${treeBase.x}, ${treeBase.z});
  vec2 outsideDeck = max(abs(gazeboLocal) - vec2(2.145, 1.76), 0.0);
  float deckDistanceSq = dot(outsideDeck, outsideDeck);
`;

const terrainDetail = /* glsl */ `
  float lane = saturate(vSurface.x);
  snowTone *= mix(vec3(1.), vec3(0.81, 0.85, 0.93), lane);

  vec2 toSpruce = ground - vec2(${leftSpruce.x}, ${leftSpruce.y});
  // Fade the contact shade with separation from the lower snowball, including on the slope.
  vec3 toSnowman = vSnowWorldPos - vec3(${snowmanBase.x}, ${snowmanBase.y + bottomBall.centerY * snowmanScale}, ${snowmanBase.z});
  float snowmanGap = max(0., length(toSnowman / vec3(${bottomBall.radius}, ${bottomBall.height}, ${bottomBall.radius})) / ${snowmanScale} - 1.);
  vec2 gate = vec2(abs(ground.x) - ${gatePostX}, ground.y - ${fenceZ});
  vec2 pergola = ground - vec2(${pergolaCenter.x}, ${pergolaCenter.z});
  vec2 foot = abs(pergola) - vec2(${postX}, ${postZ});
  vec2 bench = max(abs(pergola - vec2(${benchOffset.x}, ${benchOffset.y})) - vec2(${benchLength / 2 - 0.08}, .22), 0.0);
  // MSAA may extrapolate varyings outside very thin triangles on a crest.
  float ao = clamp(vSurface.y, .6, 1.);
  ao *= 1. - .51 * exp(-dot(treeLocal,treeLocal) * .38);
  ao *= 1. - .38 * exp(-11. * snowmanGap) - .14 * exp(-3. * snowmanGap);
  ao *= 1. - .46 * exp(-dot(toSpruce,toSpruce) * .63) - .35 * exp(-dot(toSpruce,toSpruce) * 9.);
  float frontFenceMask = smoothstep(-.25, .45, gate.x)
    * smoothstep(${frontFenceLeftX - 0.45}, ${frontFenceLeftX + 0.25}, ground.x)
    * smoothstep(${frontFenceRightX + 0.45}, ${frontFenceRightX - 0.25}, ground.x);
  ao *= 1. - .32 * exp(-dot(gate,gate) * 13.) - .21 * exp(-gate.y*gate.y*3.4) * frontFenceMask;
  ao *= 1. - .56 * exp(-deckDistanceSq * 13.);
  ao *= 1. - .39 * exp(-dot(bench,bench) * 6.);
  ao *= 1. - .51 * exp(-dot(foot,foot) * 7.) - .12 * exp(-dot(pergola,pergola) * .34);
  snowTone *= mix(vec3(ao), vec3(ao * ao, ao, sqrt(ao)), .28);
`;

// Exposed snow settles into faint streaks along the wind. The broken lip
// catches loose powder in patches, with a continuous blend around corners.
const powderDetail = /* glsl */ `
  vec3 N = normalize(vSnowWorldNorm);
  vec3 P = vSnowWorldPos;
  float viewDist = length(vViewPosition);
  float detail = 1. - .68 * smoothstep(6., 30., viewDist);
  float nearDetail = 1. - smoothstep(20., 30., viewDist);
  vec2 sweep = vec2(P.x - .46 * P.z, P.z + .38 * P.x - .52 * P.y);
  float shelter = snowNoise(sweep * vec2(.88,.53));
  sweep.x += .115 * (shelter - .5);
  vec4 wisps = texture2D(uFuzz, sweep * vec2(.67,.195));
  float drift = texture2D(uPowder, sweep * vec2(.22,.13)).r;
  // Skip high-frequency grain fetch beyond 30m where pixels are sub-texel anyway.
  vec4 grains = nearDetail > 0.001
    ? texture2D(uFuzz, vec2(P.x + .52 * P.y, P.z - .71 * P.y) * 1.31)
    : vec4(0.5);

  #ifdef SNOW_TERRAIN
    // Wind scours the tops, leaving small pockets of loose snow in folds.
    float leeward = smoothstep(-.08, .54, dot(N.xz, vec2(-.8, -.6)));
    float broken = max(leeward * .66, 1. - smoothstep(.64, .99, vSurface.y));
  #else
    // The edge of the soft coat varies along the eave instead of tracing
    // the wooden rim with a uniform band of dark grain.
    float depth = saturate(vSurface.x);
    float edgeDepth = depth + .26 * (shelter - .5) + .31 * (wisps.b - .5);
    float broken = 1. - smoothstep(.32, 1., edgeDepth);
    broken = max(broken, .86 * (1. - smoothstep(.25,.86,N.y)));
  #endif
  float loose = broken * (.37 + .63 * smoothstep(.18,.81,shelter));
  vec4 tufts = texture2D(uFuzz, P.xz * .53);
  vec3 slope = vec3(tufts.r - .5, 0., tufts.g - .5);
  #ifndef SNOW_TERRAIN
    if (nearDetail > 0.001) {
      vec3 w = N * N;
      w *= w;
      w /= max(.001, w.x + w.y + w.z);
      vec4 front = texture2D(uFuzz, P.xy * vec2(.59,.47));
      vec4 side = texture2D(uFuzz, P.zy * vec2(.59,.47));
      vec3 triSlope = slope * w.y;
      triSlope.xy += (front.rg - .5) * w.z;
      triSlope.zy += (side.rg - .5) * w.x;
      vec4 triTufts = tufts * w.y + front * w.z + side * w.x;
      slope = mix(slope, triSlope, nearDetail);
      tufts = mix(tufts, triTufts, nearDetail);
    }
  #endif

  float veil = (wisps.b - .5) * (.108 + .125 * shelter) * (1. - loose);
  float grain = (tufts.b - .5) * (.052 + .49 * loose)
              + ((grains.b - .5) * (.106 + .125 * loose) + (grains.a - .5) * .068) * nearDetail;
  slope *= .089 + .36 * loose;
  slope += vec3(1., 0., -.46) * (wisps.r - .5) * .124 * (1. - loose);
  slope = (slope + vec3(grains.r - .5, 0., grains.g - .5) * (.09 * nearDetail)) * detail;
  float up = smoothstep(-.36, .90, N.y);
  vec3 shade = mix(vec3(.70,.77,.90), uShadowBlue, uNightFactor * .34);
  vec3 snowTone = mix(shade, uSnowHighlight, .17 + .83 * up);
  snowTone *= 1. + .26 * (drift - .86) + (veil + grain) * detail;

  #ifdef SNOW_TERRAIN
    ${terrainDetail}
  #else
    // Loose grains interrupt the line where the smooth upper layer rolls
    // over the edge. Preserve this relief when the roof faces away from the sun.
    float fleck = tufts.b - .5;
    float base = smoothstep(.01, .42, depth + .18 * fleck);
    snowTone *= mix(vec3(.65,.70,.79), vec3(1.), base);
    snowTone *= 1. + detail * (.68 * veil + .24 * loose * fleck);
  #endif
  diffuseColor.rgb *= snowTone;
`;

const powderLight = /* glsl */ `
  vec3 snowN = normalize(N + slope - N * dot(N, slope));
  normal = normalize(mat3(viewMatrix) * snowN);
  float sky = saturate(snowN.y);
  float sun = dot(snowN, uLightDir);
  float relief = smoothstep(-.48, .54, sun);
  vec3 scatter = uSkyBounce * (.19 + .365 * sky) * (.73 + .27 * uNightFactor);
  scatter *= (.66 + .44 * relief);
  // Low sun catches the windward edges. Shadowed snow still receives cool
  // skylight. Let the standard material handle direct light and its shadows.
  scatter += vec3(.246, .16, .105) * uDusk * smoothstep(.03, .76, sun);
  float aboveEaves = max(0., P.y - ${(gazeboCenter.y + 2.65).toFixed(4)});
  float bounce = exp(-deckDistanceSq * .82 - aboveEaves * aboveEaves * 3.);
  float rim = clamp(1. - N.y * .65, .3, 1.12);
  scatter += vec3(1.,.49,.15) * bounce * rim * uGazeboLit * (.09 + .38 * uNightFactor);
  scatter += vec3(.078, .049, .023) * exp(-dot(treeLocal,treeLocal) * .22) * uNightFactor;
  #ifndef SNOW_TERRAIN
    // A soft skylight rim on the upper snow, also in the shade at dusk.
    vec3 skyFill = mix(uSkyBounce, vec3(.76,.58,.48), .74 * uDusk);
    scatter += skyFill * (.11 + .14 * uDusk) * smoothstep(-.24,.9,N.y);
  #endif
  // Multiple scattering through loose grains softens a grazing silhouette.
  // Use the geometric normal for a broad falloff with no wet-looking glints.
  float grazing = 1. - saturate(dot(N, normalize(cameraPosition - P)));
  scatter += uSkyBounce * (.094 + .05 * loose) * grazing * grazing * up;
  // More of the daytime fill already comes from the hemisphere light.
  float highSun = smoothstep(.22, .57, uLightDir.y) * (1. - uNightFactor);
  totalEmissiveRadiance += scatter * (1. - .45 * highSun) * diffuseColor.rgb;
`;

// The companion spruces retain their original texture coordinates and lighting.
const boughDetail = /* glsl */ `
  float upFace = clamp(vSnowWorldNorm.y, 0.0, 1.0);
  float microGrain = snowNoise(ground * 4.8) * .6 + snowNoise(ground * 13.5) * .4;
  vec3 shadowTint = mix(vec3(.82,.89,.99), uShadowBlue * 1.42, uNightFactor * .45);
  vec3 snowTone = mix(shadowTint, uSnowHighlight, smoothstep(.32, .92, upFace));
  float sp = snowHash(floor(ground * 24. + vSnowWorldPos.y * 12.));
  float sparkle = step(.992,sp) * (.4 + .6 * sin(uTime * 2.4 + sp * 62.8));
  diffuseColor.rgb *= snowTone * (.95 + microGrain * .09) + vec3(.32,.36,.46) * sparkle * upFace;
`;
const boughLight = /* glsl */ `
  float wrapUp = clamp(vSnowWorldNorm.y * .55 + .45, 0., 1.);
  vec3 skyScatter = uSkyBounce * (.24 + .32 * wrapUp) * (.65 + .35 * uNightFactor) * 1.18;
  float aboveEaves = max(0., vSnowWorldPos.y - ${(gazeboCenter.y + 2.65).toFixed(4)});
  float bounce = exp(-deckDistanceSq * .62 - aboveEaves * aboveEaves * 1.95);
  vec3 warm = vec3(1.,.54,.16) * bounce * .71 * uGazeboLit * (.13 + .52 * uNightFactor);
  float d = length(vec3(treeLocal * .8, (vSnowWorldPos.y - 2.8) * .45));
  warm += vec3(1.,.76,.38) * exp(-d*d*.12) * (.25 + .75 * uNightFactor) * .22;
  totalEmissiveRadiance += (skyScatter + warm) * diffuseColor.rgb;
`;

export function createCourtyardSnowMaterial(mode: 'terrain' | 'roof' | 'bough') {
  const uniforms = snowLight();
  const snow = getSnowPBRTextures();
  const bough = mode === 'bough';
  const terrain = mode === 'terrain';
  const material = new THREE.MeshStandardMaterial({
    roughness: bough ? 0.78 : 1,
    metalness: bough ? 0.01 : 0,
  });
  if (bough) {
    material.map = snow.map;
    material.normalMap = snow.normalMap;
    material.normalScale.setScalar(0.72);
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      uPowder: { value: snow.map },
      uFuzz: { value: bough ? null : getLoosePowder() },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `
        #include <common>
        varying vec3 vSnowWorldPos;
        varying vec3 vSnowWorldNorm;
        varying vec2 vSurface;
      `)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vSnowWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vSnowWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
        vSurface = uv;
      `);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `
        #include <common>
        ${common}
        uniform sampler2D uPowder, uFuzz;
        ${terrain ? '#define SNOW_TERRAIN' : ''}
      `)
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        ${locations}
        ${bough ? boughDetail : powderDetail}
      `)
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        ${bough ? boughLight : powderLight}
      `);
    if (!bough) {
      // A matte diffuse response, even at the lanterns and at grazing angles.
      shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        reflectedLight.directSpecular = vec3(0.);
        reflectedLight.indirectSpecular = vec3(0.);
        vec3 direct = reflectedLight.directDiffuse;
        float peak = max(max(direct.r, direct.g), direct.b);
        float excess = max(0., peak - .41);
        reflectedLight.directDiffuse *= (peak - excess + excess / (1. + 2.15 * excess)) / max(peak,.0001);
        #ifdef SNOW_TERRAIN
          // Cover the small gap left by shadow-map bias under the overhanging snowball.
          reflectedLight.directDiffuse *= smoothstep(.025, .22, snowmanGap);
        #endif
      `);
    }
  };
  material.customProgramCacheKey = () => `courtyard-snow-${mode}-v17`;
  return { material, uniforms };
}
