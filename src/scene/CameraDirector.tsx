import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { type CameraPreset, useWorldStore } from '../store/useWorldStore';
import { transitionRuntime, useAppModeStore } from '../store/useAppModeStore';
import { damp, dampVec3 } from '../utils/math';
import { treeBase } from './showcase/courtyardHeight';

/**
 * 4 Cinematic Camera Presets calibrated 1:1 to our 4 Concept Art Previews:
 * - courtyard (Concept 01 & 04): Bold foreground cedar gate + lanterns + shoveled path + full left chalet + tree + gazebo
 * - tree (Concept 02): 3/4 close-up framing 100% of the Hero Christmas Spruce (gifts to star topper!) beside the glowing gazebo
 * - overview (Concept 03): Elevated village panorama showing the gates, straight path, chalets, forest & soft aurora
 * - aurora: Dramatic upward gaze past the glowing Christmas tree spire into the starry aurora sky
 */
const PRESET_VIEWS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3; fov: number }> = {
  courtyard: {
    pos: new THREE.Vector3(0.05, 3.95, 20.6),
    target: new THREE.Vector3(1.25, 3.05, -2.0),
    fov: 46.5,
  },
  tree: {
    pos: new THREE.Vector3(treeBase.x + 1.03, 2.19, 9.8),
    target: new THREE.Vector3(treeBase.x + 3.99, 3.57, -1.8),
    fov: 54,
  },
  overview: {
    // Maximum zoom-out panorama centered on the front gate and central snow path.
    pos: new THREE.Vector3(0, 10.2, 37.0),
    target: new THREE.Vector3(0, 2.35, -4.2),
    fov: 48,
  },
  aurora: {
    pos: new THREE.Vector3(4.0, 2.45, 11.2),
    target: new THREE.Vector3(treeBase.x + 0.85, 6.6, treeBase.z),
    fov: 54,
  },
};

const _departPos = new THREE.Vector3(1.5, 14.5, -10);
const _departTarget = new THREE.Vector3(0, 11, -85);

export function CameraDirector() {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const activeScene = useAppModeStore((s) => s.activeScene);
  const transitionPhase = useAppModeStore((s) => s.transitionPhase);
  const cameraPreset = useWorldStore((s) => s.cameraPreset);
  const cameraPresetSeq = useWorldStore((s) => s.cameraPresetSeq);

  const presetAnimating = useRef(false);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    presetAnimating.current = true;
  }, [cameraPreset, cameraPresetSeq]);

  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const onStart = () => {
      presetAnimating.current = false;
    };
    ctrl.addEventListener('start', onStart);
    return () => {
      ctrl.removeEventListener('start', onStart);
    };
  }, []);

  useFrame((_, rawDt) => {
    if (transitionRuntime.activeScene !== 'showcase') return;

    const dt = Math.min(rawDt, 0.05);
    const ctrl = controlsRef.current;
    const persp = camera as THREE.PerspectiveCamera;
    if (persp.isPerspectiveCamera && (persp.near !== 0.25 || persp.far !== 900)) {
      persp.near = 0.25;
      persp.far = 900;
      persp.updateProjectionMatrix();
    }
    const view = PRESET_VIEWS[cameraPreset] ?? PRESET_VIEWS.courtyard;

    if (transitionRuntime.justSwapped) {
      transitionRuntime.justSwapped = false;
      camera.position.set(view.pos.x + 2.5, view.pos.y + 6.0, view.pos.z + 8.5);
      camera.rotation.set(0, 0, 0);
      if (ctrl) {
        ctrl.target.set(view.target.x, view.target.y + 1.8, view.target.z);
        ctrl.update();
      } else {
        camera.lookAt(view.target);
      }
      if (persp.isPerspectiveCamera) {
        persp.fov = 58;
        persp.updateProjectionMatrix();
      }
      presetAnimating.current = true;
      return;
    }

    if (transitionRuntime.phase === 'out' && transitionRuntime.targetScene === 'ski') {
      dampVec3(camera.position, _departPos, 3.2, dt);
      if (ctrl) {
        dampVec3(ctrl.target, _departTarget, 3.2, dt);
        camera.lookAt(ctrl.target);
      } else {
        camera.lookAt(_departTarget);
      }
      if (persp.isPerspectiveCamera) {
        persp.fov = damp(persp.fov, 64, 3.8, dt);
        persp.updateProjectionMatrix();
      }
      return;
    }

    if (persp.isPerspectiveCamera && Math.abs(persp.fov - view.fov) > 0.02) {
      persp.fov = damp(persp.fov, view.fov, 4.5, dt);
      persp.updateProjectionMatrix();
    }

    // Allow an upward view of the star while keeping the orbit above the snow when zooming out.
    if (ctrl) {
      const distance = Math.max(camera.position.distanceTo(ctrl.target), 4.8);
      const clearance = THREE.MathUtils.clamp((ctrl.target.y - 1.55) / distance, 0, 0.35);
      ctrl.maxPolarAngle = Math.PI / 2 + Math.asin(clearance);
    }

    if (presetAnimating.current && ctrl) {
      const glideSpeed = transitionRuntime.phase === 'in' ? 4.0 : 3.6;
      dampVec3(camera.position, view.pos, glideSpeed, dt);
      dampVec3(ctrl.target, view.target, glideSpeed, dt);
      ctrl.update();
      if (
        transitionRuntime.phase === 'idle' &&
        camera.position.distanceTo(view.pos) < 0.12 &&
        ctrl.target.distanceTo(view.target) < 0.12
      ) {
        presetAnimating.current = false;
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enabled={activeScene === 'showcase' && transitionPhase === 'idle'}
      enableDamping
      dampingFactor={0.06}
      minDistance={4.8}
      maxDistance={42}
      minPolarAngle={0.22}
      target={[1.25, 3.05, -2.0]}
    />
  );
}
