import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { alignToSlope } from './rider/rig';
import { SkierCharacter } from './SkierCharacter';
import {
  getCourseCenterX,
  getCourseTangentX,
  getFellowRiders,
  getSlopeGifts,
  getSlopePedestrians,
  pedestrianPos,
  riderX,
  riderZ,
  getPisteHalfWidth,
  getSnowCannons,
  getTerrainHeight,
  getTerrainNormal,
  getValleyShadeFactor,
  getRealAltitudeMeters,
  sampleRampSurface,
} from '../terrain';
import { COURSE_LENGTH, GiftKind, LIGHTING_PRESETS, MONT_BLANC_LANDMARKS } from '../types';
import { activeEquipment, liveInput, liveSkier, useMontBlancStore } from '../store';
import { createPowderPuffTexture } from '../shaders/snowEffectsShader';
import { alpineAudio } from '../audio/AlpineAudio';
import { transitionRuntime } from '../../store/useAppModeStore';

const TRACK_MAX_SEGS = 260;
const SPRAY_COUNT = 520;
const SLIPSTREAM_SEGS = 20;

const _norm = new THREE.Vector3();
const _viewport = new THREE.Vector2();
const _tailLeftWorld = new THREE.Vector3();
const _tailRightWorld = new THREE.Vector3();
const _sunlitSpray = new THREE.Color('#ffece2'); // Clean backlit warm-white peach sunset snow spray!
const _valleySpray = new THREE.Color('#c8d4f5'); // Cool lavender-white twilight spray in Act 3!
const _daySpray = new THREE.Color('#ffffff');
const _nightSpray = new THREE.Color('#a8c8f5');
const _boostSprayTint = new THREE.Color('#c4f1ff');
const _tmpSprayCol = new THREE.Color();

const _trackGrooveSunlit = new THREE.Color('#7f83a8');
const _trackGrooveValley = new THREE.Color('#5a6d9c');
const _trackGrooveDay = new THREE.Color('#95b2d4');
const _trackGrooveNight = new THREE.Color('#324d85');
const _trackRimSunlit = new THREE.Color('#fff0e8');
const _trackRimValley = new THREE.Color('#d4e0fa');
const _trackRimDay = new THREE.Color('#ffffff');
const _trackRimNight = new THREE.Color('#9cbef0');

const TRACK_VERT = /* glsl */ `
  attribute vec3 aTrackMeta; // x: alpha (0 breaks jump gap), y: edgeBias (-1..1), z: scrape (0..1)
  varying vec2 vUv;
  varying vec3 vMeta;
  void main() {
    vUv = uv;
    vMeta = aTrackMeta;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TRACK_FRAG = /* glsl */ `
  uniform vec3 uGrooveColor;
  uniform vec3 uRimColor;
  uniform float uOpacity;
  uniform float uDualSki;
  varying vec2 vUv;
  varying vec3 vMeta;

  void main() {
    if (vMeta.x <= 0.005) discard;
    float signedX = (vUv.x - 0.5) * 2.0; // -1 left -> +1 right
    float across = abs(signedX);
    float scrape = vMeta.z;
    float bias = vMeta.y;

    float scrapeGrain = 1.0 - scrape * 0.22 * sin(vUv.y * 190.0 + signedX * 14.0);
    float tailFade = smoothstep(0.0, 0.24, vUv.y);

    float centerGroove;
    float snowRim;
    float edgeMask;

    if (uDualSki > 0.5 && scrape < 0.5) {
      // Twin parallel ski grooves centered at signedX = +-0.52 (matching footX = 0.148m)
      float skiDist = abs(across - 0.52);
      edgeMask = 1.0 - smoothstep(0.28, 0.44, skiDist);
      centerGroove = 1.0 - smoothstep(0.0, 0.22, skiDist);
      snowRim = smoothstep(0.16, 0.30, skiDist) * (1.0 - smoothstep(0.32, 0.44, skiDist)) * 0.72;
    } else {
      edgeMask = 1.0 - smoothstep(0.66, 1.0, across);
      // Razor-carved trench is crisp in the middle; braking scrape is broader and textured
      float grooveWidth = mix(0.56, 0.78, scrape);
      centerGroove = 1.0 - smoothstep(0.0, grooveWidth, across);
      float rimSide = 0.55 + 0.45 * clamp(signedX * bias + 0.35, 0.0, 1.0);
      snowRim = smoothstep(0.42, 0.74, across) * (1.0 - smoothstep(0.78, 1.0, across)) * rimSide;
    }

    vec3 col = mix(uGrooveColor, uRimColor, clamp(snowRim * 0.85, 0.0, 1.0));
    float alpha = (centerGroove * (0.76 + scrape * 0.14) + snowRim * 0.52) * edgeMask * tailFade * vMeta.x * scrapeGrain * uOpacity;
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

const SPRAY_VERT = /* glsl */ `
  attribute float aAge;
  attribute float aSize;
  attribute float aKind; // 0: billowing mist, 1: crisp snow/ice crystal, 2: accel snow jet
  uniform float uPointScale;
  varying float vAge;
  varying float vKind;

  void main() {
    vAge = aAge;
    vKind = aKind;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float isMist = 1.0 - step(0.5, aKind);
    float isJet = step(1.5, aKind);
    float puff = mix(1.0, 0.58 + 1.38 * aAge, isMist) * mix(1.0, 0.78 + 0.55 * aAge, isJet);
    gl_PointSize = clamp(aSize * puff * (uPointScale / max(0.6, -mvPos.z)), 1.2, 96.0);
  }
`;

const SPRAY_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform vec3 uBoostColor;
  uniform float uBoostMix;
  uniform float uOpacity;
  varying float vAge;
  varying float vKind;

  void main() {
    if (vAge < 0.0) discard;
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float isMist = 1.0 - step(0.5, vKind);
    float isCrystal = step(0.5, vKind) * (1.0 - step(1.5, vKind));
    float isJet = step(1.5, vKind);

    float fadeIn = smoothstep(0.0, 0.08, vAge);
    float fadeOut = 1.0 - smoothstep(mix(0.2, 0.12, isJet), 1.0, vAge);
    float kindAlpha = isMist * 0.54 + isCrystal * 1.48 + isJet * 1.15;
    float alpha = tex.a * fadeIn * fadeOut * kindAlpha * uOpacity;
    if (alpha < 0.01) discard;

    vec3 baseCol = mix(uColor, mix(uColor, uBoostColor, uBoostMix * 0.72), isJet);
    float sparkle = 1.0 + isCrystal * 0.62 + isJet * (0.28 + uBoostMix * 0.35);
    gl_FragColor = vec4(baseCol * tex.rgb * sparkle, alpha);
    #include <colorspace_fragment>
  }
`;

const SLIPSTREAM_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SLIPSTREAM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uTuck;
  uniform float uBoost;
  uniform vec3 uMistColor;
  uniform vec3 uBoostColor;
  varying vec2 vUv;

  void main() {
    float intensity = max(uTuck * 0.42, uBoost);
    if (intensity < 0.01) discard;

    float across = abs(vUv.x - 0.5) * 2.0;
    float core = exp(-across * across * 5.2);
    // vUv.y = 1 at board tail -> 0 at trailing end; +uTime streams waves backward off the tail
    float along = pow(max(0.0001, clamp(vUv.y, 0.0, 1.0)), 1.55) * smoothstep(1.0, 0.92, vUv.y);
    float flow = 0.72 + 0.28 * sin(vUv.y * 22.0 + uTime * 28.0);
    float shimmer = 0.8 + 0.2 * cos(vUv.y * 38.0 + uTime * 42.0);

    vec3 col = mix(uMistColor, uBoostColor, clamp(uBoost * 1.1, 0.0, 1.0));
    col = mix(col, vec3(1.0), core * 0.45);
    float alpha = core * along * flow * shimmer * mix(0.32 * uTuck, 0.66, uBoost);
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

const BOARD_SHEEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BOARD_SHEEN_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uTuck;
  uniform float uBoost;
  uniform vec3 uMistColor;
  uniform vec3 uBoostColor;
  varying vec2 vUv;

  void main() {
    float intensity = max(uTuck * 0.35, uBoost);
    if (intensity < 0.01) discard;

    // Board-local plane: vUv.x in [0,1] across width, vUv.y=1 at nose -> 0 at trailing tail wash
    float x = (vUv.x - 0.5) * 2.0;
    float ax = abs(x);
    float y = vUv.y;

    // Subtle edge-hugging aerodynamic rail lines + trailing tail slipstream (avoid pow(neg, 2.0) NaN)
    float railD = (ax - 0.56) * 5.2;
    float rail = exp(-(railD * railD)) * smoothstep(0.95, 0.55, y) * smoothstep(0.0, 0.38, y);
    float tailWash = exp(-ax * ax * 3.8) * smoothstep(0.55, 0.16, y) * smoothstep(0.0, 0.26, y);
    float streaks = 0.65 + 0.35 * sin(y * 34.0 + uTime * 32.0 + ax * 8.0);

    vec3 col = mix(uMistColor, uBoostColor, clamp(uBoost * 1.15, 0.0, 1.0));
    float tuckAlpha = (rail * 0.2 + tailWash * 0.22) * streaks * uTuck;
    float boostAlpha = (rail * 0.62 + tailWash * 0.44) * streaks * uBoost;
    float alpha = clamp(max(tuckAlpha, boostAlpha), 0.0, 0.72);
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

/**
 * Fluid Healing Snowboard Physics, Carved Single-Board Groove Ribbon & Backlit Powder Spray!
 * - Smooth rhythmic Heelside / Toeside carving with Flow Combo multiplier
 * - Elastic gentle rebound from the orange B-netting (never breaks the healing vibe!)
 * - Clean Pass overtake scoring when gliding past fellow AI riders
 * - Snow Cannon mist detection ("穿雾追光 +200")
 */
export function AlpineSkier() {
  const phase = useMontBlancStore((s) => s.phase);
  const runId = useMontBlancStore((s) => s.runId);
  const lightingKey = useMontBlancStore((s) => s.lighting);

  const groupRef = useRef<THREE.Group>(null);
  const trackMeshRef = useRef<THREE.Mesh>(null);
  const sprayRef = useRef<THREE.Points>(null);
  const slipstreamRef = useRef<THREE.Mesh>(null);
  const boardSheenRef = useRef<THREE.Mesh>(null);
  const airPitchRef = useRef(0);
  const landingBurstRef = useRef(0);

  const telemetryAccumRef = useRef(0);
  const flowComboRef = useRef(1);
  const carveTimerRef = useRef(0);
  const lastCarveDirRef = useRef(0);
  const overtakenRef = useRef<Set<string>>(new Set());
  const cannonVisitedRef = useRef<Set<string>>(new Set());
  const launchedRampsRef = useRef<Set<string>>(new Set());
  const activeRampRef = useRef<{
    id: string;
    maxU: number;
    launchVy: number;
    tier: 'medium' | 'big';
  } | null>(null);

  const cannons = useMemo(() => getSnowCannons(), []);
  const fellowRiders = useMemo(() => getFellowRiders(), []);
  const slopeGifts = useMemo(() => getSlopeGifts(), []);
  const slopePedestrians = useMemo(() => getSlopePedestrians(), []);
  const puffTex = useMemo(() => createPowderPuffTexture(), []);

  // --- Carved Single Snowboard Ribbon Track (Soft-Edged Recessed Groove + Pushed Snow Rim + Clean Jump Breaks) ---
  const trackState = useMemo(() => {
    const vertCount = (TRACK_MAX_SEGS + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const metas = new Float32Array(vertCount * 3);
    const indices: number[] = [];
    for (let i = 0; i < TRACK_MAX_SEGS; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aTrackMeta', new THREE.BufferAttribute(metas, 3));
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);
    return {
      geo,
      positions,
      uvs,
      metas,
      points: [] as {
        lx: number;
        ly: number;
        lz: number;
        rx: number;
        ry: number;
        rz: number;
        alpha: number;
        edgeBias: number;
        scrape: number;
      }[],
      lastX: 0,
      lastZ: 0,
      wasAirborne: false,
    };
  }, []);

  const trackMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uGrooveColor: { value: _trackGrooveSunlit.clone() },
          uRimColor: { value: _trackRimSunlit.clone() },
          uOpacity: { value: 0.46 },
          uDualSki: { value: 0.0 },
        },
        vertexShader: TRACK_VERT,
        fragmentShader: TRACK_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    [],
  );

  // --- Backlit Golden-Pink Powder Rooster Tail Spray (Two-Layer Mist + Crisp Ice Crystals + Accel Snow Jet) ---
  const sprayState = useMemo(() => {
    const pos = new Float32Array(SPRAY_COUNT * 3);
    const vel = new Float32Array(SPRAY_COUNT * 3);
    const life = new Float32Array(SPRAY_COUNT);
    const maxLife = new Float32Array(SPRAY_COUNT);
    const ages = new Float32Array(SPRAY_COUNT);
    const sizes = new Float32Array(SPRAY_COUNT);
    const kinds = new Float32Array(SPRAY_COUNT);
    for (let i = 0; i < SPRAY_COUNT; i++) {
      pos[i * 3 + 1] = -9999;
      life[i] = 0;
      maxLife[i] = 0.65;
      ages[i] = -1;
      sizes[i] = 1.1;
      kinds[i] = 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aAge', new THREE.BufferAttribute(ages, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
    return { geo, pos, vel, life, maxLife, ages, sizes, kinds, cursor: 0 };
  }, []);

  const sprayMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: puffTex },
          uColor: { value: _sunlitSpray.clone() },
          uBoostColor: { value: _boostSprayTint.clone() },
          uBoostMix: { value: 0 },
          uOpacity: { value: 0.74 },
          uPointScale: { value: 420 },
        },
        vertexShader: SPRAY_VERT,
        fragmentShader: SPRAY_FRAG,
        transparent: true,
        depthWrite: false,
      }),
    [puffTex],
  );

  // --- Board-Edge Dual Aerodynamic Slipstream Ribbons (Subtle Wind-Mist on W Tuck, Crisp Frost Trail on Boost) ---
  const slipstreamState = useMemo(() => {
    const ptsPerRibbon = SLIPSTREAM_SEGS + 1;
    const totalVerts = ptsPerRibbon * 2 * 2;
    const positions = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const indices: number[] = [];
    for (let side = 0; side < 2; side++) {
      const base = side * ptsPerRibbon * 2;
      for (let i = 0; i < ptsPerRibbon; i++) {
        const uvIdx = (base + i * 2) * 2;
        const v = i / SLIPSTREAM_SEGS; // 0 oldest -> 1 newest at board tail
        uvs[uvIdx] = 0;
        uvs[uvIdx + 1] = v;
        uvs[uvIdx + 2] = 1;
        uvs[uvIdx + 3] = v;
      }
      for (let i = 0; i < SLIPSTREAM_SEGS; i++) {
        const a = base + i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);
    return {
      geo,
      positions,
      leftPts: [] as THREE.Vector3[],
      rightPts: [] as THREE.Vector3[],
      accum: 0,
    };
  }, []);

  const slipstreamMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uTuck: { value: 0 },
          uBoost: { value: 0 },
          uMistColor: { value: new THREE.Color('#eef6ff') },
          uBoostColor: { value: new THREE.Color('#7ee8ff') },
        },
        vertexShader: SLIPSTREAM_VERT,
        fragmentShader: SLIPSTREAM_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  // --- Board-Local Under-Board Snow-Draft & Boost Edge Sheen ---
  const boardSheenGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.56, 2.35);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  const boardSheenMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uTuck: { value: 0 },
          uBoost: { value: 0 },
          uMistColor: { value: new THREE.Color('#f4f9ff') },
          uBoostColor: { value: new THREE.Color('#7dd3fc') },
        },
        vertexShader: BOARD_SHEEN_VERT,
        fragmentShader: BOARD_SHEEN_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(
    () => () => {
      trackState.geo.dispose();
      trackMat.dispose();
      sprayState.geo.dispose();
      sprayMat.dispose();
      slipstreamState.geo.dispose();
      slipstreamMat.dispose();
      boardSheenGeo.dispose();
      boardSheenMat.dispose();
      puffTex.dispose();
    },
    [
      trackState,
      trackMat,
      sprayState,
      sprayMat,
      slipstreamState,
      slipstreamMat,
      boardSheenGeo,
      boardSheenMat,
      puffTex,
    ],
  );

  // Reset skier cleanly at Sunset Summit Crest on every new run / intro reset
  useEffect(() => {
    const startZ = -8;
    const startX = getCourseCenterX(startZ);
    const startY = getTerrainHeight(startX, startZ);

    liveSkier.x = startX;
    liveSkier.y = startY;
    liveSkier.z = startZ;
    liveSkier.vx = 0;
    liveSkier.vy = 0;
    liveSkier.vz = -10;
    liveSkier.speed = 0;
    liveSkier.heading = 0;
    liveSkier.carveAngle = 0;
    liveSkier.leanRoll = 0;
    liveSkier.isAirborne = false;
    liveSkier.isBraking = false;
    liveSkier.isTucking = false;
    liveSkier.airTime = 0;
    liveSkier.landingImpact = 0;
    liveSkier.hurtFlash = 0;
    liveSkier.invulnerableTimer = 0;
    liveSkier.spinAngle = 0;
    liveSkier.spinRate = 0;
    liveSkier.airSpinAccum = 0;
    liveSkier.grabAmount = 0;
    liveSkier.didGrabInAir = false;
    liveSkier.launchedFromRamp = false;
    liveSkier.rampTier = 'none';
    liveSkier.onRamp = false;
    liveSkier.boostTimer = 0;
    liveSkier.magnetTimer = 0;
    liveSkier.hasShield = false;
    liveSkier.stumbleTimer = 0;
    liveSkier.cameraShake = 0;
    liveSkier.pushVx = 0;
    liveSkier.inSnowMist = 0;
    liveSkier.valleyShade = 0;
    liveSkier.collectedGiftIds.clear();

    liveSkier.runTime = 0;
    liveSkier.boardYaw = 0;
    liveSkier.carveRate = 0;
    liveSkier.tuckVisual = 0;
    liveSkier.boostVisual = 0;
    airPitchRef.current = 0;
    landingBurstRef.current = 0;
    telemetryAccumRef.current = 0;
    flowComboRef.current = 1;
    carveTimerRef.current = 0;
    lastCarveDirRef.current = 0;
    overtakenRef.current.clear();
    cannonVisitedRef.current.clear();
    launchedRampsRef.current.clear();
    activeRampRef.current = null;

    trackState.points.length = 0;
    trackState.lastX = startX;
    trackState.lastZ = startZ;
    trackState.wasAirborne = false;
    trackState.geo.setDrawRange(0, 0);

    slipstreamState.leftPts.length = 0;
    slipstreamState.rightPts.length = 0;
    slipstreamState.accum = 0;
    slipstreamState.geo.setDrawRange(0, 0);

    for (let i = 0; i < SPRAY_COUNT; i++) {
      sprayState.life[i] = 0;
      sprayState.ages[i] = -1;
      sprayState.kinds[i] = 0;
      sprayState.pos[i * 3 + 1] = -9999;
    }
    (sprayState.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (sprayState.geo.attributes.aAge as THREE.BufferAttribute).needsUpdate = true;
    (sprayState.geo.attributes.aKind as THREE.BufferAttribute).needsUpdate = true;
  }, [runId, trackState, sprayState, slipstreamState]);

  useFrame((state, rawDt) => {
    if (transitionRuntime.activeScene !== 'ski') return;

    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    const store = useMontBlancStore.getState();
    const isPlaying = store.phase === 'playing';
    const isIntro = store.phase === 'intro';
    const isSnowboard = activeEquipment(store).gear === 'snowboard';
    const lighting = LIGHTING_PRESETS[lightingKey];

    // Update live snowboard physics when playing
    if (isPlaying) {
      liveSkier.runTime += dt;

      const steerInput = (liveInput.left ? 1 : 0) - (liveInput.right ? 1 : 0);
      const tucking = liveInput.tuck && !liveInput.brake;
      const braking = liveInput.brake;

      liveSkier.isTucking = tucking;
      liveSkier.isBraking = braking;

      // Smooth carving angle & Flow combo detection on rhythmic S-turns!
      const prevCarve = liveSkier.carveAngle;
      const targetCarve = steerInput;
      liveSkier.carveAngle = THREE.MathUtils.lerp(
        liveSkier.carveAngle,
        targetCarve,
        1 - Math.exp(-9.5 * dt),
      );
      liveSkier.carveRate =
        dt > 0.0005 ? THREE.MathUtils.clamp((liveSkier.carveAngle - prevCarve) / dt, -6, 6) : 0;

      if (Math.abs(steerInput) > 0.5 && !liveSkier.isAirborne) {
        carveTimerRef.current += dt;
        if (steerInput !== lastCarveDirRef.current && carveTimerRef.current > 0.35) {
          // Linked a clean Heelside <-> Toeside S-turn!
          lastCarveDirRef.current = steerInput;
          carveTimerRef.current = 0;
          flowComboRef.current = Math.min(5, flowComboRef.current + 1);
          store.addScore(45 * flowComboRef.current);
        }
      } else if (carveTimerRef.current > 3.5) {
        flowComboRef.current = Math.max(1, flowComboRef.current - 1);
        carveTimerRef.current = 0;
      }

      if (liveSkier.boostTimer > 0) liveSkier.boostTimer = Math.max(0, liveSkier.boostTimer - dt);
      if (liveSkier.magnetTimer > 0) liveSkier.magnetTimer = Math.max(0, liveSkier.magnetTimer - dt);
      if (liveSkier.stumbleTimer > 0) liveSkier.stumbleTimer = Math.max(0, liveSkier.stumbleTimer - dt);
      if (liveSkier.hurtFlash > 0) liveSkier.hurtFlash = Math.max(0, liveSkier.hurtFlash - dt * 2.4);
      if (liveSkier.cameraShake > 0) liveSkier.cameraShake = Math.max(0, liveSkier.cameraShake - dt * 2.8);

      const courseTan = getCourseTangentX(liveSkier.z);
      const naturalHeading = Math.atan2(-courseTan, 1);

      const turnRate = liveSkier.isAirborne ? 0.55 : braking ? 2.4 : 1.82;
      liveSkier.heading += liveSkier.carveAngle * turnRate * dt;
      const headingDiff = naturalHeading - liveSkier.heading;
      liveSkier.heading += headingDiff * (0.95 * dt);
      liveSkier.heading = THREE.MathUtils.clamp(liveSkier.heading, naturalHeading - 0.88, naturalHeading + 0.88);

      // Natural downhill slope pitch assist so steeper drops accelerate authentically
      getTerrainNormal(liveSkier.x, liveSkier.z, _norm);
      const fwdX = -Math.sin(liveSkier.heading);
      const fwdZ = -Math.cos(liveSkier.heading);
      const slopeProj = fwdX * _norm.x + fwdZ * _norm.z;
      const slopeBonus = THREE.MathUtils.clamp((slopeProj - 0.19) * 14.5, -2.0, 2.8);

      const boostBonus = liveSkier.boostTimer > 0 ? 8.4 : 0;
      const targetCruise = (tucking ? 26.8 : braking ? 8.2 : 19.8) + slopeBonus + boostBonus;
      const carveDrag = Math.abs(liveSkier.carveAngle) * 1.85;
      const targetSpeed = Math.max(6.5, targetCruise - carveDrag);
      const accelLambda = braking ? 4.4 : liveSkier.boostTimer > 0 ? 4.0 : tucking ? 2.45 : 1.7;
      liveSkier.speed = THREE.MathUtils.lerp(
        liveSkier.speed,
        targetSpeed,
        1 - Math.exp(-accelLambda * dt),
      );

      liveSkier.vx = -Math.sin(liveSkier.heading) * liveSkier.speed;
      liveSkier.vz = -Math.cos(liveSkier.heading) * liveSkier.speed;

      liveSkier.pushVx *= Math.exp(-10.5 * dt);
      liveSkier.x += (liveSkier.vx + liveSkier.pushVx) * dt;
      liveSkier.z += liveSkier.vz * dt;

      const cx = getCourseCenterX(liveSkier.z);
      const halfW = getPisteHalfWidth(liveSkier.z) - 1.35;
      const offsetFromCenter = liveSkier.x - cx;
      if (Math.abs(offsetFromCenter) > halfW) {
        const sign = Math.sign(offsetFromCenter);
        liveSkier.x = cx + sign * halfW;
        liveSkier.heading = naturalHeading + sign * 0.35;
        liveSkier.speed *= 0.86;
        if (liveSkier.invulnerableTimer <= 0) {
          liveSkier.invulnerableTimer = 1.1;
          store.hitHazard();
          alpineAudio.playLanding(0.5);
        }
      }

      if (liveSkier.invulnerableTimer > 0) {
        liveSkier.invulnerableTimer = Math.max(0, liveSkier.invulnerableTimer - dt);
      }

      const groundY = getTerrainHeight(liveSkier.x, liveSkier.z);
      const rampHit = sampleRampSurface(liveSkier.x, liveSkier.z);
      const surfaceY = groundY + (rampHit ? rampHit.heightOffset : 0);

      const triggerRampLaunch = (
        rampId: string,
        launchVy: number,
        tier: 'medium' | 'big',
        extraPop: number,
      ) => {
        const speedFactor = THREE.MathUtils.clamp(liveSkier.speed / 19.5, 0.78, 1.32);
        liveSkier.isAirborne = true;
        liveSkier.onRamp = false;
        liveSkier.vy = launchVy * speedFactor + extraPop;
        liveSkier.y = Math.max(liveSkier.y, surfaceY + 0.14);
        liveSkier.airTime = 0;
        liveSkier.spinAngle = 0;
        liveSkier.airSpinAccum = 0;
        liveSkier.didGrabInAir = false;
        liveSkier.launchedFromRamp = true;
        liveSkier.rampTier = tier;
        liveSkier.cameraShake = Math.max(liveSkier.cameraShake, 0.24);
        launchedRampsRef.current.add(rampId);
        activeRampRef.current = null;
        store.recordRampLaunch();
        alpineAudio.playRampLaunch(tier === 'big');
      };

      if (!liveSkier.isAirborne) {
        if (rampHit) {
          liveSkier.onRamp = true;
          const prev = activeRampRef.current;
          const nextMaxU =
            prev && prev.id === rampHit.ramp.id ? Math.max(prev.maxU, rampHit.u) : rampHit.u;
          activeRampRef.current = {
            id: rampHit.ramp.id,
            maxU: nextMaxU,
            launchVy: rampHit.ramp.launchVy,
            tier: rampHit.ramp.tier,
          };

          if (
            liveInput.jumpQueued &&
            rampHit.u >= 0.35 &&
            !launchedRampsRef.current.has(rampHit.ramp.id)
          ) {
            liveInput.jumpQueued = false;
            triggerRampLaunch(rampHit.ramp.id, rampHit.ramp.launchVy, rampHit.ramp.tier, 1.8);
          } else if (rampHit.u >= 0.9 && !launchedRampsRef.current.has(rampHit.ramp.id)) {
            liveInput.jumpQueued = false;
            triggerRampLaunch(
              rampHit.ramp.id,
              rampHit.ramp.launchVy,
              rampHit.ramp.tier,
              liveInput.jumpHeld ? 1.4 : 0,
            );
          }
        } else if (activeRampRef.current) {
          const exiting = activeRampRef.current;
          if (exiting.maxU >= 0.55 && !launchedRampsRef.current.has(exiting.id)) {
            liveInput.jumpQueued = false;
            triggerRampLaunch(exiting.id, exiting.launchVy, exiting.tier, liveInput.jumpHeld ? 1.2 : 0);
          } else {
            activeRampRef.current = null;
            liveSkier.onRamp = false;
          }
        } else {
          liveSkier.onRamp = false;
        }
      }

      if (liveInput.jumpQueued && !liveSkier.isAirborne) {
        liveInput.jumpQueued = false;
        liveSkier.isAirborne = true;
        liveSkier.onRamp = false;
        liveSkier.vy = 6.4 + liveSkier.speed * 0.085;
        liveSkier.airTime = 0;
        liveSkier.spinAngle = 0;
        liveSkier.airSpinAccum = 0;
        liveSkier.didGrabInAir = false;
        liveSkier.launchedFromRamp = false;
        liveSkier.rampTier = 'none';
        alpineAudio.playJump();
      } else {
        liveInput.jumpQueued = false;
      }

      if (liveSkier.isAirborne) {
        liveSkier.vy -= 15.2 * dt;
        liveSkier.y += liveSkier.vy * dt;
        liveSkier.airTime += dt;
        liveSkier.grabAmount = isSnowboard
          ? THREE.MathUtils.lerp(
              liveSkier.grabAmount,
              liveInput.jumpHeld ? 1 : 0,
              1 - Math.exp(-10 * dt),
            )
          : 0;
        if (isSnowboard && liveSkier.grabAmount > 0.45) {
          liveSkier.didGrabInAir = true;
        }

        if (Math.abs(steerInput) > 0.25 && (liveSkier.launchedFromRamp || liveSkier.airTime > 0.14)) {
          const spinDelta = steerInput * 5.6 * dt;
          liveSkier.spinAngle += spinDelta;
          liveSkier.airSpinAccum += Math.abs(spinDelta);
        } else {
          const nearestFull = Math.round(liveSkier.spinAngle / (Math.PI * 2)) * (Math.PI * 2);
          liveSkier.spinAngle = THREE.MathUtils.lerp(
            liveSkier.spinAngle,
            nearestFull,
            1 - Math.exp(-9 * dt),
          );
        }

        if (liveSkier.y <= surfaceY) {
          liveSkier.y = surfaceY;
          liveSkier.vy = 0;
          liveSkier.isAirborne = false;
          liveSkier.spinAngle = 0;
          const bigLanding = liveSkier.launchedFromRamp ? 1.25 : 0.9;
          liveSkier.landingImpact = Math.min(1.35, liveSkier.airTime * bigLanding);
          landingBurstRef.current = Math.max(landingBurstRef.current, liveSkier.landingImpact);
          if (liveSkier.launchedFromRamp) {
            liveSkier.cameraShake = Math.max(liveSkier.cameraShake, Math.min(0.68, liveSkier.airTime * 0.42));
          }
          alpineAudio.playLanding(liveSkier.landingImpact);

          const fullSpins = Math.floor((liveSkier.airSpinAccum + 0.6) / (Math.PI * 2));
          if (liveSkier.launchedFromRamp || liveSkier.airTime > 0.36) {
            if (liveSkier.launchedFromRamp) {
              flowComboRef.current = Math.min(5, flowComboRef.current + 1);
            }
            const baseRampPts = liveSkier.launchedFromRamp
              ? liveSkier.rampTier === 'big'
                ? 320
                : 220
              : 140;
            const rawPts =
              baseRampPts +
              liveSkier.airTime * 185 +
              fullSpins * 240 +
              (liveSkier.didGrabInAir ? 150 : 0);
            const pts = Math.round(rawPts * flowComboRef.current);

            let label = isSnowboard ? '雪坡腾空' : '双板腾空';
            if (fullSpins >= 2 && liveSkier.didGrabInAir) label = '720° 抓板日落绝技';
            else if (fullSpins >= 2) label = isSnowboard ? '720° 极限大回旋' : '720° 双板大回旋';
            else if (fullSpins === 1 && liveSkier.didGrabInAir) label = '360° 抓板飞跃';
            else if (fullSpins === 1) label = isSnowboard ? '360° 腾空转体' : '360° 双板转体';
            else if (liveSkier.launchedFromRamp && liveSkier.didGrabInAir) label = '飞坡抓板大跳';
            else if (liveSkier.launchedFromRamp)
              label = liveSkier.rampTier === 'big' ? '日落大飞坡腾空' : '飞坡腾空';
            else if (liveSkier.didGrabInAir) label = '日落抓板腾空';

            store.addScore(pts, label, liveSkier.airTime, false, liveSkier.launchedFromRamp ? 'cyan' : 'gold');
          }
          liveSkier.grabAmount = 0;
          liveSkier.didGrabInAir = false;
          liveSkier.launchedFromRamp = false;
          liveSkier.rampTier = 'none';
          liveSkier.airSpinAccum = 0;
        }
      } else {
        liveSkier.y = surfaceY;
        liveSkier.vy = 0;
        liveSkier.landingImpact = Math.max(0, liveSkier.landingImpact - dt * 3.8);
      }

      const speedEdgeBonus = Math.min(0.12, (liveSkier.speed / 28) * 0.12);
      const brakeHeelEdge = braking ? (isSnowboard ? -0.26 : -0.18) : 0;
      const carveScale = isSnowboard ? 0.5 + speedEdgeBonus : 0.32 + speedEdgeBonus * 0.6;
      const targetLean = liveSkier.carveAngle * carveScale + brakeHeelEdge;
      liveSkier.leanRoll = THREE.MathUtils.lerp(liveSkier.leanRoll, targetLean, 1 - Math.exp(-9.5 * dt));
      liveSkier.valleyShade = getValleyShadeFactor(liveSkier.z);

      const targetTuckVis =
        tucking && !braking ? THREE.MathUtils.smoothstep(liveSkier.speed, 14, 24.5) : 0;
      const targetBoostVis =
        liveSkier.boostTimer > 0 ? THREE.MathUtils.clamp(liveSkier.boostTimer / 0.65, 0, 1) : 0;
      liveSkier.tuckVisual = THREE.MathUtils.damp(liveSkier.tuckVisual, targetTuckVis, 7.5, dt);
      liveSkier.boostVisual = THREE.MathUtils.damp(liveSkier.boostVisual, targetBoostVis, 8.5, dt);

      let mistIntensity = 0;
      for (const c of cannons) {
        const dz = Math.abs(liveSkier.z - c.z);
        if (dz < 22) {
          const factor = 1 - dz / 22;
          mistIntensity = Math.max(mistIntensity, factor);
          if (dz < 8 && !cannonVisitedRef.current.has(c.id)) {
            cannonVisitedRef.current.add(c.id);
            store.addScore(200 * flowComboRef.current, '穿越金色雪雾');
            alpineAudio.playLandmarkChime();
          }
        }
      }
      liveSkier.inSnowMist = THREE.MathUtils.lerp(liveSkier.inSnowMist, mistIntensity, 1 - Math.exp(-5 * dt));

      // Check Christmas Gift Box Pickups (Clean lightweight pickup burst)
      const magnetActive = liveSkier.magnetTimer > 0;
      const riderCenterY = liveSkier.y + 0.95;
      for (let i = 0; i < slopeGifts.length; i++) {
        const g = slopeGifts[i];
        if (liveSkier.collectedGiftIds.has(g.id)) continue;
        const dz = Math.abs(liveSkier.z - g.z);
        if (dz > (magnetActive ? 14.5 : 4.2)) continue;

        const dx = liveSkier.x - g.x;
        const dy = riderCenterY - g.y;
        const dist = Math.hypot(dx, dy, liveSkier.z - g.z);
        const pickupRadius = magnetActive ? 10.5 : g.kind === 'aerial' ? 3.2 : 2.55;

        if (dist <= pickupRadius) {
          liveSkier.collectedGiftIds.add(g.id);
          carveTimerRef.current = 0;

          const burstColors: Record<GiftKind, string> = {
            regular: '#f5cf86',
            aerial: '#ffe2a6',
            boost: '#7dd3fc',
            magnet: '#c4b5fd',
            shield: '#6ee7b7',
          };
          liveSkier.giftBurstEvent = {
            seq: liveSkier.giftBurstEvent.seq + 1,
            x: g.x,
            y: g.y,
            z: g.z,
            color: burstColors[g.kind],
          };

          let label = '圣诞雪道礼包';
          if (g.kind === 'aerial') {
            label = '空中飞跃礼包';
            flowComboRef.current = Math.min(5, flowComboRef.current + 1);
          } else if (g.kind === 'boost') {
            liveSkier.boostTimer = Math.max(liveSkier.boostTimer, 4.5);
            label = '极速冲刺礼包 · 加速 4.5s';
          } else if (g.kind === 'magnet') {
            liveSkier.magnetTimer = Math.max(liveSkier.magnetTimer, 7.0);
            label = '礼包磁铁 · 自动吸取 7s';
          } else if (g.kind === 'shield') {
            liveSkier.hasShield = true;
            label = '避撞护盾 · 抵消下次碰撞';
          }

          store.collectGift(g.points * flowComboRef.current, label, g.kind);
          alpineAudio.playGiftPickup(g.kind !== 'regular');
        }
      }

      const checkPersonInteraction = (
        id: string,
        px: number,
        py: number,
        pz: number,
        isPedestrian: boolean,
      ) => {
        const dz = liveSkier.z - pz;
        if (Math.abs(dz) > 3.6) return;

        const dx = liveSkier.x - px;
        const horizDist = Math.hypot(dx, dz);
        const heightAbove = liveSkier.y - py;

        if (liveSkier.isAirborne && heightAbove > 1.72 && horizDist < 3.4) {
          if (!overtakenRef.current.has(id)) {
            overtakenRef.current.add(id);
            flowComboRef.current = Math.min(5, flowComboRef.current + 1);
            store.addScore(
              250 * flowComboRef.current,
              isPedestrian ? '飞跃雪道行人' : '飞跃同道雪友',
              0,
              true,
              'cyan',
            );
            alpineAudio.playLandmarkChime();
          }
          return;
        }

        if (horizDist < 1.38 && heightAbove < 1.72) {
          if (liveSkier.invulnerableTimer <= 0) {
            liveSkier.invulnerableTimer = 1.25;
            overtakenRef.current.add(id);
            const pushDir = dx >= 0 ? 1 : -1;

            if (liveSkier.hasShield) {
              liveSkier.hasShield = false;
              liveSkier.pushVx = pushDir * 4.2;
              liveSkier.cameraShake = Math.max(liveSkier.cameraShake, 0.25);
              store.absorbShieldHit('护盾抵消碰撞 · 连击保留');
              alpineAudio.playShieldBlock();
            } else {
              liveSkier.pushVx = pushDir * 6.8;
              liveSkier.heading = THREE.MathUtils.clamp(
                liveSkier.heading - pushDir * 0.2,
                naturalHeading - 0.85,
                naturalHeading + 0.85,
              );
              liveSkier.speed = Math.max(6.8, liveSkier.speed * 0.62);
              liveSkier.stumbleTimer = 0.55;
              liveSkier.hurtFlash = 1.0;
              liveSkier.cameraShake = 0.55;
              flowComboRef.current = 1;
              store.collideWithPerson(200, isPedestrian ? '撞到雪道行人' : '撞到同道雪友');
              alpineAudio.playCollision();
            }
          }
          return;
        }

        if (horizDist >= 1.65 && horizDist < 5.6 && Math.abs(dz) < 3.0 && !overtakenRef.current.has(id)) {
          overtakenRef.current.add(id);
          flowComboRef.current = Math.min(5, flowComboRef.current + 1);
          store.addScore(
            150 * flowComboRef.current,
            isPedestrian ? '丝滑绕行行人' : '丝滑超车',
            0,
            true,
            'gold',
          );
          alpineAudio.playLandmarkChime();
        }
      };

      for (const r of fellowRiders) {
        const rz = riderZ(r, liveSkier.runTime);
        if (Math.abs(liveSkier.z - rz) > 3.8) continue;
        const rx = riderX(r, liveSkier.runTime, rz);
        const ry = getTerrainHeight(rx, rz);
        checkPersonInteraction(r.id, rx, ry, rz, false);
      }

      for (const p of slopePedestrians) {
        if (Math.abs(liveSkier.z - p.z) > 3.8) continue;
        const pos = pedestrianPos(p, liveSkier.runTime);
        const py = getTerrainHeight(pos.x, pos.z);
        checkPersonInteraction(p.id, pos.x, py, pos.z, true);
      }

      const distM = Math.max(0, -liveSkier.z);
      for (const lm of MONT_BLANC_LANDMARKS) {
        if (lm.distanceZ > 0 && lm.distanceZ < COURSE_LENGTH && distM >= lm.distanceZ) {
          if (!store.visitedLandmarks[lm.id]) {
            store.triggerLandmark(lm);
            alpineAudio.playLandmarkChime();
          }
        }
      }

      if (distM >= COURSE_LENGTH) {
        liveSkier.speed = 0;
        store.finishDescent();
        alpineAudio.playFinishCelebration(store.soundEnabled);
      }

      telemetryAccumRef.current += dt;
      if (telemetryAccumRef.current >= 0.07) {
        telemetryAccumRef.current = 0;
        store.updateTelemetry({
          altitudeM: getRealAltitudeMeters(liveSkier.z),
          distanceM: Math.min(COURSE_LENGTH, Math.round(distM)),
          speedKmh: Math.round(liveSkier.speed * 3.6),
          windKmh: Math.round(10 + liveSkier.speed * 1.15),
          headingDeg: Math.round(((liveSkier.heading * 180) / Math.PI + 360) % 360),
          elapsedSec: liveSkier.runTime,
          isAirborne: liveSkier.isAirborne,
          isCarving: Math.abs(liveSkier.carveAngle) > 0.28,
          isBraking: braking,
          isTucking: tucking,
          flowCombo: flowComboRef.current,
          boostTimer: liveSkier.boostTimer,
          magnetTimer: liveSkier.magnetTimer,
          hasShield: liveSkier.hasShield,
        });
      }

      // Update Web Audio snow carving & wind soundscape (including acceleration surge)
      alpineAudio.update(
        liveSkier.speed,
        Math.abs(liveSkier.carveAngle),
        liveSkier.isAirborne,
        braking,
        store.soundEnabled,
        Math.max(liveSkier.tuckVisual * 0.55, liveSkier.boostVisual),
      );
    } else {
      // Intro / Paused / Finished: idle gently at current spot & keep audio quiet
      if (isIntro) {
        liveSkier.carveAngle = Math.sin(t * 0.85) * 0.08;
        liveSkier.leanRoll = Math.sin(t * 0.85) * 0.035;
      }
      liveSkier.carveRate = 0;
      liveSkier.tuckVisual = THREE.MathUtils.damp(liveSkier.tuckVisual, 0, 8, dt);
      liveSkier.boostVisual = THREE.MathUtils.damp(liveSkier.boostVisual, 0, 8, dt);
      alpineAudio.update(0, 0, false, false, false);
    }

    // Apply transform to hero rider group (straightened board/skis, symmetric carve, heelside/hockey-stop brake, air pitch & snow chatter)
    if (groupRef.current) {
      const targetBoardYaw =
        !isPlaying || liveSkier.isAirborne
          ? 0
          : liveSkier.isBraking
            ? isSnowboard
              ? -1.04
              : -0.44
            : !isSnowboard
              ? 0
              : liveSkier.isTucking || liveSkier.boostTimer > 0
                ? liveSkier.carveAngle * 0.055
                : liveSkier.carveAngle * 0.115;
      const previewYaw = isSnowboard ? -0.61 : -0.27;
      if (store.phase !== 'paused') {
        liveSkier.boardYaw = THREE.MathUtils.damp(
          liveSkier.boardYaw, isIntro ? previewYaw : targetBoardYaw, liveSkier.isBraking ? 11 : 12, dt,
        );
      }
      const yaw = liveSkier.heading + liveSkier.boardYaw + (liveSkier.isAirborne ? liveSkier.spinAngle : 0);
      const wobble =
        liveSkier.stumbleTimer > 0
          ? Math.sin(t * 32) * Math.min(1, liveSkier.stumbleTimer * 1.4) * 0.34
          : 0;
      const speedNorm = Math.min(1.25, liveSkier.speed / 24);
      const accelEnergy = Math.max(liveSkier.tuckVisual * 0.7, liveSkier.boostVisual);
      const groundChatter =
        isPlaying && !liveSkier.isAirborne
          ? (Math.sin(t * 44) * 0.0065 + Math.cos(t * 71) * 0.0045) *
            speedNorm *
            (0.5 + accelEnergy * 0.85 + Math.abs(liveSkier.carveAngle) * 0.35)
          : 0;
      const edge = liveSkier.leanRoll + wobble + groundChatter * 0.65;
      const { x, y, z } = liveSkier;

      const targetAirPitch = liveSkier.isAirborne
        ? THREE.MathUtils.clamp(liveSkier.vy * 0.025, -0.22, 0.28)
        : -0.016 * liveSkier.tuckVisual - 0.022 * liveSkier.boostVisual + groundChatter;
      airPitchRef.current = THREE.MathUtils.damp(
        airPitchRef.current,
        targetAirPitch,
        liveSkier.isAirborne ? 7 : 14,
        dt,
      );

      getTerrainNormal(x, z, _norm);
      if (liveSkier.onRamp) {
        const rSample = sampleRampSurface(x, z);
        if (rSample) {
          const sinP = Math.sin(rSample.slopePitch);
          const fx = -Math.sin(rSample.ramp.yaw);
          const fz = -Math.cos(rSample.ramp.yaw);
          _norm.x -= fx * sinP;
          _norm.z -= fz * sinP;
          _norm.normalize();
        }
      }

      const edgeBite = liveSkier.isAirborne
        ? 0
        : Math.min(0.022, Math.abs(edge) * 0.026 + (liveSkier.isBraking ? 0.01 : 0));
      groupRef.current.position.set(x, y + 0.01 + Math.abs(Math.sin(edge)) * 0.132 - edgeBite, z);
      alignToSlope(groupRef.current, _norm, yaw, edge, airPitchRef.current);
      groupRef.current.updateMatrixWorld();
    }

    // --- Update Board-Local Acceleration Sheen & Dual Tail Slipstream Ribbons ---
    const slipActive = isPlaying && (liveSkier.tuckVisual > 0.01 || liveSkier.boostVisual > 0.01);
    if (lighting.isSunsetMode) {
      _tmpSprayCol.copy(_sunlitSpray).lerp(_valleySpray, liveSkier.valleyShade * 0.82);
    } else if (lighting.id === 'aurora') {
      _tmpSprayCol.copy(_nightSpray);
    } else {
      _tmpSprayCol.copy(_daySpray);
    }
    if (boardSheenRef.current) {
      boardSheenRef.current.visible = slipActive && isSnowboard;
      boardSheenMat.uniforms.uTime.value = t;
      boardSheenMat.uniforms.uTuck.value = liveSkier.tuckVisual;
      boardSheenMat.uniforms.uBoost.value = liveSkier.boostVisual;
      boardSheenMat.uniforms.uMistColor.value.copy(_tmpSprayCol);
    }

    if (slipstreamRef.current && groupRef.current) {
      slipstreamMat.uniforms.uTime.value = t;
      slipstreamMat.uniforms.uTuck.value = liveSkier.tuckVisual;
      slipstreamMat.uniforms.uBoost.value = liveSkier.boostVisual;
      slipstreamMat.uniforms.uMistColor.value.copy(_tmpSprayCol);

      if (slipActive) {
        _tailLeftWorld.set(-0.145, 0.045, 0.72).applyMatrix4(groupRef.current.matrixWorld);
        _tailRightWorld.set(0.145, 0.045, 0.72).applyMatrix4(groupRef.current.matrixWorld);

        slipstreamState.accum += dt;
        const stepInterval = 0.014;
        if (slipstreamState.leftPts.length === 0) {
          for (let i = 0; i <= SLIPSTREAM_SEGS; i++) {
            slipstreamState.leftPts.push(_tailLeftWorld.clone());
            slipstreamState.rightPts.push(_tailRightWorld.clone());
          }
        } else {
          // Always pin newest vertex directly to the moving snowboard tail edges
          slipstreamState.leftPts[slipstreamState.leftPts.length - 1].copy(_tailLeftWorld);
          slipstreamState.rightPts[slipstreamState.rightPts.length - 1].copy(_tailRightWorld);
          while (slipstreamState.accum >= stepInterval) {
            slipstreamState.accum -= stepInterval;
            slipstreamState.leftPts.shift();
            slipstreamState.leftPts.push(_tailLeftWorld.clone());
            slipstreamState.rightPts.shift();
            slipstreamState.rightPts.push(_tailRightWorld.clone());
          }
        }

        const halfW = THREE.MathUtils.lerp(0.032, 0.056, liveSkier.boostVisual);
        const ptsPerRibbon = SLIPSTREAM_SEGS + 1;
        const rx = Math.cos(liveSkier.heading);
        const rz = -Math.sin(liveSkier.heading);

        for (let side = 0; side < 2; side++) {
          const pts = side === 0 ? slipstreamState.leftPts : slipstreamState.rightPts;
          const baseVert = side * ptsPerRibbon * 2;
          for (let i = 0; i < ptsPerRibbon; i++) {
            const p = pts[i];
            const taper = (i / SLIPSTREAM_SEGS) * halfW;
            const idx = (baseVert + i * 2) * 3;
            slipstreamState.positions[idx] = p.x - rx * taper;
            slipstreamState.positions[idx + 1] = p.y;
            slipstreamState.positions[idx + 2] = p.z - rz * taper;
            slipstreamState.positions[idx + 3] = p.x + rx * taper;
            slipstreamState.positions[idx + 4] = p.y;
            slipstreamState.positions[idx + 5] = p.z + rz * taper;
          }
        }
        slipstreamState.geo.setDrawRange(0, SLIPSTREAM_SEGS * 6 * 2);
        (slipstreamState.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      } else if (slipstreamState.leftPts.length > 0) {
        slipstreamState.leftPts.length = 0;
        slipstreamState.rightPts.length = 0;
        slipstreamState.geo.setDrawRange(0, 0);
      }
    }

    // --- Update Carved Snowboard / Dual-Ski Groove Track (Sharp Carve Line + Clean Jump Breaks) ---
    trackMat.uniforms.uDualSki.value = isSnowboard ? 0.0 : 1.0;
    if (lighting.isSunsetMode) {
      trackMat.uniforms.uGrooveColor.value
        .copy(_trackGrooveSunlit)
        .lerp(_trackGrooveValley, liveSkier.valleyShade * 0.85);
      trackMat.uniforms.uRimColor.value
        .copy(_trackRimSunlit)
        .lerp(_trackRimValley, liveSkier.valleyShade * 0.85);
    } else if (lighting.id === 'aurora') {
      trackMat.uniforms.uGrooveColor.value.copy(_trackGrooveNight);
      trackMat.uniforms.uRimColor.value.copy(_trackRimNight);
    } else {
      trackMat.uniforms.uGrooveColor.value.copy(_trackGrooveDay);
      trackMat.uniforms.uRimColor.value.copy(_trackRimDay);
    }

    if (isPlaying) {
      if (liveSkier.isAirborne) {
        if (!trackState.wasAirborne && trackState.points.length > 0) {
          // Cap takeoff with an alpha=0 sentinel so no floating strip bridges across the jump
          const last = trackState.points[trackState.points.length - 1];
          trackState.points.push({ ...last, alpha: 0 });
          if (trackState.points.length > TRACK_MAX_SEGS + 1) trackState.points.shift();
          trackState.wasAirborne = true;
        }
      } else {
        const distSinceTrack = Math.hypot(
          liveSkier.x - trackState.lastX,
          liveSkier.z - trackState.lastZ,
        );
        if (trackState.wasAirborne || distSinceTrack > 0.42) {
          trackState.lastX = liveSkier.x;
          trackState.lastZ = liveSkier.z;

          const rightX = Math.cos(liveSkier.heading);
          const rightZ = -Math.sin(liveSkier.heading);
          const absCarve = Math.abs(liveSkier.carveAngle);
          // Snowboard: flat base (~0.185) / deep carve (~0.105) / brake (~0.56); Dual skis: twin tracks (~0.285) / hockey stop (~0.54)
          const hw = liveSkier.isBraking
            ? isSnowboard
              ? 0.56
              : 0.54
            : isSnowboard
              ? THREE.MathUtils.lerp(0.185, 0.105, Math.min(1, absCarve * 1.15))
              : 0.285;
          const edgeShift = liveSkier.isBraking || !isSnowboard ? 0 : -liveSkier.carveAngle * 0.055;
          const cx = liveSkier.x + rightX * edgeShift;
          const cz = liveSkier.z + rightZ * edgeShift;
          const lx = cx - rightX * hw;
          const lz = cz - rightZ * hw;
          const rx = cx + rightX * hw;
          const rz = cz + rightZ * hw;
          const ly = getTerrainHeight(lx, lz) + 0.042;
          const ry = getTerrainHeight(rx, rz) + 0.042;
          const scrape = liveSkier.isBraking ? 1 : 0;
          const edgeBias = liveSkier.isBraking ? -0.55 : liveSkier.carveAngle;
          const alpha = liveSkier.isBraking ? 0.96 : 0.62 + absCarve * 0.36;

          if (trackState.wasAirborne) {
            // Landing sentinel with alpha=0 completes the invisible bridge gap cleanly
            trackState.points.push({ lx, ly, lz, rx, ry, rz, alpha: 0, edgeBias, scrape });
            if (trackState.points.length > TRACK_MAX_SEGS + 1) trackState.points.shift();
            trackState.wasAirborne = false;
          }

          trackState.points.push({ lx, ly, lz, rx, ry, rz, alpha, edgeBias, scrape });
          if (trackState.points.length > TRACK_MAX_SEGS + 1) {
            trackState.points.shift();
          }

          const len = trackState.points.length;
          const denom = Math.max(1, len - 1);
          for (let i = 0; i < len; i++) {
            const p = trackState.points[i];
            const idx = i * 6;
            trackState.positions[idx] = p.lx;
            trackState.positions[idx + 1] = p.ly;
            trackState.positions[idx + 2] = p.lz;
            trackState.positions[idx + 3] = p.rx;
            trackState.positions[idx + 4] = p.ry;
            trackState.positions[idx + 5] = p.rz;

            const uvIdx = i * 4;
            const ageV = i / denom;
            trackState.uvs[uvIdx] = 0;
            trackState.uvs[uvIdx + 1] = ageV;
            trackState.uvs[uvIdx + 2] = 1;
            trackState.uvs[uvIdx + 3] = ageV;

            const mIdx = i * 6;
            trackState.metas[mIdx] = p.alpha;
            trackState.metas[mIdx + 1] = p.edgeBias;
            trackState.metas[mIdx + 2] = p.scrape;
            trackState.metas[mIdx + 3] = p.alpha;
            trackState.metas[mIdx + 4] = p.edgeBias;
            trackState.metas[mIdx + 5] = p.scrape;
          }
          const segs = Math.max(0, len - 1);
          trackState.geo.setDrawRange(0, segs * 6);
          (trackState.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          (trackState.geo.attributes.uv as THREE.BufferAttribute).needsUpdate = true;
          (trackState.geo.attributes.aTrackMeta as THREE.BufferAttribute).needsUpdate = true;
        }
      }
    }

    // --- Update Realistic Two-Layer Powder Rooster Tail, Landing Burst & High-Speed Snow Jet ---
    if (sprayRef.current) {
      if (lighting.isSunsetMode) {
        _tmpSprayCol.copy(_sunlitSpray).lerp(_valleySpray, liveSkier.valleyShade * 0.82);
      } else if (lighting.id === 'aurora') {
        _tmpSprayCol.copy(_nightSpray);
      } else {
        _tmpSprayCol.copy(_daySpray);
      }
      sprayMat.uniforms.uColor.value.copy(_tmpSprayCol);
      sprayMat.uniforms.uBoostMix.value = liveSkier.boostVisual;
      sprayMat.uniforms.uPointScale.value = state.gl.getDrawingBufferSize(_viewport).y * 0.5;

      const spawnParticle = (
        px: number,
        py: number,
        pz: number,
        vx: number,
        vy: number,
        vz: number,
        maxL: number,
        size: number,
        kind: number,
      ) => {
        const idx = sprayState.cursor++ % SPRAY_COUNT;
        const i3 = idx * 3;
        sprayState.pos[i3] = px;
        sprayState.pos[i3 + 1] = py;
        sprayState.pos[i3 + 2] = pz;
        sprayState.vel[i3] = vx;
        sprayState.vel[i3 + 1] = vy;
        sprayState.vel[i3 + 2] = vz;
        sprayState.maxLife[idx] = maxL;
        sprayState.life[idx] = maxL;
        sprayState.ages[idx] = 0;
        sprayState.sizes[idx] = size;
        sprayState.kinds[idx] = kind;
      };

      const yaw = liveSkier.heading + liveSkier.boardYaw;
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);
      const absCarve = Math.abs(liveSkier.carveAngle);
      const speedNorm = Math.min(1.25, liveSkier.speed / 18);

      // 1) Landing radial powder burst on touchdown
      if (isPlaying && !liveSkier.isAirborne && landingBurstRef.current > 0.05) {
        const burstPower = landingBurstRef.current;
        const burstCount = Math.round(24 + burstPower * 34);
        for (let b = 0; b < burstCount; b++) {
          const ang = (b / burstCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
          const r = 0.14 + Math.random() * 0.55;
          const dx = Math.cos(ang) * r;
          const dz = Math.sin(ang) * r;
          const outSpeed = (1.6 + Math.random() * 3.2) * (0.7 + burstPower * 0.65);
          const isCrystal = Math.random() < 0.45;
          spawnParticle(
            liveSkier.x + dx,
            liveSkier.y + 0.05 - (dx * _norm.x + dz * _norm.z) / _norm.y,
            liveSkier.z + dz,
            liveSkier.vx * 0.25 + Math.cos(ang) * outSpeed,
            0.9 + Math.random() * (1.8 + burstPower * 1.4),
            liveSkier.vz * 0.25 + Math.sin(ang) * outSpeed,
            isCrystal ? 0.24 + Math.random() * 0.2 : 0.36 + Math.random() * 0.3,
            isCrystal ? 0.015 + Math.random() * 0.032 : 0.32 + Math.random() * 0.36,
            isCrystal ? 1 : 0,
          );
        }
        landingBurstRef.current = 0;
      }

      // 2) Continuous riding snow spray (straight mist / centrifugal carve rooster tail / braking snow wall)
      if (isPlaying && !liveSkier.isAirborne && liveSkier.speed > 2.0) {
        const pressure = liveSkier.isBraking ? 1.0 : Math.max(absCarve, liveSkier.landingImpact * 0.7);
        const emit = Math.round(dt * speedNorm * (185 + pressure * 540));

        for (let e = 0; e < emit; e++) {
          const isCrystal = Math.random() < (liveSkier.isBraking ? 0.52 : 0.58);
          let localX: number;
          let localZ: number;
          let sideKick: number;
          let upBoost: number;

          if (liveSkier.isBraking) {
            // Wide snow curtain sheared across the entire length of the sideways heel edge
            localZ = (Math.random() - 0.5) * 1.48;
            localX = -0.14 + (Math.random() - 0.5) * 0.14;
            sideKick = -(1.4 + Math.random() * 3.1);
            upBoost = 0.85 + Math.random() * 2.55;
          } else if (absCarve > 0.14) {
            // Directional centrifugal rooster tail erupting outward from the active biting edge
            const carveSign = Math.sign(liveSkier.carveAngle);
            localZ = -0.12 + Math.random() * 0.94;
            localX = -carveSign * 0.13 + (Math.random() - 0.5) * 0.1;
            sideKick = carveSign * (1.25 + absCarve * (2.4 + Math.random() * 2.8)) + (Math.random() - 0.5) * 0.8;
            upBoost = 0.55 + Math.random() * (1.35 + absCarve * 2.25);
          } else {
            // Straight flat-base glide: symmetric low snow mist off the tail edges
            localZ = 0.35 + Math.random() * 0.52;
            localX = (Math.random() - 0.5) * 0.32;
            sideKick = Math.sign(localX) * (0.25 + Math.random() * 0.65);
            upBoost = 0.25 + Math.random() * 0.85;
          }

          const dx = sinY * localZ + cosY * localX;
          const dz = cosY * localZ - sinY * localX;
          const carry = isCrystal ? 0.28 + Math.random() * 0.36 : 0.16 + Math.random() * 0.26;
          const vx = liveSkier.vx * carry + cosY * sideKick;
          const vz = liveSkier.vz * carry - sinY * sideKick;
          const vy = upBoost - (vx * _norm.x + vz * _norm.z) / _norm.y;

          spawnParticle(
            liveSkier.x + dx,
            liveSkier.y + 0.045 - (dx * _norm.x + dz * _norm.z) / _norm.y,
            liveSkier.z + dz,
            vx,
            vy,
            vz,
            isCrystal ? 0.18 + Math.random() * 0.2 : 0.28 + Math.random() * 0.32,
            isCrystal
              ? 0.011 + Math.random() * 0.028
              : 0.24 + Math.random() * (0.3 + pressure * 0.32),
            isCrystal ? 1 : 0,
          );
        }

        // 3) Dedicated high-speed acceleration snow-jet streaming straight back off the tail!
        const accelStrength = Math.max(liveSkier.tuckVisual * 0.72, liveSkier.boostVisual);
        if (accelStrength > 0.08 && !liveSkier.isBraking) {
          const jetCount = Math.round(dt * accelStrength * (liveSkier.boostVisual > 0.1 ? 320 : 190));
          for (let j = 0; j < jetCount; j++) {
            const edgePick = Math.random() < 0.5 ? -1 : 1;
            const localX = edgePick * (0.11 + Math.random() * 0.06);
            const localZ = 0.52 + Math.random() * 0.36;
            const dx = sinY * localZ + cosY * localX;
            const dz = cosY * localZ - sinY * localX;
            const backKick = 3.2 + accelStrength * 4.5 + Math.random() * 2.4;
            const vx = liveSkier.vx * 0.15 + sinY * backKick + cosY * (edgePick * (0.35 + Math.random() * 0.55));
            const vz = liveSkier.vz * 0.15 + cosY * backKick - sinY * (edgePick * (0.35 + Math.random() * 0.55));
            const vy = 0.18 + Math.random() * (0.55 + accelStrength * 0.5) - (vx * _norm.x + vz * _norm.z) / _norm.y;

            spawnParticle(
              liveSkier.x + dx,
              liveSkier.y + 0.04 - (dx * _norm.x + dz * _norm.z) / _norm.y,
              liveSkier.z + dz,
              vx,
              vy,
              vz,
              0.14 + Math.random() * 0.12,
              Math.random() < 0.65 ? 0.014 + Math.random() * 0.03 : 0.16 + Math.random() * 0.18,
              2,
            );
          }
        }
      }

      // Advance particles with realistic layer-specific air drag & gravity
      const mistDrag = Math.exp(-4.4 * dt);
      const crystalDrag = Math.exp(-1.05 * dt);
      const jetDrag = Math.exp(-2.4 * dt);

      for (let i = 0; i < SPRAY_COUNT; i++) {
        if (sprayState.life[i] > 0) {
          sprayState.life[i] -= dt;
          const i3 = i * 3;
          const kind = sprayState.kinds[i];
          const drag = kind < 0.5 ? mistDrag : kind < 1.5 ? crystalDrag : jetDrag;
          const grav = kind < 0.5 ? 2.6 : kind < 1.5 ? 9.81 : 4.2;

          sprayState.vel[i3] *= drag;
          sprayState.vel[i3 + 2] *= drag;
          sprayState.vel[i3 + 1] = sprayState.vel[i3 + 1] * (kind < 0.5 ? Math.exp(-2.2 * dt) : 1) - grav * dt;

          sprayState.pos[i3] += sprayState.vel[i3] * dt;
          sprayState.pos[i3 + 1] += sprayState.vel[i3 + 1] * dt;
          sprayState.pos[i3 + 2] += sprayState.vel[i3 + 2] * dt;

          if (sprayState.life[i] <= 0) {
            sprayState.pos[i3 + 1] = -9999;
            sprayState.ages[i] = -1;
          } else {
            sprayState.ages[i] = 1 - sprayState.life[i] / sprayState.maxLife[i];
          }
        }
      }
      (sprayState.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (sprayState.geo.attributes.aAge as THREE.BufferAttribute).needsUpdate = true;
      (sprayState.geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
      (sprayState.geo.attributes.aKind as THREE.BufferAttribute).needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Selected rider and board-local acceleration sheen */}
      <group ref={groupRef} visible={phase !== 'aerial'}>
        <SkierCharacter />
        <mesh
          ref={boardSheenRef}
          geometry={boardSheenGeo}
          material={boardSheenMat}
          position={[0, 0.022, 0.34]}
          visible={false}
          frustumCulled={false}
        />
      </group>

      {/* Dual Board-Edge Aerodynamic Slipstream Ribbons */}
      <mesh
        ref={slipstreamRef}
        geometry={slipstreamState.geo}
        material={slipstreamMat}
        frustumCulled={false}
      />

      {/* Carved Snowboard Groove Ribbon (Soft-Edged Recessed Groove + Snow Rim) */}
      <mesh ref={trackMeshRef} geometry={trackState.geo} material={trackMat} frustumCulled={false} />

      {/* Backlit Golden-Pink Powder Snow Rooster Tail & Acceleration Snow Jet */}
      <points ref={sprayRef} geometry={sprayState.geo} material={sprayMat} frustumCulled={false} />
    </group>
  );
}
