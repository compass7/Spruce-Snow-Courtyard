import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { envRuntime, requestShadowUpdate, useWorldStore } from '../../store/useWorldStore';
import { transitionRuntime } from '../../store/useAppModeStore';

/**
 * Courtyard global skylight & moon/sun directional shadows.
 * Tightly focused shadow frustum around the wooden fence, Hero Christmas Spruce,
 * Snow-Mushroom Gazebo, and snowbanks for crisp velvety blue twilight shadows.
 */
export function DynamicLights() {
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const auroraFillRef = useRef<THREE.DirectionalLight>(null);
  const quality = useWorldStore((s) => s.quality);

  const shadowMapSize = quality === 'high' ? 2048 : quality === 'medium' ? 1024 : 512;
  const lastDirRef = useRef(new THREE.Vector3(NaN, NaN, NaN));

  useEffect(() => {
    requestShadowUpdate(3);
  }, [quality]);

  useFrame(() => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    const dn = envRuntime.dayNight;

    // Focus shadow frustum squarely on the courtyard & midground architecture
    const focusX = 2.0;
    const focusY = 1.0;
    const focusZ = 2.0;

    if (dirLightRef.current) {
      dirLightRef.current.color.copy(dn.sunColor);
      dirLightRef.current.intensity = dn.sunIntensity;
      if (lastDirRef.current.distanceToSquared(dn.lightDirection) > 1e-8) {
        lastDirRef.current.copy(dn.lightDirection);
        dirLightRef.current.position.set(
          focusX + dn.lightDirection.x * 46,
          focusY + dn.lightDirection.y * 46,
          focusZ + dn.lightDirection.z * 46,
        );
        dirLightRef.current.target.position.set(focusX, focusY, focusZ);
        dirLightRef.current.target.updateMatrixWorld();
      }
    }

    if (hemiLightRef.current) {
      hemiLightRef.current.color.copy(dn.hemiSky);
      hemiLightRef.current.groundColor.copy(dn.hemiGround);
      hemiLightRef.current.intensity = dn.hemiIntensity;
    }

    if (auroraFillRef.current) {
      auroraFillRef.current.intensity = dn.auroraBaseFactor * 0.28;
      auroraFillRef.current.position.set(-8, 36, -42);
    }
  });

  return (
    <>
      <hemisphereLight ref={hemiLightRef} args={['#3b6cc4', '#1b3570', 1.02]} />
      <directionalLight
        ref={dirLightRef}
        castShadow={quality !== 'low'}
        intensity={0.58}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-near={5}
        shadow-camera-far={120}
        shadow-camera-left={-26}
        shadow-camera-right={26}
        shadow-camera-top={26}
        shadow-camera-bottom={-26}
        shadow-bias={-0.00045}
        shadow-normalBias={0.035}
      />
      <directionalLight ref={auroraFillRef} color="#3ee8a8" intensity={0} />
    </>
  );
}
