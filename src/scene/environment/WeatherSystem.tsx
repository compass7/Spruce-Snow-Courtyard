import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { envRuntime, type SnowIntensity, useWorldStore } from '../../store/useWorldStore';
import { transitionRuntime } from '../../store/useAppModeStore';
import { createSeededRandom } from '../../utils/math';
import { gazeboCenter, treeBase } from '../showcase/courtyardHeight';

// Base counts match the original full snowfall at each quality tier.
const snowDensity = { calm: 0.22, snow: 1, blizzard: 3 } satisfies Record<SnowIntensity, number>;

interface SnowLayerConfig {
  baseCount: number;
  areaXZ: number;
  height: number;
  centerZ: number;
  baseSize: number;
  speedY: number;
  windX: number;
  swayAmp: number;
  seed: number;
}

const _viewport = new THREE.Vector2();

function createSnowflakeTexture(softBokeh: boolean): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(32, 32, softBokeh ? 4 : 1, 32, 32, 30);
  if (softBokeh) {
    // Soft out-of-focus foreground bokeh snow disc
    grad.addColorStop(0, 'rgba(255,255,255,0.92)');
    grad.addColorStop(0.55, 'rgba(242,248,255,0.58)');
    grad.addColorStop(0.85, 'rgba(225,240,255,0.18)');
    grad.addColorStop(1, 'rgba(225,240,255,0)');
  } else {
    // Crisp glowing mid/far snowflake
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(245,250,255,0.88)');
    grad.addColorStop(0.75, 'rgba(225,238,255,0.28)');
    grad.addColorStop(1, 'rgba(225,238,255,0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

const SNOW_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aSeed;

  uniform float uTime;
  uniform float uTravel;
  uniform float uDriftZ;
  uniform float uAreaXZ;
  uniform float uHeight;
  uniform float uCenterZ;
  uniform float uSpeedY;
  uniform float uWindX;
  uniform float uSwayAmp;
  uniform float uSize;
  uniform float uPointScale;
  uniform float uWarmStrength;
  uniform vec3 uGazeboPos;
  uniform vec3 uTreePos;
  uniform vec3 uGatePos;

  varying vec3 vColor;

  #include <fog_pars_vertex>

  void main() {
    float s1 = aSeed.x;
    float s2 = aSeed.y;
    float s3 = aSeed.z;

    float halfXZ = uAreaXZ * 0.5;
    float minZ = uCenterZ - halfXZ;
    float ySpan = uHeight + 0.5;

    // Smoothly wrap drifted & swaying flakes inside the volume purely on the GPU
    float swayX = sin(uTime * (1.1 + s2 * 1.4) + s1 * 18.0) * uSwayAmp * 0.85;
    float swayZ = cos(uTime * (0.9 + s3 * 1.2) + s2 * 14.0) * (uSwayAmp * 0.55);

    float rawX = position.x + uWindX * (0.65 + s1 * 0.7) * uTravel + swayX;
    float rawY = position.y - uSpeedY * (0.68 + s3 * 0.65) * uTravel;
    float rawZ = position.z + uDriftZ + swayZ;

    vec3 worldPos;
    worldPos.x = mod(rawX + halfXZ, uAreaXZ) - halfXZ;
    worldPos.y = mod(rawY + 0.5, ySpan) - 0.5;
    worldPos.z = mod(rawZ - minZ, uAreaXZ) + minZ;

    // Dynamic cold/warm flake illumination near the cozy gazebo, Hero Spruce & gate lamps
    vec3 coolSnow = vec3(0.8627, 0.9176, 1.0);
    vec3 warmSnow = vec3(1.0, 0.8784, 0.6392);
    vec3 col = coolSnow;

    if (uWarmStrength > 0.01) {
      float dGazebo = length((worldPos - uGazeboPos) * vec3(1.0, 1.1, 1.0));
      float dTree = length((worldPos - uTreePos) * vec3(1.0, 0.85, 1.0));
      float dGate = length((worldPos - uGatePos) * vec3(1.0, 1.2, 1.0));

      float warmInfluence = clamp(
        max(0.0, 1.0 - dGazebo / 7.5) * 0.95 +
        max(0.0, 1.0 - dTree / 6.0) * 0.58 +
        max(0.0, 1.0 - dGate / 6.5) * 0.55,
        0.0,
        1.0
      );
      col = mix(coolSnow, warmSnow, warmInfluence * uWarmStrength);
    }

    vColor = col;

    vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(uSize * (uPointScale / max(0.35, -mvPosition.z)), 1.0, 96.0);

    #include <fog_vertex>
  }
`;

const SNOW_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;

  varying vec3 vColor;

  #include <fog_pars_fragment>

  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float alpha = tex.a * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(vColor * tex.rgb, alpha);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function SnowLayer({
  config,
  texture,
  opacityBase,
  warmReactive,
}: {
  config: SnowLayerConfig;
  texture: THREE.CanvasTexture;
  opacityBase: number;
  warmReactive: boolean;
}) {
  const ptsRef = useRef<THREE.Points>(null);
  const travelRef = useRef(0);
  const driftZRef = useRef(0);

  const geometry = useMemo(() => {
    const rng = createSeededRandom(config.seed);
    const capacity = Math.floor(config.baseCount * snowDensity.blizzard);
    const positions = new Float32Array(capacity * 3);
    const seedArr = new Float32Array(capacity * 3);

    for (let i = 0; i < capacity; i++) {
      positions[i * 3] = (rng() - 0.5) * config.areaXZ;
      positions[i * 3 + 1] = rng() * config.height;
      positions[i * 3 + 2] = config.centerZ + (rng() - 0.5) * config.areaXZ;

      seedArr[i * 3] = rng();
      seedArr[i * 3 + 1] = rng();
      seedArr[i * 3 + 2] = rng();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seedArr, 3));
    return geo;
  }, [config]);

  const material = useMemo(() => {
    const uniforms = THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uMap: { value: texture },
        uOpacity: { value: opacityBase },
        uTime: { value: 0 },
        uTravel: { value: 0 },
        uDriftZ: { value: 0 },
        uAreaXZ: { value: config.areaXZ },
        uHeight: { value: config.height },
        uCenterZ: { value: config.centerZ },
        uSpeedY: { value: config.speedY },
        uWindX: { value: config.windX },
        uSwayAmp: { value: config.swayAmp },
        uSize: { value: config.baseSize },
        uPointScale: { value: 400 },
        uWarmStrength: { value: warmReactive ? 0.85 : 0 },
        uGazeboPos: { value: new THREE.Vector3(gazeboCenter.x, 2.3, gazeboCenter.z) },
        uTreePos: { value: new THREE.Vector3(treeBase.x, 3.8, treeBase.z) },
        uGatePos: { value: new THREE.Vector3(1.0, 2.2, 11.2) },
      },
    ]);
    return new THREE.ShaderMaterial({
      uniforms,
      vertexShader: SNOW_VERTEX_SHADER,
      fragmentShader: SNOW_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: THREE.NormalBlending,
    });
  }, [config, texture, opacityBase, warmReactive]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ clock, gl }, rawDt) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    const pts = ptsRef.current;
    if (!pts) return;

    const dt = Math.min(rawDt, 0.05);
    const world = useWorldStore.getState();
    const isFrostSweep = transitionRuntime.phase === 'out' && transitionRuntime.targetScene === 'ski';

    const intensity = world.snowIntensity;
    const density = snowDensity[isFrostSweep ? 'blizzard' : intensity];

    const speedMult = isFrostSweep
      ? 1.65
      : intensity === 'blizzard'
        ? 1.08
        : intensity === 'snow'
          ? 0.78
          : 0.48;

    const activeCount = Math.floor(config.baseCount * density);
    pts.geometry.setDrawRange(0, activeCount);

    travelRef.current += dt * speedMult;
    driftZRef.current += dt * (isFrostSweep ? 4.2 : 0.28);

    const night = envRuntime.dayNight.nightFactor;
    const u = material.uniforms;
    u.uTime.value = clock.elapsedTime;
    u.uTravel.value = travelRef.current;
    u.uDriftZ.value = driftZRef.current;
    u.uPointScale.value = gl.getDrawingBufferSize(_viewport).y * 0.5;
    u.uWarmStrength.value = warmReactive && world.cabinLit && night > 0.15 ? night : 0;
    u.uOpacity.value = opacityBase * (intensity === 'calm' ? 0.72 : 1.0);
  });

  return <points ref={ptsRef} geometry={geometry} material={material} frustumCulled={false} />;
}

/**
 * Multi-layered cinematic heavy winter snowfall (鹅毛大雪景深系统):
 * 100% GPU vertex-shader driven (zero per-frame CPU iteration or buffer uploads):
 * 1. Foreground Bokeh Flakes (large soft close flakes creating strong camera depth)
 * 2. Midground Dense Flurries (crisp bright flakes catching warm gazebo & tree light!)
 * 3. Far Village Snow Mist (fine atmospheric snow dust across distant cabins & pines)
 */
export function WeatherSystem() {
  const quality = useWorldStore((s) => s.quality);
  const mult = quality === 'high' ? 1.0 : quality === 'medium' ? 0.65 : 0.35;

  const bokehTex = useMemo(() => createSnowflakeTexture(true), []);
  const crispTex = useMemo(() => createSnowflakeTexture(false), []);

  useEffect(
    () => () => {
      bokehTex.dispose();
      crispTex.dispose();
    },
    [bokehTex, crispTex],
  );

  const foregroundCfg = useMemo<SnowLayerConfig>(
    () => ({
      baseCount: Math.round(240 * mult),
      areaXZ: 24,
      height: 14,
      centerZ: 7.5,
      baseSize: 0.22,
      speedY: 1.95,
      windX: 0.52,
      swayAmp: 0.68,
      seed: 101225,
    }),
    [mult],
  );

  const midgroundCfg = useMemo<SnowLayerConfig>(
    () => ({
      baseCount: Math.round(2600 * mult),
      areaXZ: 48,
      height: 26,
      centerZ: 0.0,
      baseSize: 0.125,
      speedY: 1.65,
      windX: 0.38,
      swayAmp: 0.58,
      seed: 202225,
    }),
    [mult],
  );

  const backgroundCfg = useMemo<SnowLayerConfig>(
    () => ({
      baseCount: Math.round(1300 * mult),
      areaXZ: 96,
      height: 36,
      centerZ: -12.0,
      baseSize: 0.16,
      speedY: 1.25,
      windX: 0.28,
      swayAmp: 0.42,
      seed: 303225,
    }),
    [mult],
  );

  return (
    <group>
      <SnowLayer config={foregroundCfg} texture={bokehTex} opacityBase={0.42} warmReactive />
      <SnowLayer config={midgroundCfg} texture={crispTex} opacityBase={0.84} warmReactive />
      <SnowLayer config={backgroundCfg} texture={crispTex} opacityBase={0.46} warmReactive={false} />
    </group>
  );
}
