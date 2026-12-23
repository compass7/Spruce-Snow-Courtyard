import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AlpinePanorama } from './AlpinePanorama';
import { AlpineTerrain } from './AlpineTerrain';
import { AlpineLandmarks } from './AlpineLandmarks';
import { SlopeInteractiveProps } from './SlopeInteractiveProps';
import { FellowRiders } from './FellowRiders';
import { AlpineSkier } from './AlpineSkier';
import { AlpineCamera } from './AlpineCamera';
import { AlpineSnowDust } from './AlpineSnowDust';
import { LIGHTING_PRESETS } from '../types';
import { liveSkier, useMontBlancStore } from '../store';
import { useWorldStore } from '../../store/useWorldStore';
import { transitionRuntime } from '../../store/useAppModeStore';
import { damp } from '../../utils/math';

const SHADOW_HALF_EXTENT = 42;
const _sunlitCol = new THREE.Color('#ffaa6e');
const _valleySunCol = new THREE.Color('#a4b2e6');
const _worldUp = new THREE.Vector3(0, 1, 0);
const _sunDirVec = new THREE.Vector3();
const _shadowDir = new THREE.Vector3();
const _lightRight = new THREE.Vector3();
const _lightUp = new THREE.Vector3();
const _rawTarget = new THREE.Vector3();
const _snappedTarget = new THREE.Vector3();

/**
 * Texel-snapped low-angle alpine lighting & shadow controller.
 * Mounted AFTER AlpineSkier & AlpineCamera so the shadow frustum tracks the exact
 * current-frame skier position with zero 1-frame lag and zero sub-texel shadow swimming.
 */
function AlpineLightingRig() {
  const lightingKey = useMontBlancStore((s) => s.lighting);
  const lighting = LIGHTING_PRESETS[lightingKey];
  const quality = useWorldStore((s) => s.quality);
  const { gl, scene } = useThree();

  const shadowMapSize = quality === 'high' ? 2048 : quality === 'medium' ? 1024 : 512;

  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const sunTargetObj = useMemo(() => new THREE.Object3D(), []);

  useFrame((_, rawDt) => {
    if (transitionRuntime.activeScene !== 'ski') return;

    const dt = Math.min(rawDt, 0.05);
    if (scene.fog !== null) {
      scene.fog = null;
    }
    gl.toneMappingExposure = damp(gl.toneMappingExposure, lighting.exposure, 5.0, dt);

    const shade = lighting.isSunsetMode ? liveSkier.valleyShade : 0;

    if (sunLightRef.current) {
      _sunDirVec.set(...lighting.sunDirection).normalize();
      // Keep shadow-casting angle >= ~20 deg so shadows stay long yet free of downhill grazing acne
      _shadowDir.set(_sunDirVec.x, Math.max(0.34, _sunDirVec.y), _sunDirVec.z).normalize();

      // Snap shadow frustum center to exact light-space texel increments to eliminate shadow swimming
      _lightRight.crossVectors(_worldUp, _shadowDir).normalize();
      _lightUp.crossVectors(_shadowDir, _lightRight).normalize();

      const texelSize = (SHADOW_HALF_EXTENT * 2) / shadowMapSize;
      _rawTarget.set(liveSkier.x, liveSkier.y, liveSkier.z - 12);

      const snappedR = Math.round(_rawTarget.dot(_lightRight) / texelSize) * texelSize;
      const snappedU = Math.round(_rawTarget.dot(_lightUp) / texelSize) * texelSize;
      const projD = _rawTarget.dot(_shadowDir);

      _snappedTarget
        .copy(_lightRight)
        .multiplyScalar(snappedR)
        .addScaledVector(_lightUp, snappedU)
        .addScaledVector(_shadowDir, projD);

      sunTargetObj.position.copy(_snappedTarget);
      sunTargetObj.updateMatrixWorld();

      sunLightRef.current.position
        .copy(_snappedTarget)
        .addScaledVector(_shadowDir, 90);
      sunLightRef.current.target = sunTargetObj;

      if (lighting.isSunsetMode) {
        _sunlitCol.set(lighting.sunColor);
        sunLightRef.current.color.copy(_sunlitCol).lerp(_valleySunCol, shade * 0.85);
        sunLightRef.current.intensity = THREE.MathUtils.lerp(lighting.sunIntensity, 1.05, shade * 0.85);
      } else {
        sunLightRef.current.color.set(lighting.sunColor);
        sunLightRef.current.intensity = lighting.sunIntensity;
      }
    }

    if (hemiLightRef.current) {
      hemiLightRef.current.color.set(lighting.ambientSkyColor);
      hemiLightRef.current.groundColor.set(lighting.ambientGroundColor);
      hemiLightRef.current.intensity = lighting.ambientIntensity + shade * 0.25;
    }
  });

  return (
    <>
      <primitive object={sunTargetObj} />

      {/* Texel-Snapped Golden Sunset Key Light */}
      <directionalLight
        ref={sunLightRef}
        color={lighting.sunColor}
        intensity={lighting.sunIntensity}
        castShadow={quality !== 'low'}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-bias={-0.00025}
        shadow-normalBias={0.055}
        shadow-camera-near={12}
        shadow-camera-far={210}
        shadow-camera-left={-SHADOW_HALF_EXTENT}
        shadow-camera-right={SHADOW_HALF_EXTENT}
        shadow-camera-top={SHADOW_HALF_EXTENT}
        shadow-camera-bottom={-SHADOW_HALF_EXTENT}
      />

      {/* Soft Lavender-Sky / Snow-Bounce Hemisphere Light */}
      <hemisphereLight
        ref={hemiLightRef}
        args={[lighting.ambientSkyColor, lighting.ambientGroundColor, lighting.ambientIntensity]}
      />

      {/* Subtle Cool Twilight Back-Fill for Rider Rim Separation */}
      <directionalLight
        position={[45, 38, 65]}
        color={lighting.ambientSkyColor}
        intensity={0.48}
      />
    </>
  );
}

/**
 * Master 3D Altay Golden Sunset Snowboard Descent Experience.
 * Strict useFrame ordering:
 * 1. AlpineSkier (physics & rider transform)
 * 2. AlpineCamera (camera position & projection)
 * 3. AlpineLightingRig (texel-snapped sun shadow frustum)
 * 4. AlpinePanorama, AlpineTerrain, AlpineLandmarks, SlopeInteractiveProps, FellowRiders, AlpineSnowDust
 *    (all read current-frame skier & camera with 0-frame lag!)
 */
export function MontBlancExperience() {
  return (
    <>
      {/* 1. Hero Snowboarder Physics, Board Groove & Backlit Spray */}
      <AlpineSkier />

      {/* 2. Insta360 X6 Action Follow Camera (reads fresh liveSkier) */}
      <AlpineCamera />

      {/* 3. Texel-Snapped Sunset Lighting & Shadow Rig (reads fresh liveSkier) */}
      <AlpineLightingRig />

      {/* 4. 360° Altay Sunset Panorama Sky Dome (reads fresh camera.position) */}
      <AlpinePanorama />

      {/* 5. Continuous 2,600m Corduroy Groomed Piste & Flanking Canyon Slopes */}
      <AlpineTerrain />

      {/* 6. Safety B-Netting, Snow Cannons, Gondola Lift, Spruces & Finish Plaza */}
      <AlpineLandmarks />

      {/* 7. Jump Ramps, Christmas Gifts, Pedestrians & Buff Auras (reads fresh camera & liveSkier) */}
      <SlopeInteractiveProps />

      {/* 8. Fellow AI Riders & Snow Marks (reads fresh camera & liveSkier) */}
      <FellowRiders />

      {/* 9. GPU Windblown Snow Dust (reads fresh camera.position) */}
      <AlpineSnowDust />
    </>
  );
}
