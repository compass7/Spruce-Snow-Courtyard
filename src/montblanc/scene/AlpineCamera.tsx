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
 * - 'cinematic' (全景跟拍, Default): Close 3.5m behind & slightly above, wide dynamic 62°->72° FOV,
 *   subtle horizon banking roll on carves — captures BOTH the pastel-blue cat-ear rider + long
 *   blue shadow + rosy piste + golden sunset sun on the horizon (exact video & Concept 03 framing!)
 * - 'chase' (低角贴雪): Dramatic low-angle carving cam right behind the powder rooster tail
 * - 'pov' (第一视角): Immersive snowboarder helmet view over the cream nose
 * - 'aerial': High scenic panoramic route flyover
 */
export function AlpineCamera() {
  const { camera } = useThree();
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

    const speedNorm = Math.min(1, liveSkier.speed / 26);

    // Snap camera immediately on first arrival frame from Christmas Tree Showcase -> Ski Mode
    if (transitionRuntime.justSwapped) {
      transitionRuntime.justSwapped = false;
      initializedRef.current = false;
    }

    let targetFov = 62;
    let targetRoll = 0;

    if (phase === 'aerial') {
      const fz = store.aerialFocusZ;
      const fx = getCourseCenterX(fz);
      const fy = getTerrainHeight(fx, fz);
      _desiredPos.set(fx + 56, fy + 62, fz + 78);
      _desiredLook.set(fx, fy + 2, fz - 45);
      targetFov = 54;
      targetRoll = 0;
    } else if (phase === 'intro') {
      // Iconic Sunset Summit Launching Vista (positions snowboarder cleanly in left-center foreground
      // so the right-side intro card NEVER blocks her, her snowboard, or her long sunset shadow!)
      const swayX = Math.sin(t * 0.45) * 0.3;
      _desiredPos.set(liveSkier.x + 1.55 + swayX, liveSkier.y + 1.95, liveSkier.z + 3.9);
      _desiredLook.set(liveSkier.x + 1.25, liveSkier.y + 0.45, liveSkier.z - 22.0);
      targetFov = 62;
      targetRoll = 0;
    } else if (phase === 'finished') {
      // Celebratory slow orbit at Sunset Station finish arch
      const ang = t * 0.35;
      _desiredPos.set(
        liveSkier.x + Math.sin(ang) * 7.5,
        liveSkier.y + 3.0,
        liveSkier.z + Math.cos(ang) * 7.5,
      );
      _desiredLook.set(liveSkier.x, liveSkier.y + 1.1, liveSkier.z);
      targetFov = 52;
      targetRoll = 0;
    } else if (mode === 'pov') {
      const sinH = Math.sin(liveSkier.heading);
      const cosH = Math.cos(liveSkier.heading);
      _desiredPos.set(
        liveSkier.x - sinH * 0.12,
        liveSkier.y + 1.56,
        liveSkier.z - cosH * 0.12,
      );
      _desiredLook.set(
        liveSkier.x - sinH * 28,
        liveSkier.y - 3.6,
        liveSkier.z - cosH * 28,
      );
      targetFov = 74 + speedNorm * 8;
      targetRoll = -liveSkier.carveAngle * 0.08;
    } else if (mode === 'chase') {
      // Extra-low dramatic carving cam right behind the powder spray!
      const sinH = Math.sin(liveSkier.heading);
      const cosH = Math.cos(liveSkier.heading);
      const backDist = 2.85 + speedNorm * 0.45;
      const latOffset = -liveSkier.carveAngle * 0.95 + 0.35;
      _desiredPos.set(
        liveSkier.x + sinH * backDist + cosH * latOffset,
        liveSkier.y + 1.28,
        liveSkier.z + cosH * backDist - sinH * latOffset,
      );
      _desiredLook.set(
        liveSkier.x - sinH * 18,
        liveSkier.y + 0.62 - 2.2,
        liveSkier.z - cosH * 18,
      );
      targetFov = 68 + speedNorm * 8;
      targetRoll = -liveSkier.carveAngle * 0.11;
    } else {
      // DEFAULT 'cinematic': Signature Insta360 X6 Invisible Selfie-Stick Action Follow Cam!
      const sinH = Math.sin(liveSkier.heading);
      const cosH = Math.cos(liveSkier.heading);
      const backDist = 3.55 + speedNorm * 0.55;
      const latOffset = -liveSkier.carveAngle * 0.72 + 0.45;
      _desiredPos.set(
        liveSkier.x + sinH * backDist + cosH * latOffset,
        liveSkier.y + 1.88,
        liveSkier.z + cosH * backDist - sinH * latOffset,
      );
      _desiredLook.set(
        liveSkier.x - sinH * 22,
        liveSkier.y + 0.75 - 2.4,
        liveSkier.z - cosH * 22,
      );
      targetFov = 62 + speedNorm * 10;
      targetRoll = -liveSkier.carveAngle * 0.085;
    }

    // Clamp camera safely above local terrain snow
    const floorY = getTerrainHeight(_desiredPos.x, _desiredPos.z) + 0.75;
    if (_desiredPos.y < floorY) _desiredPos.y = floorY;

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
