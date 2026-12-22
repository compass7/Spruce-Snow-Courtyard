import { useMemo, useRef } from 'react';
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

const _coolSnow = new THREE.Color('#dceaff');
const _warmSnow = new THREE.Color('#ffe0a3');
const _tmpCol = new THREE.Color();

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

  const { geometry, seeds } = useMemo(() => {
    const rng = createSeededRandom(config.seed);
    const capacity = Math.floor(config.baseCount * snowDensity.blizzard);
    const positions = new Float32Array(capacity * 3);
    const colors = new Float32Array(capacity * 3);
    const seedArr = new Float32Array(capacity * 3);

    for (let i = 0; i < capacity; i++) {
      positions[i * 3] = (rng() - 0.5) * config.areaXZ;
      positions[i * 3 + 1] = rng() * config.height;
      positions[i * 3 + 2] = config.centerZ + (rng() - 0.5) * config.areaXZ;

      colors[i * 3] = 0.92;
      colors[i * 3 + 1] = 0.96;
      colors[i * 3 + 2] = 1.0;

      seedArr[i * 3] = rng();
      seedArr[i * 3 + 1] = rng();
      seedArr[i * 3 + 2] = rng();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return { geometry: geo, seeds: seedArr };
  }, [config]);

  useFrame((state, rawDt) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    const pts = ptsRef.current;
    if (!pts) return;

    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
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

    const posAttr = pts.geometry.attributes.position as THREE.BufferAttribute;
    const colAttr = pts.geometry.attributes.color as THREE.BufferAttribute;
    const pos = posAttr.array as Float32Array;
    const col = colAttr.array as Float32Array;

    const halfXZ = config.areaXZ * 0.5;
    const minZ = config.centerZ - halfXZ;
    const maxZ = config.centerZ + halfXZ;
    const night = envRuntime.dayNight.nightFactor;
    const cabinLit = world.cabinLit;

    for (let i = 0; i < activeCount; i++) {
      const i3 = i * 3;
      const s1 = seeds[i3];
      const s2 = seeds[i3 + 1];
      const s3 = seeds[i3 + 2];

      let x = pos[i3];
      let y = pos[i3 + 1];
      let z = pos[i3 + 2];

      const swayX = Math.sin(t * (1.1 + s2 * 1.4) + s1 * 18.0) * config.swayAmp;
      const swayZ = Math.cos(t * (0.9 + s3 * 1.2) + s2 * 14.0) * (config.swayAmp * 0.65);

      x += (config.windX * (0.65 + s1 * 0.7) * speedMult + swayX) * dt;
      y -= config.speedY * (0.68 + s3 * 0.65) * speedMult * dt;
      z += ((isFrostSweep ? 4.2 : 0.28) + swayZ) * dt;

      if (y < -0.5) y += config.height + 0.5;
      if (x < -halfXZ) x += config.areaXZ;
      if (x > halfXZ) x -= config.areaXZ;
      if (z < minZ) z += config.areaXZ;
      if (z > maxZ) z -= config.areaXZ;

      pos[i3] = x;
      pos[i3 + 1] = y;
      pos[i3 + 2] = z;

      // Dynamic cold/warm flake illumination: flakes drifting past the warm gazebo,
      // Hero Christmas tree, or foreground gate lamps catch a cozy golden glow!
      _tmpCol.copy(_coolSnow);
      if (warmReactive && cabinLit && night > 0.15) {
        const dGazebo = Math.hypot(x - gazeboCenter.x, (y - 2.3) * 1.1, z - gazeboCenter.z);
        const dTree = Math.hypot(x - treeBase.x, (y - 3.8) * 0.85, z - treeBase.z);
        const dGate = Math.hypot(x - 1.0, (y - 2.2) * 1.2, z - 11.2);

        const warmInfluence = Math.min(
          1,
          Math.max(0, 1 - dGazebo / 7.5) * 0.95 +
            Math.max(0, 1 - dTree / 6.0) * 0.58 +
            Math.max(0, 1 - dGate / 6.5) * 0.55,
        );
        if (warmInfluence > 0.01) {
          _tmpCol.lerp(_warmSnow, warmInfluence * night);
        }
      }
      col[i3] = _tmpCol.r;
      col[i3 + 1] = _tmpCol.g;
      col[i3 + 2] = _tmpCol.b;
    }

    for (const attribute of [posAttr, colAttr]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, activeCount * 3);
      attribute.needsUpdate = true;
    }

    const mat = pts.material as THREE.PointsMaterial;
    mat.opacity = opacityBase * (intensity === 'calm' ? 0.72 : 1.0);
  });

  return (
    <points ref={ptsRef} geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        map={texture}
        vertexColors
        transparent
        opacity={opacityBase}
        size={config.baseSize}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.NormalBlending}
      />
    </points>
  );
}

/**
 * Multi-layered cinematic heavy winter snowfall (鹅毛大雪景深系统):
 * 1. Foreground Bokeh Flakes (large soft close flakes creating strong camera depth)
 * 2. Midground Dense Flurries (crisp bright flakes catching warm gazebo & tree light!)
 * 3. Far Village Snow Mist (fine atmospheric snow dust across distant cabins & pines)
 */
export function WeatherSystem() {
  const quality = useWorldStore((s) => s.quality);
  const mult = quality === 'high' ? 1.0 : quality === 'medium' ? 0.65 : 0.35;

  const bokehTex = useMemo(() => createSnowflakeTexture(true), []);
  const crispTex = useMemo(() => createSnowflakeTexture(false), []);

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
