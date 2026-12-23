import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { alignToSlope } from './rider/rig';
import { SkierCharacter } from './SkierCharacter';
import {
  getCourseCenterX,
  getCourseTangentX,
  getFellowRiders,
  riderX,
  riderZ,
  getPisteHalfWidth,
  getSnowCannons,
  getTerrainHeight,
  getTerrainNormal,
  getValleyShadeFactor,
  getRealAltitudeMeters,
} from '../terrain';
import { COURSE_LENGTH, LIGHTING_PRESETS, MONT_BLANC_LANDMARKS } from '../types';
import { liveInput, liveSkier, useMontBlancStore } from '../store';
import { createPowderPuffTexture } from '../shaders/snowEffectsShader';
import { alpineAudio } from '../audio/AlpineAudio';
import { transitionRuntime } from '../../store/useAppModeStore';

const TRACK_MAX_SEGS = 240;
const SPRAY_COUNT = 320;

const _norm = new THREE.Vector3();
const _viewport = new THREE.Vector2();
const _sunlitSpray = new THREE.Color('#ffece2'); // Clean backlit warm-white peach sunset snow spray!
const _valleySpray = new THREE.Color('#c8d4f5'); // Cool lavender-white twilight spray in Act 3!
const _daySpray = new THREE.Color('#ffffff');
const _nightSpray = new THREE.Color('#a8c8f5');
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
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TRACK_FRAG = /* glsl */ `
  uniform vec3 uGrooveColor;
  uniform vec3 uRimColor;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    float across = abs(vUv.x - 0.5) * 2.0; // 0 center -> 1 outer edge
    float edgeMask = 1.0 - smoothstep(0.68, 1.0, across);
    float centerGroove = 1.0 - smoothstep(0.0, 0.58, across);
    float snowRim = smoothstep(0.42, 0.72, across) * (1.0 - smoothstep(0.76, 1.0, across));
    float tailFade = smoothstep(0.0, 0.28, vUv.y);
    vec3 col = mix(uGrooveColor, uRimColor, snowRim * 0.72);
    float alpha = (centerGroove * 0.78 + snowRim * 0.42) * edgeMask * tailFade * uOpacity;
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

const SPRAY_VERT = /* glsl */ `
  attribute float aAge;
  attribute float aSize;
  uniform float uPointScale;
  varying float vAge;
  varying float vGrain;

  void main() {
    vAge = aAge;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    vGrain = 1. - step(.1,aSize);
    float puff = mix(.64 + 1.1*aAge,1.,vGrain);
    gl_PointSize = clamp(aSize * puff * (uPointScale / max(0.6, -mvPos.z)), 1.0, 92.0);
  }
`;

const SPRAY_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAge;
  varying float vGrain;

  void main() {
    if (vAge < 0.0) discard;
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float env = (1.0 - smoothstep(0.17, 1.0, vAge)) * mix(.51,1.42,vGrain);
    float alpha = tex.a * env * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uColor * tex.rgb * (1. + .64 * vGrain), alpha);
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

  const telemetryAccumRef = useRef(0);
  const flowComboRef = useRef(1);
  const carveTimerRef = useRef(0);
  const lastCarveDirRef = useRef(0);
  const overtakenRef = useRef<Set<string>>(new Set());
  const cannonVisitedRef = useRef<Set<string>>(new Set());

  const cannons = useMemo(() => getSnowCannons(), []);
  const fellowRiders = useMemo(() => getFellowRiders(), []);
  const puffTex = useMemo(() => createPowderPuffTexture(), []);

  // --- Carved Single Snowboard Ribbon Track (Soft-Edged Recessed Groove + Pushed Snow Rim) ---
  const trackState = useMemo(() => {
    const vertCount = (TRACK_MAX_SEGS + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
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
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);
    return {
      geo,
      positions,
      uvs,
      points: [] as { x: number; y: number; z: number; nx: number; nz: number; hw: number }[],
      lastZ: 0,
    };
  }, []);

  const trackMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uGrooveColor: { value: _trackGrooveSunlit.clone() },
          uRimColor: { value: _trackRimSunlit.clone() },
          uOpacity: { value: 0.42 },
        },
        vertexShader: TRACK_VERT,
        fragmentShader: TRACK_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    [],
  );

  // --- Backlit Golden-Pink Powder Rooster Tail Spray (Smooth Lifecycle Puff & Fade) ---
  const sprayState = useMemo(() => {
    const pos = new Float32Array(SPRAY_COUNT * 3);
    const vel = new Float32Array(SPRAY_COUNT * 3);
    const life = new Float32Array(SPRAY_COUNT);
    const maxLife = new Float32Array(SPRAY_COUNT);
    const ages = new Float32Array(SPRAY_COUNT);
    const sizes = new Float32Array(SPRAY_COUNT);
    for (let i = 0; i < SPRAY_COUNT; i++) {
      pos[i * 3 + 1] = -9999;
      life[i] = 0;
      maxLife[i] = 0.65;
      ages[i] = -1;
      sizes[i] = 1.1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aAge', new THREE.BufferAttribute(ages, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    return { geo, pos, vel, life, maxLife, ages, sizes, cursor: 0 };
  }, []);

  const sprayMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: puffTex },
          uColor: { value: _sunlitSpray.clone() },
          uOpacity: { value: 0.72 },
          uPointScale: { value: 420 },
        },
        vertexShader: SPRAY_VERT,
        fragmentShader: SPRAY_FRAG,
        transparent: true,
        depthWrite: false,
      }),
    [puffTex],
  );

  useEffect(
    () => () => {
      trackState.geo.dispose();
      trackMat.dispose();
      sprayState.geo.dispose();
      sprayMat.dispose();
      puffTex.dispose();
    },
    [trackState, trackMat, sprayState, sprayMat, puffTex],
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
    liveSkier.grabAmount = 0;
    liveSkier.inSnowMist = 0;
    liveSkier.valleyShade = 0;

    liveSkier.runTime = 0;
    liveSkier.boardYaw = -0.64;
    telemetryAccumRef.current = 0;
    flowComboRef.current = 1;
    carveTimerRef.current = 0;
    lastCarveDirRef.current = 0;
    overtakenRef.current.clear();
    cannonVisitedRef.current.clear();

    trackState.points.length = 0;
    trackState.lastZ = startZ;
    trackState.geo.setDrawRange(0, 0);

    for (let i = 0; i < SPRAY_COUNT; i++) {
      sprayState.life[i] = 0;
      sprayState.ages[i] = -1;
      sprayState.pos[i * 3 + 1] = -9999;
    }
    (sprayState.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (sprayState.geo.attributes.aAge as THREE.BufferAttribute).needsUpdate = true;
  }, [runId, trackState, sprayState]);

  useFrame((state, rawDt) => {
    if (transitionRuntime.activeScene !== 'ski') return;

    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    const store = useMontBlancStore.getState();
    const isPlaying = store.phase === 'playing';
    const isIntro = store.phase === 'intro';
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
      const targetCarve = steerInput;
      liveSkier.carveAngle = THREE.MathUtils.lerp(
        liveSkier.carveAngle,
        targetCarve,
        1 - Math.exp(-9.5 * dt),
      );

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

      // Compute downhill gravity + effortless resort cruising speed (feel joyful & fast: ~45–88 km/h!)
      const courseTan = getCourseTangentX(liveSkier.z);
      const naturalHeading = Math.atan2(-courseTan, 1);

      const turnRate = liveSkier.isAirborne ? 0.6 : braking ? 2.4 : 1.78;
      liveSkier.heading += liveSkier.carveAngle * turnRate * dt;
      // Gently pull heading back toward natural mountain fall-line so S-curves feel silky & effortless
      const headingDiff = naturalHeading - liveSkier.heading;
      liveSkier.heading += headingDiff * (0.95 * dt);
      liveSkier.heading = THREE.MathUtils.clamp(liveSkier.heading, naturalHeading - 0.88, naturalHeading + 0.88);

      // Speed physics
      const targetCruise = tucking ? 26.5 : braking ? 8.5 : 19.8;
      const carveDrag = Math.abs(liveSkier.carveAngle) * 2.2;
      const targetSpeed = Math.max(6.5, targetCruise - carveDrag);
      const accelLambda = braking ? 4.2 : tucking ? 2.1 : 1.6;
      liveSkier.speed = THREE.MathUtils.lerp(
        liveSkier.speed,
        targetSpeed,
        1 - Math.exp(-accelLambda * dt),
      );

      liveSkier.vx = -Math.sin(liveSkier.heading) * liveSkier.speed;
      liveSkier.vz = -Math.cos(liveSkier.heading) * liveSkier.speed;

      liveSkier.x += liveSkier.vx * dt;
      liveSkier.z += liveSkier.vz * dt;

      // Soft elastic rebound against the iconic Orange Safety B-Netting (never kills flow!)
      const cx = getCourseCenterX(liveSkier.z);
      const halfW = getPisteHalfWidth(liveSkier.z) - 1.35;
      const offsetFromCenter = liveSkier.x - cx;
      if (Math.abs(offsetFromCenter) > halfW) {
        const sign = Math.sign(offsetFromCenter);
        liveSkier.x = cx + sign * halfW;
        // Gently bounce heading back inside the groomed piste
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

      // Ground contact & Ollie Jump physics
      const groundY = getTerrainHeight(liveSkier.x, liveSkier.z);

      if (liveInput.jumpQueued && !liveSkier.isAirborne) {
        liveInput.jumpQueued = false;
        liveSkier.isAirborne = true;
        liveSkier.vy = 6.2 + liveSkier.speed * 0.08;
        liveSkier.airTime = 0;
        liveSkier.spinAngle = 0;
        alpineAudio.playJump();
      } else {
        liveInput.jumpQueued = false;
      }

      if (liveSkier.isAirborne) {
        liveSkier.vy -= 14.5 * dt;
        liveSkier.y += liveSkier.vy * dt;
        liveSkier.airTime += dt;
        liveSkier.grabAmount = THREE.MathUtils.lerp(
          liveSkier.grabAmount,
          liveInput.jumpHeld ? 1 : 0,
          1 - Math.exp(-10 * dt),
        );
        if (liveSkier.y <= groundY) {
          liveSkier.y = groundY;
          liveSkier.vy = 0;
          liveSkier.isAirborne = false;
          liveSkier.landingImpact = Math.min(1, liveSkier.airTime * 0.9);
          alpineAudio.playLanding(liveSkier.landingImpact);
          if (liveSkier.airTime > 0.38) {
            const pts = Math.round((160 + liveSkier.airTime * 220) * flowComboRef.current);
            store.addScore(pts, liveSkier.grabAmount > 0.4 ? '日落抓板腾空' : '雪坡腾空', liveSkier.airTime);
          }
          liveSkier.grabAmount = 0;
        }
      } else {
        // Gentle automatic pop off big rollers at high speed, otherwise hug piste smoothly
        liveSkier.y = groundY;
        liveSkier.vy = 0;
        liveSkier.landingImpact = Math.max(0, liveSkier.landingImpact - dt * 3.8);
      }

      // Smooth carving edge lean
      const targetLean = liveSkier.carveAngle * (0.48 + (braking ? 0.16 : 0));
      liveSkier.leanRoll = THREE.MathUtils.lerp(liveSkier.leanRoll, targetLean, 1 - Math.exp(-9 * dt));

      // Compute valley twilight shade factor for sky/lighting/spray transitions
      liveSkier.valleyShade = getValleyShadeFactor(liveSkier.z);

      // Check Snow Cannon Mist Plumes ("穿雾追光 +200")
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

      // Check AI Fellow Rider Clean Pass Overtakes ("丝滑超车 +150")
      for (const r of fellowRiders) {
        const rz = riderZ(r, liveSkier.runTime);
        if (Math.abs(liveSkier.z - rz) < 3.2 && !overtakenRef.current.has(r.id)) {
          const rx = riderX(r, liveSkier.runTime, rz);
          const dx = Math.abs(liveSkier.x - rx);
          if (dx < 5.8) {
            overtakenRef.current.add(r.id);
            flowComboRef.current = Math.min(5, flowComboRef.current + 1);
            store.addScore(150 * flowComboRef.current, '丝滑超车', 0, true);
            alpineAudio.playLandmarkChime();
          }
        }
      }

      // Trigger Act Milestone Banners
      const distM = Math.max(0, -liveSkier.z);
      for (const lm of MONT_BLANC_LANDMARKS) {
        if (lm.distanceZ > 0 && lm.distanceZ < COURSE_LENGTH && distM >= lm.distanceZ) {
          if (!store.visitedLandmarks[lm.id]) {
            store.triggerLandmark(lm);
            alpineAudio.playLandmarkChime();
          }
        }
      }

      // Check Finish Line (2,600m Sunset Station!)
      if (distM >= COURSE_LENGTH) {
        liveSkier.speed = 0;
        store.finishDescent();
        alpineAudio.playLandmarkChime();
      }

      // Push HUD telemetry at ~14Hz (zero React overhead)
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
        });
      }

      // Update Web Audio snow carving & wind soundscape
      alpineAudio.update(
        liveSkier.speed,
        Math.abs(liveSkier.carveAngle),
        liveSkier.isAirborne,
        braking,
        store.soundEnabled,
        store.musicEnabled,
      );
    } else {
      // Intro / Paused / Finished: idle gently at current spot & keep audio quiet
      if (isIntro) {
        liveSkier.carveAngle = Math.sin(t * 0.9) * 0.14;
        liveSkier.leanRoll = Math.sin(t * 0.9) * 0.06;
      }
      alpineAudio.update(0, 0, false, false, false, false);
    }

    // Apply transform to hero snowboarder group
    if (groupRef.current) {
      // Keep the engaged edge on the slope while the board skids across the fall line.
      const skid = isIntro ? -0.64 : liveSkier.isBraking ? -1.03 : -0.525 + liveSkier.carveAngle * 0.365;
      liveSkier.boardYaw = THREE.MathUtils.damp(liveSkier.boardYaw, skid, 10, dt);
      const yaw = liveSkier.heading + liveSkier.boardYaw;
      const edge = liveSkier.leanRoll;
      const { x, y, z } = liveSkier;
      getTerrainNormal(x, z, _norm);
      groupRef.current.position.set(x, y + 0.012 + Math.abs(Math.sin(edge)) * 0.135, z);
      alignToSlope(groupRef.current, _norm, yaw, edge);
    }

    // --- Update Carved Single Snowboard Groove Track ---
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

    if (isPlaying && !liveSkier.isAirborne && Math.abs(liveSkier.z - trackState.lastZ) > 0.5) {
      trackState.lastZ = liveSkier.z;
      const rightX = Math.cos(liveSkier.heading);
      const rightZ = -Math.sin(liveSkier.heading);
      const hw = liveSkier.isBraking ? 0.52 : 0.24 + Math.abs(liveSkier.carveAngle) * 0.1;
      trackState.points.push({
        x: liveSkier.x,
        y: liveSkier.y + 0.032,
        z: liveSkier.z,
        nx: rightX,
        nz: rightZ,
        hw,
      });
      if (trackState.points.length > TRACK_MAX_SEGS + 1) {
        trackState.points.shift();
      }
      const len = trackState.points.length;
      const denom = Math.max(1, len - 1);
      for (let i = 0; i < len; i++) {
        const p = trackState.points[i];
        const idx = i * 6;
        trackState.positions[idx] = p.x - p.nx * p.hw;
        trackState.positions[idx + 1] = p.y;
        trackState.positions[idx + 2] = p.z - p.nz * p.hw;
        trackState.positions[idx + 3] = p.x + p.nx * p.hw;
        trackState.positions[idx + 4] = p.y;
        trackState.positions[idx + 5] = p.z + p.nz * p.hw;

        const uvIdx = i * 4;
        const ageV = i / denom;
        trackState.uvs[uvIdx] = 0;
        trackState.uvs[uvIdx + 1] = ageV;
        trackState.uvs[uvIdx + 2] = 1;
        trackState.uvs[uvIdx + 3] = ageV;
      }
      const segs = Math.max(0, len - 1);
      trackState.geo.setDrawRange(0, segs * 6);
      (trackState.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (trackState.geo.attributes.uv as THREE.BufferAttribute).needsUpdate = true;
    }

    // --- Update Backlit Golden-Pink Powder Rooster Tail Spray ---
    if (sprayRef.current) {
      if (lighting.isSunsetMode) {
        _tmpSprayCol.copy(_sunlitSpray).lerp(_valleySpray, liveSkier.valleyShade * 0.82);
      } else if (lighting.id === 'aurora') {
        _tmpSprayCol.copy(_nightSpray);
      } else {
        _tmpSprayCol.copy(_daySpray);
      }
      sprayMat.uniforms.uColor.value.copy(_tmpSprayCol);
      sprayMat.uniforms.uPointScale.value = state.gl.getDrawingBufferSize(_viewport).y * 0.5;

      const yaw = liveSkier.heading + liveSkier.boardYaw;
      const pressure = liveSkier.isBraking
        ? 1
        : Math.max(Math.abs(liveSkier.carveAngle), liveSkier.landingImpact);
      const speed = Math.min(1, liveSkier.speed / 16);
      const emit = isPlaying && !liveSkier.isAirborne ? Math.round(dt * speed * (335 + pressure * 480)) : 0;
      for (let e = 0; e < emit; e++) {
        const idx = sprayState.cursor++ % SPRAY_COUNT;
        const i3 = idx * 3;
        const tail = 0.26 + Math.random() * 0.44;
        const edge = -0.085 + (Math.random() - 0.5) * 0.18;
        const dx = Math.sin(yaw) * tail + Math.cos(yaw) * edge;
        const dz = Math.cos(yaw) * tail - Math.sin(yaw) * edge;
        sprayState.pos[i3] = liveSkier.x + dx;
        sprayState.pos[i3 + 1] = liveSkier.y + 0.04 - (dx * _norm.x + dz * _norm.z) / _norm.y;
        sprayState.pos[i3 + 2] = liveSkier.z + dz;

        // Carry part of the downhill momentum so the plume starts right at the edge.
        const kick = (Math.random() - 0.7) * 2.3 + liveSkier.carveAngle * (2 + Math.random() * 2.1);
        const carry = 0.24 + Math.random() * 0.44;
        sprayState.vel[i3] = liveSkier.vx * carry + Math.cos(yaw) * kick;
        sprayState.vel[i3 + 2] = liveSkier.vz * carry - Math.sin(yaw) * kick;
        sprayState.vel[i3 + 1] =
          0.35 +
          Math.random() * (1.65 + pressure * 1.9) -
          (sprayState.vel[i3] * _norm.x + sprayState.vel[i3 + 2] * _norm.z) / _norm.y;
        sprayState.maxLife[idx] = 0.19 + Math.random() * 0.21;
        sprayState.life[idx] = sprayState.maxLife[idx];
        sprayState.ages[idx] = 0;
        sprayState.sizes[idx] =
          Math.random() < 0.64
            ? 0.009 + Math.random() * 0.029
            : 0.24 + Math.random() * (0.32 + pressure * 0.25);
      }

      for (let i = 0; i < SPRAY_COUNT; i++) {
        if (sprayState.life[i] > 0) {
          sprayState.life[i] -= dt;
          const i3 = i * 3;
          sprayState.pos[i3] += sprayState.vel[i3] * dt;
          sprayState.pos[i3 + 1] += sprayState.vel[i3 + 1] * dt;
          sprayState.pos[i3 + 2] += sprayState.vel[i3 + 2] * dt;
          sprayState.vel[i3 + 1] -= 9.81 * dt;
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
    }
  });

  return (
    <group>
      {/* Hero Pastel-Blue Cat-Ear Snowboarder */}
      <group ref={groupRef} visible={phase !== 'aerial'}>
        <SkierCharacter />
      </group>

      {/* Carved Snowboard Groove Ribbon (Soft-Edged Recessed Groove + Snow Rim) */}
      <mesh ref={trackMeshRef} geometry={trackState.geo} material={trackMat} frustumCulled={false} />

      {/* Backlit Golden-Pink Powder Snow Rooster Tail */}
      <points ref={sprayRef} geometry={sprayState.geo} material={sprayMat} frustumCulled={false} />
    </group>
  );
}
