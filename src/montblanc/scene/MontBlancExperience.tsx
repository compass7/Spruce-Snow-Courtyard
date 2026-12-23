import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AlpinePanorama } from './AlpinePanorama';
import { AlpineTerrain } from './AlpineTerrain';
import { AlpineLandmarks } from './AlpineLandmarks';
import { FellowRiders } from './FellowRiders';
import { AlpineSkier } from './AlpineSkier';
import { AlpineCamera } from './AlpineCamera';
import { AlpineSnowDust } from './AlpineSnowDust';
import { LIGHTING_PRESETS } from '../types';
import { liveSkier, useMontBlancStore } from '../store';
import { transitionRuntime } from '../../store/useAppModeStore';
import { damp } from '../../utils/math';

const _sunlitCol = new THREE.Color('#ffaa6e');
const _valleySunCol = new THREE.Color('#a4b2e6');

/**
 * Master 3D Altay Golden Sunset Snowboard Descent Experience.
 * Dynamically tracks the snowboarder with a crisp low-angle sunset shadow frustum
 * (throwing those iconic 10m cobalt-indigo shadows down the pink snow in Act 1 & 2,
 * then shifting gracefully into velvety twilight valley light in Act 3 & 4!).
 */
export function MontBlancExperience() {
  const lightingKey = useMontBlancStore((s) => s.lighting);
  const lighting = LIGHTING_PRESETS[lightingKey];
  const { gl, scene } = useThree();

  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const sunTargetObj = useMemo(() => new THREE.Object3D(), []);
  const sunDirVec = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, rawDt) => {
    if (transitionRuntime.activeScene !== 'ski') return;

    const dt = Math.min(rawDt, 0.05);
    if (scene.fog !== null) {
      scene.fog = null;
    }
    gl.toneMappingExposure = damp(gl.toneMappingExposure, lighting.exposure, 5.0, dt);

    const shade = lighting.isSunsetMode ? liveSkier.valleyShade : 0;

    if (sunLightRef.current) {
      // Keep low-angle raking sunset sun casting crisp dramatic long blue shadows across the pink piste!
      sunDirVec.set(...lighting.sunDirection).normalize();
      // Slightly lift shadow-casting angle to ~15° so long shadows stay sharp & artifact-free
      const shadowDirY = Math.max(0.24, sunDirVec.y);
      const tx = liveSkier.x;
      const ty = liveSkier.y;
      const tz = liveSkier.z - 10;

      sunTargetObj.position.set(tx, ty, tz);
      sunTargetObj.updateMatrixWorld();

      sunLightRef.current.position.set(
        tx + sunDirVec.x * 85,
        ty + shadowDirY * 85,
        tz + sunDirVec.z * 85,
      );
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

      {/* Low-Angle Golden Sunset Key Light (casts iconic long cobalt-indigo shadows down the pink piste!) */}
      <directionalLight
        ref={sunLightRef}
        color={lighting.sunColor}
        intensity={lighting.sunIntensity}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.00045}
        shadow-normalBias={0.03}
        shadow-camera-near={10}
        shadow-camera-far={220}
        shadow-camera-left={-42}
        shadow-camera-right={42}
        shadow-camera-top={42}
        shadow-camera-bottom={-42}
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

      {/* 360° Altay Sunset Panorama Sky Dome & Low Golden Sun */}
      <AlpinePanorama />

      {/* Continuous 2,600m Corduroy Groomed Piste & Flanking Canyon Slopes */}
      <AlpineTerrain />

      {/* Translucent Orange B-Netting, Backlit Snow Cannons, Overhead Gondola Lift */}
      <AlpineLandmarks />

      {/* Pastel-Blue Cat-Ear Snowboarder, Carving Physics, Board Groove & Backlit Spray */}
      <AlpineSkier />
      <FellowRiders />

      {/* Light GPU Windblown Snow Dust & Drifting Flurries */}
      <AlpineSnowDust />

      {/* Insta360 X6 Action Follow Camera */}
      <AlpineCamera />
    </>
  );
}
