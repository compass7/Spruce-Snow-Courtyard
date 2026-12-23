import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { createSeededRandom } from '../../utils/math';
import { useWorldStore } from '../../store/useWorldStore';
import { transitionRuntime } from '../../store/useAppModeStore';
import { liveSkier, useMontBlancStore } from '../store';
import { LIGHTING_PRESETS } from '../types';

const _viewport = new THREE.Vector2();
const _sunlitDust = new THREE.Color('#ffeadc');
const _valleyDust = new THREE.Color('#d8e2ff');
const _dayDust = new THREE.Color('#f6fbff');
const _nightDust = new THREE.Color('#b8d4ff');
const _tmpCol = new THREE.Color();

const CRISP_BOX: [number, number, number] = [42, 18, 46];
const CRISP_WIND: [number, number, number] = [1.35, -1.45, 0.35];
const BOKEH_BOX: [number, number, number] = [28, 14, 30];
const BOKEH_WIND: [number, number, number] = [1.8, -1.15, 0.45];

function createSoftFlakeTexture(bokeh: boolean): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, bokeh ? 4 : 1, 32, 32, 30);
  if (bokeh) {
    grad.addColorStop(0, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.5, 'rgba(245,250,255,0.45)');
    grad.addColorStop(0.85, 'rgba(230,242,255,0.12)');
    grad.addColorStop(1, 'rgba(230,242,255,0)');
  } else {
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.38, 'rgba(248,252,255,0.82)');
    grad.addColorStop(0.75, 'rgba(232,242,255,0.22)');
    grad.addColorStop(1, 'rgba(232,242,255,0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const DUST_VERT = /* glsl */ `
  attribute vec3 aSeed;

  uniform float uTime;
  uniform vec3 uCamPos;
  uniform vec3 uBoxSize;
  uniform vec3 uWind;
  uniform float uSize;
  uniform float uPointScale;
  uniform float uNearFade;

  varying float vFade;

  void main() {
    float s1 = aSeed.x;
    float s2 = aSeed.y;
    float s3 = aSeed.z;

    float swayX = sin(uTime * (1.2 + s2 * 1.4) + s1 * 24.0) * 0.48;
    float swayY = cos(uTime * (0.8 + s3 * 1.1) + s2 * 19.0) * 0.22;
    float swayZ = sin(uTime * (1.0 + s1 * 1.3) + s3 * 21.0) * 0.36;

    // Seamless infinite world-space wrap centered on camera for authentic high-speed parallax
    vec3 drift = uWind * uTime * (0.72 + s3 * 0.56) + vec3(swayX, swayY, swayZ);
    vec3 rel = mod(position + drift - uCamPos + uBoxSize * 0.5, uBoxSize) - uBoxSize * 0.5;
    vec3 worldPos = uCamPos + rel;

    vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
    float depth = -mvPos.z;

    // Soft fade near camera lens (never distracts vision) and near outer box edge
    float edgeFade = 1.0 - smoothstep(0.38, 0.5, max(max(abs(rel.x) / uBoxSize.x, abs(rel.y) / uBoxSize.y), abs(rel.z) / uBoxSize.z));
    float nearFade = smoothstep(uNearFade, uNearFade + 2.4, depth);
    vFade = edgeFade * nearFade * (0.65 + 0.35 * s1);

    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp(uSize * (0.72 + 0.58 * s2) * (uPointScale / max(0.5, depth)), 1.0, 28.0);
  }
`;

const DUST_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uOpacity;

  varying float vFade;

  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float alpha = tex.a * uOpacity * vFade;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uColor * tex.rgb, alpha);
    #include <colorspace_fragment>
  }
`;

interface DustLayerProps {
  count: number;
  boxSize: [number, number, number];
  wind: [number, number, number];
  size: number;
  opacity: number;
  nearFade: number;
  seed: number;
  texture: THREE.CanvasTexture;
}

function SnowDustLayer({
  count,
  boxSize,
  wind,
  size,
  opacity,
  nearFade,
  seed,
  texture,
}: DustLayerProps) {
  const { camera } = useThree();
  const lightingKey = useMontBlancStore((s) => s.lighting);
  const phase = useMontBlancStore((s) => s.phase);
  const ptsRef = useRef<THREE.Points>(null);

  const geometry = useMemo(() => {
    const rng = createSeededRandom(seed);
    const pos = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rng() * boxSize[0];
      pos[i * 3 + 1] = rng() * boxSize[1];
      pos[i * 3 + 2] = rng() * boxSize[2];
      seeds[i * 3] = rng();
      seeds[i * 3 + 1] = rng();
      seeds[i * 3 + 2] = rng();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    return geo;
  }, [count, boxSize, seed]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: texture },
          uTime: { value: 0 },
          uCamPos: { value: new THREE.Vector3() },
          uBoxSize: { value: new THREE.Vector3(...boxSize) },
          uWind: { value: new THREE.Vector3(...wind) },
          uSize: { value: size },
          uPointScale: { value: 420 },
          uNearFade: { value: nearFade },
          uColor: { value: _sunlitDust.clone() },
          uOpacity: { value: opacity },
        },
        vertexShader: DUST_VERT,
        fragmentShader: DUST_FRAG,
        transparent: true,
        depthWrite: false,
      }),
    [texture, boxSize, wind, size, nearFade, opacity],
  );

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ clock, gl }) => {
    if (transitionRuntime.activeScene !== 'ski') return;
    const lighting = LIGHTING_PRESETS[lightingKey];
    const u = material.uniforms;
    u.uTime.value = clock.elapsedTime;
    u.uCamPos.value.copy(camera.position);
    u.uPointScale.value = gl.getDrawingBufferSize(_viewport).y * 0.5;

    if (lighting.isSunsetMode) {
      _tmpCol.copy(_sunlitDust).lerp(_valleyDust, liveSkier.valleyShade * 0.8);
    } else if (lighting.id === 'aurora') {
      _tmpCol.copy(_nightDust);
    } else {
      _tmpCol.copy(_dayDust);
    }
    u.uColor.value.copy(_tmpCol);
    // Keep night & sunset mist delicately luminous without ever obstructing carving sightlines
    u.uOpacity.value = opacity * (lighting.id === 'aurora' ? 1.15 : 1.0);
  });

  return (
    <points
      ref={ptsRef}
      geometry={geometry}
      material={material}
      visible={phase !== 'aerial'}
      frustumCulled={false}
    />
  );
}

/**
 * Light, airy GPU-driven alpine snow dust & delicate wind-drifting flurries:
 * Echoes Snow Courtyard's atmospheric snow depth while staying subtle & unobtrusive at ski speed.
 */
export function AlpineSnowDust() {
  const quality = useWorldStore((s) => s.quality);
  const mult = quality === 'high' ? 1.0 : quality === 'medium' ? 0.65 : 0.35;

  const crispTex = useMemo(() => createSoftFlakeTexture(false), []);
  const bokehTex = useMemo(() => createSoftFlakeTexture(true), []);

  useEffect(
    () => () => {
      crispTex.dispose();
      bokehTex.dispose();
    },
    [crispTex, bokehTex],
  );

  return (
    <group>
      {/* Fine windblown snow crystals drifting gently across the piste */}
      <SnowDustLayer
        count={Math.round(440 * mult)}
        boxSize={CRISP_BOX}
        wind={CRISP_WIND}
        size={0.085}
        opacity={0.44}
        nearFade={1.8}
        seed={4042026}
        texture={crispTex}
      />
      {/* Sparse soft atmospheric snow-dust bokeh flecks */}
      <SnowDustLayer
        count={Math.round(130 * mult)}
        boxSize={BOKEH_BOX}
        wind={BOKEH_WIND}
        size={0.16}
        opacity={0.22}
        nearFade={2.8}
        seed={5052026}
        texture={bokehTex}
      />
    </group>
  );
}
