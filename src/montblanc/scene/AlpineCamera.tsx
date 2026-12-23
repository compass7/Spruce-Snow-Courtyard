import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getCourseCenterX, getTerrainHeight } from '../terrain';
import { liveSkier, useMontBlancStore } from '../store';
import { transitionRuntime } from '../../store/useAppModeStore';
import { damp } from '../../utils/math';

const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _smoothedLook = new THREE.Vector3(0, 620, -40);
const _upVec = new THREE.Vector3(0, 1, 0);

/**
 * Insta360 X6 Invisible Selfie-Stick Action Camera for our Healing Sunset Snowboard Descent:
 * - 'cinematic' (全景跟拍, Default): Just behind & slightly above, with portrait-aware FOV,
 *   subtle horizon banking roll on carves — captures BOTH the pastel-blue cat-ear rider + long
 *   blue shadow + rosy piste + golden sunset sun on the horizon (exact video & Concept 03 framing!)
 * - 'chase' (低角贴雪): Dramatic low-angle carving cam right behind the powder rooster tail
 * - 'pov' (第一视角): Immersive snowboarder helmet view over the cream nose
 * - 'aerial': High scenic panoramic route flyover
 */
export function AlpineCamera() {
  const { camera } = useThree();
  const lastPosition = useRef(new THREE.Vector3());
  const initializedRef = useRef(false);
  const currentRollRef = useRef(0);

  useFrame((state, rawDt) => {
    if (transitionRuntime.activeScene !== 'ski') return;

    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    const store = useMontBlancStore.getState();
    const phase = store.phase;
    const mode = store.cameraMode;
    const persp = camera as THREE.PerspectiveCamera;
    // Tighten near/far clipping planes in Ski Mode (6.6x better depth buffer precision vs 0.25..7200)
    if (persp.isPerspectiveCamera && (persp.near !== 0.55 || persp.far !== 2400)) {
      persp.near = 0.55;
      persp.far = 2400;
      persp.updateProjectionMatrix();
    }

    const speedNorm = Math.min(1, liveSkier.speed / 26);
    const tuckFovBonus = liveSkier.tuckVisual * 3.4;
    const boostFovBonus = liveSkier.boostVisual * 8.5;
    const accelDip = liveSkier.tuckVisual * 0.11 + liveSkier.boostVisual * 0.08;
    const rampAirExtra =
      liveSkier.isAirborne && liveSkier.launchedFromRamp
        ? Math.min(1, liveSkier.airTime * 1.4)
        : 0;

    // Snap camera immediately on first arrival frame from Christmas Tree Showcase -> Ski Mode
    if (transitionRuntime.justSwapped) {
      transitionRuntime.justSwapped = false;
      initializedRef.current = false;
    }

    const wide = THREE.MathUtils.smoothstep(persp.aspect, 0.52, 1.55);
    let targetFov = 62;
    let targetRoll = 0;

    if (phase === 'aerial') {
      const fz = store.aerialFocusZ;
      const fx = getCourseCenterX(fz);
      const fy = getTerrainHeight(fx, fz);
      const nearFinish = THREE.MathUtils.smoothstep(-fz, 2460, 2580);
      _desiredPos.set(
        fx + THREE.MathUtils.lerp(56, 16, nearFinish),
        fy + THREE.MathUtils.lerp(62, 13.5, nearFinish),
        fz + THREE.MathUtils.lerp(78, 24, nearFinish),
      );
      _desiredLook.set(
        fx,
        fy + THREE.MathUtils.lerp(2, 2.6, nearFinish),
        fz - THREE.MathUtils.lerp(45, 11, nearFinish),
      );
      targetFov = THREE.MathUtils.lerp(54, 48, nearFinish);
      targetRoll = 0;
    } else if (phase === 'intro') {
      // The intro card sits below the rider on phones and to her right on wide screens.
      const portrait = 1 - THREE.MathUtils.smoothstep(persp.aspect, 0.55, 1.2);
      const swayX = Math.sin(t * 0.45) * 0.07;
      _desiredPos.set(
        liveSkier.x + 0.19 + 1.0 * wide + swayX,
        liveSkier.y + 1.95,
        liveSkier.z + 3.28 + 0.36 * portrait,
      );
      _desiredLook.set(
        liveSkier.x + 0.23 + 0.8 * wide,
        liveSkier.y - 4.3 - 4.55 * portrait,
        liveSkier.z - 20,
      );
      targetFov = 56 + 11 * (1 - wide);
      targetRoll = 0;
    } else if (phase === 'finished') {
      // Celebratory relaxed orbit framing the skier together with the Christmas tree, cabin & clearing
      const ang = t * 0.24;
      _desiredPos.set(
        liveSkier.x + Math.sin(ang) * 11.2,
        liveSkier.y + 4.1,
        liveSkier.z + Math.cos(ang) * 11.2 + 2.0,
      );
      _desiredLook.set(liveSkier.x, liveSkier.y + 1.6, liveSkier.z - 6.0);
      targetFov = 52;
      targetRoll = 0;
    } else if (mode === 'pov') {
      const sinH = Math.sin(liveSkier.heading);
      const cosH = Math.cos(liveSkier.heading);
      _desiredPos.set(liveSkier.x - sinH * 0.12, liveSkier.y + 1.56 - accelDip * 0.9, liveSkier.z - cosH * 0.12);
      _desiredLook.set(liveSkier.x - sinH * 28, liveSkier.y - 3.6, liveSkier.z - cosH * 28);
      targetFov = 74 + speedNorm * 8 + tuckFovBonus + boostFovBonus;
      targetRoll = -liveSkier.carveAngle * 0.08;
    } else if (mode === 'chase') {
      // Extra-low dramatic carving cam right behind the powder spray!
      const sinH = Math.sin(liveSkier.heading);
      const cosH = Math.cos(liveSkier.heading);
      const backDist = 2.85 + speedNorm * 0.45 + liveSkier.boostVisual * 0.25 + rampAirExtra * 1.35;
      const latOffset = -liveSkier.carveAngle * (0.21 + 0.68 * wide) + 0.12 + 0.23 * wide;
      _desiredPos.set(
        liveSkier.x + sinH * backDist + cosH * latOffset,
        liveSkier.y + 1.28 - accelDip + rampAirExtra * 0.65,
        liveSkier.z + cosH * backDist - sinH * latOffset,
      );
      _desiredLook.set(liveSkier.x - sinH * 18, liveSkier.y + 0.62 - 2.2, liveSkier.z - cosH * 18);
      targetFov = 68 + speedNorm * 8 + tuckFovBonus + boostFovBonus + rampAirExtra * 5.5;
      targetRoll = -liveSkier.carveAngle * 0.11;
    } else {
      // DEFAULT 'cinematic': Signature Insta360 X6 Invisible Selfie-Stick Action Follow Cam!
      const sinH = Math.sin(liveSkier.heading);
      const cosH = Math.cos(liveSkier.heading);
      const backDist = 3.08 + speedNorm * 0.31 + liveSkier.boostVisual * 0.22 + rampAirExtra * 1.65;
      const latOffset = 0.14 + 0.64 * wide - liveSkier.carveAngle * 0.19;
      _desiredPos.set(
        liveSkier.x + sinH * backDist + cosH * latOffset,
        liveSkier.y + 1.93 - accelDip + rampAirExtra * 0.85,
        liveSkier.z + cosH * backDist - sinH * latOffset,
      );
      _desiredLook.set(liveSkier.x - sinH * 22, liveSkier.y - 4.34 - rampAirExtra * 1.1, liveSkier.z - cosH * 22);
      targetFov = 55 + speedNorm * 5 + 10 * (1 - wide) + tuckFovBonus + boostFovBonus + rampAirExtra * 6;
      targetRoll = -liveSkier.carveAngle * 0.085;
    }

    // Clamp camera safely above local terrain snow
    const floorY = getTerrainHeight(_desiredPos.x, _desiredPos.z) + 0.75;
    if (_desiredPos.y < floorY) _desiredPos.y = floorY;

    // Subtle, smooth landing/collision suspension dip (no high-frequency horizontal wobble!)
    if (phase === 'playing' && liveSkier.cameraShake > 0.005) {
      const dip = liveSkier.cameraShake * 0.16;
      _desiredPos.y -= dip;
      _desiredLook.y -= dip * 0.65;
    }

    // Dampen changes in framing independently of travel. Smoothing absolute world
    // coordinates made the subject recede several metres when travelling at speed.
    if (initializedRef.current && phase === 'playing') {
      const delta = lastPosition.current.negate().add(liveSkier);
      if (delta.lengthSq() > 16) initializedRef.current = false;
      else {
        camera.position.add(delta);
        _smoothedLook.add(delta);
      }
    }
    lastPosition.current.set(liveSkier.x, liveSkier.y, liveSkier.z);
    if (!initializedRef.current) {
      camera.position.copy(_desiredPos);
      _smoothedLook.copy(_desiredLook);
      currentRollRef.current = targetRoll;
      if (persp.isPerspectiveCamera) {
        persp.fov = targetFov;
        persp.updateProjectionMatrix();
      }
      initializedRef.current = true;
    } else {
      const followLambda = phase === 'aerial' ? 4.2 : 8.5;
      camera.position.x = damp(camera.position.x, _desiredPos.x, followLambda, dt);
      camera.position.y = damp(camera.position.y, _desiredPos.y, followLambda, dt);
      camera.position.z = damp(camera.position.z, _desiredPos.z, followLambda, dt);

      _smoothedLook.x = damp(_smoothedLook.x, _desiredLook.x, followLambda + 2, dt);
      _smoothedLook.y = damp(_smoothedLook.y, _desiredLook.y, followLambda + 2, dt);
      _smoothedLook.z = damp(_smoothedLook.z, _desiredLook.z, followLambda + 2, dt);

      currentRollRef.current = damp(currentRollRef.current, targetRoll, 6.5, dt);

      if (persp.isPerspectiveCamera && Math.abs(persp.fov - targetFov) > 0.04) {
        persp.fov = damp(persp.fov, targetFov, 4.5, dt);
        persp.updateProjectionMatrix();
      }
    }

    // Apply subtle horizon banking tilt via up vector before lookAt
    _upVec.set(Math.sin(currentRollRef.current), Math.cos(currentRollRef.current), 0);
    camera.up.copy(_upVec);
    camera.lookAt(_smoothedLook);
  });

  return null;
}
