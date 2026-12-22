import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SkierCharacter } from './SkierCharacter';
import {
  getCourseCenterX,
  getCourseTangentX,
  getFellowRiders,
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
const SPRAY_COUNT = 220;

const _norm = new THREE.Vector3();
const _sunlitSpray = new THREE.Color('#ffcca8'); // Backlit golden-peach sunset snow spray!
const _valleySpray = new THREE.Color('#c8d4f5'); // Cool lavender-white twilight spray in Act 3!
const _daySpray = new THREE.Color('#ffffff');
const _tmpSprayCol = new THREE.Color();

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

  const elapsedRef = useRef(0);
  const telemetryAccumRef = useRef(0);
  const flowComboRef = useRef(1);
  const carveTimerRef = useRef(0);
  const lastCarveDirRef = useRef(0);
  const overtakenRef = useRef<Set<string>>(new Set());
  const cannonVisitedRef = useRef<Set<string>>(new Set());

  const cannons = useMemo(() => getSnowCannons(), []);
  const fellowRiders = useMemo(() => getFellowRiders(), []);
  const puffTex = useMemo(() => createPowderPuffTexture(), []);

  // --- Carved Single Snowboard Ribbon Track ---
  const trackState = useMemo(() => {
    const positions = new Float32Array((TRACK_MAX_SEGS + 1) * 2 * 3);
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
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);
    return {
      geo,
      positions,
      points: [] as { x: number; y: number; z: number; nx: number; nz: number }[],
      lastZ: 0,
    };
  }, []);

  // --- Backlit Golden-Pink Powder Rooster Tail Spray ---
  const sprayState = useMemo(() => {
    const pos = new Float32Array(SPRAY_COUNT * 3);
    const vel = new Float32Array(SPRAY_COUNT * 3);
    const life = new Float32Array(SPRAY_COUNT);
    const maxLife = new Float32Array(SPRAY_COUNT);
    for (let i = 0; i < SPRAY_COUNT; i++) {
      pos[i * 3 + 1] = -9999;
      life[i] = 0;
      maxLife[i] = 0.65;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geo, pos, vel, life, maxLife, cursor: 0 };
  }, []);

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
    liveSkier.pitch = 0;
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

    elapsedRef.current = 0;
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
      sprayState.pos[i * 3 + 1] = -9999;
    }
    (sprayState.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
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
      elapsedRef.current += dt;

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
      getTerrainNormal(liveSkier.x, liveSkier.z, _norm);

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

      // Smooth board roll & pitch aligned to terrain normal + carving edge lean
      const slopePitch = Math.atan2(_norm.z, _norm.y);
      liveSkier.pitch = THREE.MathUtils.lerp(liveSkier.pitch, slopePitch, 1 - Math.exp(-10 * dt));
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
        const rz = r.startZ - ((t * r.speedMs) % (COURSE_LENGTH - 120));
        if (Math.abs(liveSkier.z - rz) < 3.2 && !overtakenRef.current.has(r.id)) {
          const rcx = getCourseCenterX(rz);
          const rhw = getPisteHalfWidth(rz);
          const rx =
            rcx +
            THREE.MathUtils.clamp(
              r.baseOffsetRatio * rhw + Math.sin(t * r.weaveFreq + r.phase) * r.weaveAmp,
              -rhw + 2.2,
              rhw - 2.2,
            );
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
          elapsedSec: elapsedRef.current,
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
      groupRef.current.position.set(liveSkier.x, liveSkier.y, liveSkier.z);
      // Slight sideways board skid yaw during hard heelside/toeside carving & braking
      const brakeYaw = liveSkier.isBraking ? 0.62 : liveSkier.carveAngle * 0.14;
      groupRef.current.rotation.set(liveSkier.pitch, liveSkier.heading + brakeYaw, liveSkier.leanRoll, 'YXZ');
    }

    // --- Update Carved Single Snowboard Groove Track ---
    if (isPlaying && !liveSkier.isAirborne && Math.abs(liveSkier.z - trackState.lastZ) > 0.55) {
      trackState.lastZ = liveSkier.z;
      const rightX = Math.cos(liveSkier.heading);
      const rightZ = -Math.sin(liveSkier.heading);
      trackState.points.push({
        x: liveSkier.x,
        y: liveSkier.y + 0.045,
        z: liveSkier.z,
        nx: rightX,
        nz: rightZ,
      });
      if (trackState.points.length > TRACK_MAX_SEGS + 1) {
        trackState.points.shift();
      }
      const hw = liveSkier.isBraking ? 0.42 : 0.19;
      for (let i = 0; i < trackState.points.length; i++) {
        const p = trackState.points[i];
        const idx = i * 6;
        trackState.positions[idx] = p.x - p.nx * hw;
        trackState.positions[idx + 1] = p.y;
        trackState.positions[idx + 2] = p.z - p.nz * hw;
        trackState.positions[idx + 3] = p.x + p.nx * hw;
        trackState.positions[idx + 4] = p.y;
        trackState.positions[idx + 5] = p.z + p.nz * hw;
      }
      const segs = Math.max(0, trackState.points.length - 1);
      trackState.geo.setDrawRange(0, segs * 6);
      (trackState.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // --- Update Backlit Golden-Pink Powder Rooster Tail Spray ---
    if (sprayRef.current) {
      const mat = sprayRef.current.material as THREE.PointsMaterial;
      if (lighting.isSunsetMode) {
        _tmpSprayCol.copy(_sunlitSpray).lerp(_valleySpray, liveSkier.valleyShade * 0.82);
      } else {
        _tmpSprayCol.copy(_daySpray);
      }
      mat.color.copy(_tmpSprayCol);

      const emitIntensity =
        isPlaying && !liveSkier.isAirborne
          ? (liveSkier.isBraking ? 5 : Math.abs(liveSkier.carveAngle) > 0.25 ? 4 : 2)
          : 0;

      for (let e = 0; e < emitIntensity; e++) {
        const idx = sprayState.cursor % SPRAY_COUNT;
        sprayState.cursor++;
        const i3 = idx * 3;
        const spread = (Math.random() - 0.5) * 0.55;
        sprayState.pos[i3] = liveSkier.x + spread;
        sprayState.pos[i3 + 1] = liveSkier.y + 0.12 + Math.random() * 0.14;
        sprayState.pos[i3 + 2] = liveSkier.z + 0.55 + Math.random() * 0.4;

        const sideKick = -liveSkier.carveAngle * (2.6 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.4;
        sprayState.vel[i3] = sideKick;
        sprayState.vel[i3 + 1] = 1.4 + Math.random() * (liveSkier.isBraking ? 2.4 : 1.5);
        sprayState.vel[i3 + 2] = 3.2 + Math.random() * 2.8;
        sprayState.maxLife[idx] = 0.5 + Math.random() * 0.42;
        sprayState.life[idx] = sprayState.maxLife[idx];
      }

      for (let i = 0; i < SPRAY_COUNT; i++) {
        if (sprayState.life[i] > 0) {
          sprayState.life[i] -= dt;
          const i3 = i * 3;
          sprayState.pos[i3] += sprayState.vel[i3] * dt;
          sprayState.pos[i3 + 1] += sprayState.vel[i3 + 1] * dt;
          sprayState.pos[i3 + 2] += sprayState.vel[i3 + 2] * dt;
          sprayState.vel[i3 + 1] -= 4.2 * dt;
          if (sprayState.life[i] <= 0) {
            sprayState.pos[i3 + 1] = -9999;
          }
        }
      }
      (sprayState.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Hero Pastel-Blue Cat-Ear Snowboarder */}
      <group ref={groupRef} visible={phase !== 'aerial'}>
        <SkierCharacter />
      </group>

      {/* Carved Snowboard Groove Ribbon */}
      <mesh ref={trackMeshRef} geometry={trackState.geo} frustumCulled={false}>
        <meshBasicMaterial color="#6e7fa8" transparent opacity={0.28} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      {/* Backlit Golden-Pink Powder Snow Rooster Tail */}
      <points ref={sprayRef} geometry={sprayState.geo} frustumCulled={false}>
        <pointsMaterial
          map={puffTex}
          color="#ffcca8"
          size={1.45}
          transparent
          opacity={0.72}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
    </group>
  );
}
