import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useMontBlancStore } from '../../store';
import { transitionRuntime } from '../../../store/useAppModeStore';
import { PlazaFrame, plazaToWorld } from './finishLayout';

const FIREWORK_COUNT = 540;
const CONFETTI_COUNT = 135;

const _viewport = new THREE.Vector2();
const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();

const FIREWORK_PALETTE = [
  '#ffd978', // warm champagne gold
  '#ff6b8b', // festive rose-crimson
  '#7ee8ff', // winter starlight cyan
  '#6ee7b7', // holiday emerald
  '#fff4d6', // pearl starlight
  '#fda4af', // soft blossom pink
];

const CONFETTI_PALETTE = [
  '#fbbf24',
  '#f43f5e',
  '#34d399',
  '#38bdf8',
  '#fde68a',
  '#fff1f2',
];

const SPARK_VERT = /* glsl */ `
  attribute float aAge;
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uPointScale;
  uniform float uTime;
  varying float vAge;
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vAge = aAge;
    vColor = aColor;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float depth = max(0.8, -mvPos.z);
    float lifeGrow = 0.72 + 0.55 * sin(clamp(aAge, 0.0, 1.0) * 3.14159);
    vTwinkle = 0.78 + 0.22 * sin(uTime * 19.0 + position.x * 7.3 + position.z * 5.1);
    gl_PointSize = clamp(aSize * lifeGrow * (uPointScale / depth), 1.5, 42.0);
  }
`;

const SPARK_FRAG = /* glsl */ `
  varying float vAge;
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    if (vAge < 0.0 || vAge >= 1.0) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    // Crisp star-core with soft glowing halo for HDR Bloom
    float core = exp(-d * d * 28.0);
    float halo = smoothstep(0.5, 0.04, d) * 0.55;
    float rays = max(
      exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 5.5),
      exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 5.5)
    ) * 0.55;

    float fadeIn = smoothstep(0.0, 0.08, vAge);
    float fadeOut = 1.0 - smoothstep(0.42, 1.0, vAge);
    float alpha = (core + halo + rays) * fadeIn * fadeOut * vTwinkle;
    if (alpha < 0.01) discard;

    // Push HDR brightness so EffectComposer Bloom gives fireworks a warm festive glow
    vec3 col = vColor * (1.35 + core * 1.45);
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

interface ConfettiPiece {
  lx: number;
  lz: number;
  y: number;
  fallSpeed: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  scale: number;
}

/**
 * Celebratory 3D Finish Plaza FX (active when crossing the 2,600m finish line):
 * - HDR additive fireworks erupting above the finish archway, Christmas tree, and plaza sky
 * - Twin golden spark fountains flanking the FINISH timber archway
 * - Gently tumbling holiday confetti & starlight flakes drifting over the clearing
 * - Warm dynamic celebratory light flash illuminating snow, skier, and spruce
 */
export function FinishCelebrationFX({ frame }: { frame: PlazaFrame }) {
  const phase = useMontBlancStore((s) => s.phase);
  const runId = useMontBlancStore((s) => s.runId);
  const { gl } = useThree();

  const lightRef = useRef<THREE.PointLight>(null);
  const confettiRef = useRef<THREE.InstancedMesh>(null);
  const finishClockRef = useRef(0);
  const wasFinishedRef = useRef(false);
  const nextSkyBurstRef = useRef(0);
  const burstSeqRef = useRef(0);
  const fountainAccumRef = useRef(0);
  const flashIntensityRef = useRef(0);

  // Anchor points around the finish plaza
  const anchors = useMemo(() => {
    const leftArch = plazaToWorld(frame, -6.2, 6.0, 0.5);
    const rightArch = plazaToWorld(frame, 6.2, 6.0, 0.5);
    const skySpots = [
      plazaToWorld(frame, -7.5, -13.5, 13.8), // Above Hero Christmas Tree
      plazaToWorld(frame, 6.8, -11.5, 14.5), // Above Nordic Lodge
      plazaToWorld(frame, -0.5, -17.5, 16.2), // High center plaza sky
      plazaToWorld(frame, -11.5, -8.0, 12.2), // Left snowy pines
      plazaToWorld(frame, 10.0, -16.5, 13.4), // Right twilight ridge
    ];
    const lightPos = plazaToWorld(frame, 0, -9.5, 11.5);
    return { leftArch, rightArch, skySpots, lightPos };
  }, [frame]);

  // --- Batched Firework & Fountain Particle System ---
  const sparkState = useMemo(() => {
    const pos = new Float32Array(FIREWORK_COUNT * 3);
    const vel = new Float32Array(FIREWORK_COUNT * 3);
    const col = new Float32Array(FIREWORK_COUNT * 3);
    const life = new Float32Array(FIREWORK_COUNT);
    const maxLife = new Float32Array(FIREWORK_COUNT);
    const ages = new Float32Array(FIREWORK_COUNT);
    const sizes = new Float32Array(FIREWORK_COUNT);
    const grav = new Float32Array(FIREWORK_COUNT);

    for (let i = 0; i < FIREWORK_COUNT; i++) {
      pos[i * 3 + 1] = -9999;
      life[i] = 0;
      maxLife[i] = 1.5;
      ages[i] = -1;
      sizes[i] = 0.6;
      grav[i] = 3.2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aAge', new THREE.BufferAttribute(ages, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    return { geo, pos, vel, col, life, maxLife, ages, sizes, grav, cursor: 0 };
  }, []);

  const sparkMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uPointScale: { value: 420 },
          uTime: { value: 0 },
        },
        vertexShader: SPARK_VERT,
        fragmentShader: SPARK_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  // --- Festive Falling Confetti Pieces ---
  const confettiPieces = useMemo<ConfettiPiece[]>(() => {
    const list: ConfettiPiece[] = [];
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      list.push({
        lx: (Math.random() - 0.5) * 28,
        lz: -18 + Math.random() * 25,
        y: 2 + Math.random() * 14,
        fallSpeed: 1.15 + Math.random() * 1.15,
        swayAmp: 0.45 + Math.random() * 0.9,
        swayFreq: 1.2 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        spinX: (Math.random() - 0.5) * 5.2,
        spinY: (Math.random() - 0.5) * 4.5,
        spinZ: (Math.random() - 0.5) * 4.8,
        scale: 0.75 + Math.random() * 0.7,
      });
    }
    return list;
  }, []);

  useEffect(() => {
    if (!confettiRef.current) return;
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      _tmpColor.set(CONFETTI_PALETTE[i % CONFETTI_PALETTE.length]);
      confettiRef.current.setColorAt(i, _tmpColor);
    }
    if (confettiRef.current.instanceColor) {
      confettiRef.current.instanceColor.needsUpdate = true;
    }
  }, []);

  useEffect(
    () => () => {
      sparkState.geo.dispose();
      sparkMat.dispose();
    },
    [sparkState, sparkMat],
  );

  // Reset burst state whenever starting a new run
  useEffect(() => {
    wasFinishedRef.current = false;
    finishClockRef.current = 0;
    nextSkyBurstRef.current = 0;
    burstSeqRef.current = 0;
    fountainAccumRef.current = 0;
    flashIntensityRef.current = 0;

    for (let i = 0; i < FIREWORK_COUNT; i++) {
      sparkState.life[i] = 0;
      sparkState.ages[i] = -1;
      sparkState.pos[i * 3 + 1] = -9999;
    }
    (sparkState.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (sparkState.geo.attributes.aAge as THREE.BufferAttribute).needsUpdate = true;
  }, [runId, sparkState]);

  useFrame((state, rawDt) => {
    if (transitionRuntime.activeScene !== 'ski') return;
    if (phase !== 'finished') {
      wasFinishedRef.current = false;
      if (lightRef.current && lightRef.current.intensity !== 0) {
        lightRef.current.intensity = 0;
      }
      return;
    }

    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    sparkMat.uniforms.uTime.value = t;
    sparkMat.uniforms.uPointScale.value = gl.getDrawingBufferSize(_viewport).y * 0.5;

    const spawnSpark = (
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      colorHex: string,
      size: number,
      duration: number,
      gravity: number,
    ) => {
      const idx = sparkState.cursor;
      sparkState.cursor = (sparkState.cursor + 1) % FIREWORK_COUNT;
      sparkState.pos[idx * 3] = x;
      sparkState.pos[idx * 3 + 1] = y;
      sparkState.pos[idx * 3 + 2] = z;
      sparkState.vel[idx * 3] = vx;
      sparkState.vel[idx * 3 + 1] = vy;
      sparkState.vel[idx * 3 + 2] = vz;
      _tmpColor.set(colorHex);
      sparkState.col[idx * 3] = _tmpColor.r;
      sparkState.col[idx * 3 + 1] = _tmpColor.g;
      sparkState.col[idx * 3 + 2] = _tmpColor.b;
      sparkState.life[idx] = duration;
      sparkState.maxLife[idx] = duration;
      sparkState.ages[idx] = 0;
      sparkState.sizes[idx] = size;
      sparkState.grav[idx] = gravity;
    };

    const spawnFireworkBurst = (origin: [number, number, number], count: number, paletteOffset: number) => {
      const primary = FIREWORK_PALETTE[paletteOffset % FIREWORK_PALETTE.length];
      const accent = FIREWORK_PALETTE[(paletteOffset + 1) % FIREWORK_PALETTE.length];
      for (let i = 0; i < count; i++) {
        // Fibonacci-jittered spherical shell so every burst looks full and symmetric
        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const speed = (5.2 + Math.random() * 5.8) * (i % 5 === 0 ? 0.55 : 1.0);
        const vx = Math.sin(phi) * Math.cos(theta) * speed;
        const vy = Math.cos(phi) * speed + 1.4;
        const vz = Math.sin(phi) * Math.sin(theta) * speed;
        const col = i % 3 === 0 ? accent : i % 7 === 0 ? '#fff9ea' : primary;
        spawnSpark(
          origin[0],
          origin[1],
          origin[2],
          vx,
          vy,
          vz,
          col,
          0.46 + Math.random() * 0.44,
          1.35 + Math.random() * 0.85,
          3.4,
        );
      }
      flashIntensityRef.current = Math.min(8.5, flashIntensityRef.current + 5.2);
    };

    const spawnArchFountains = (perSide: number) => {
      for (const anchor of [anchors.leftArch, anchors.rightArch]) {
        for (let i = 0; i < perSide; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spread = 0.65 + Math.random() * 2.1;
          const col = i % 3 === 0 ? '#ff8ba7' : '#ffd978';
          spawnSpark(
            anchor[0] + (Math.random() - 0.5) * 0.35,
            anchor[1] + 0.15,
            anchor[2] + (Math.random() - 0.5) * 0.35,
            Math.cos(ang) * spread,
            6.8 + Math.random() * 4.8,
            Math.sin(ang) * spread,
            col,
            0.34 + Math.random() * 0.28,
            0.95 + Math.random() * 0.55,
            6.8,
          );
        }
      }
    };

    // Initial grand arrival salute the exact frame the player crosses the finish line
    if (!wasFinishedRef.current) {
      wasFinishedRef.current = true;
      finishClockRef.current = 0;
      burstSeqRef.current = 0;
      nextSkyBurstRef.current = 0.36;
      fountainAccumRef.current = 0;
      spawnFireworkBurst(anchors.skySpots[0], 78, 0);
      spawnFireworkBurst(anchors.skySpots[2], 74, 2);
      spawnArchFountains(26);
    }

    finishClockRef.current += dt;

    // Staggered opening salvo followed by relaxed looping holiday fireworks
    if (finishClockRef.current >= nextSkyBurstRef.current) {
      const seq = ++burstSeqRef.current;
      const spot = anchors.skySpots[seq % anchors.skySpots.length];
      const jitterSpot: [number, number, number] = [
        spot[0] + (Math.random() - 0.5) * 3.0,
        spot[1] + (Math.random() - 0.5) * 2.4,
        spot[2] + (Math.random() - 0.5) * 2.8,
      ];
      spawnFireworkBurst(jitterSpot, seq <= 3 ? 72 : 56, seq);
      nextSkyBurstRef.current =
        finishClockRef.current + (seq === 1 ? 0.42 : seq === 2 ? 0.65 : 1.75 + Math.random() * 0.75);
    }

    // Continuous lively arch spark fountains for the first 3.6 seconds, then gentle periodic shimmer
    fountainAccumRef.current += dt;
    const fountainInterval = finishClockRef.current < 3.6 ? 0.08 : 0.28;
    if (fountainAccumRef.current >= fountainInterval) {
      fountainAccumRef.current = 0;
      spawnArchFountains(finishClockRef.current < 3.6 ? 5 : 2);
    }

    // Integrate sparks
    const drag = Math.exp(-1.55 * dt);
    for (let i = 0; i < FIREWORK_COUNT; i++) {
      if (sparkState.life[i] > 0) {
        sparkState.life[i] -= dt;
        if (sparkState.life[i] <= 0) {
          sparkState.ages[i] = -1;
          sparkState.pos[i * 3 + 1] = -9999;
        } else {
          sparkState.vel[i * 3] *= drag;
          sparkState.vel[i * 3 + 1] = sparkState.vel[i * 3 + 1] * drag - sparkState.grav[i] * dt;
          sparkState.vel[i * 3 + 2] *= drag;
          sparkState.pos[i * 3] += sparkState.vel[i * 3] * dt;
          sparkState.pos[i * 3 + 1] += sparkState.vel[i * 3 + 1] * dt;
          sparkState.pos[i * 3 + 2] += sparkState.vel[i * 3 + 2] * dt;
          sparkState.ages[i] = 1 - sparkState.life[i] / sparkState.maxLife[i];
        }
      }
    }

    (sparkState.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (sparkState.geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    (sparkState.geo.attributes.aAge as THREE.BufferAttribute).needsUpdate = true;
    (sparkState.geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;

    // Update fluttering festive confetti above the finish clearing
    if (confettiRef.current) {
      for (let i = 0; i < CONFETTI_COUNT; i++) {
        const c = confettiPieces[i];
        c.y -= c.fallSpeed * dt;
        if (c.y < 0.25) {
          c.y = 12.5 + Math.random() * 4.5;
        }
        const swayX = Math.sin(t * c.swayFreq + c.phase) * c.swayAmp;
        const swayZ = Math.cos(t * c.swayFreq * 0.8 + c.phase) * c.swayAmp * 0.65;
        const lx = c.lx + swayX;
        const lz = c.lz + swayZ;
        const wx = frame.originX + lx * frame.cosYaw + lz * frame.sinYaw;
        const wz = frame.originZ - lx * frame.sinYaw + lz * frame.cosYaw;
        const wy = frame.originY + c.y;

        _dummy.position.set(wx, wy, wz);
        _dummy.rotation.set(t * c.spinX + c.phase, t * c.spinY, t * c.spinZ);
        _dummy.scale.setScalar(c.scale);
        _dummy.updateMatrix();
        confettiRef.current.setMatrixAt(i, _dummy.matrix);
      }
      confettiRef.current.instanceMatrix.needsUpdate = true;
    }

    // Decay dynamic celebration glow light
    flashIntensityRef.current = Math.max(0.8, flashIntensityRef.current * Math.exp(-2.8 * dt));
    if (lightRef.current) {
      lightRef.current.intensity = flashIntensityRef.current;
    }
  });

  // Keep group & pointLight mounted (with intensity=0 when inactive) so crossing the finish
  // line never changes NUM_POINT_LIGHTS and triggers a full-scene PBR shader recompilation stall.
  const isFinished = phase === 'finished';

  return (
    <group>
      <group visible={isFinished}>
        {/* HDR Fireworks & Archway Spark Fountains */}
        <points geometry={sparkState.geo} material={sparkMat} frustumCulled={false} />

        {/* Festive Tumbling Holiday Confetti Flakes */}
        <instancedMesh
          ref={confettiRef}
          args={[undefined, undefined, CONFETTI_COUNT]}
          frustumCulled={false}
        >
          <planeGeometry args={[0.17, 0.095]} />
          <meshBasicMaterial side={THREE.DoubleSide} toneMapped={false} />
        </instancedMesh>
      </group>

      {/* Always-mounted Warm Celebration Glow Light (intensity=0 until finish) */}
      <pointLight
        ref={lightRef}
        position={anchors.lightPos}
        color="#ffd089"
        intensity={isFinished ? 2.5 : 0}
        distance={42}
        decay={1.45}
      />
    </group>
  );
}
