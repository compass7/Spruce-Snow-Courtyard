import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createAlpineSkyMaterial } from '../shaders/alpineSkyShader';
import { LIGHTING_PRESETS } from '../types';
import { liveSkier, useMontBlancStore } from '../store';
import { transitionRuntime } from '../../store/useAppModeStore';

/**
 * 360° Altay Sunset Panorama Sky Dome following the snowboarder seamlessly across the 2,600m descent.
 * Reuses our generated photorealistic sunset & blue-hour mountain horizon panoramas!
 */
export function AlpinePanorama() {
  const lightingKey = useMontBlancStore((s) => s.lighting);
  const lighting = LIGHTING_PRESETS[lightingKey];
  const { camera } = useThree();
  const skyRef = useRef<THREE.Mesh>(null);

  const [duskTex, nightTex] = useLoader(THREE.TextureLoader, [
    `${import.meta.env.BASE_URL}textures/courtyard-horizon-dusk.jpg`,
    `${import.meta.env.BASE_URL}textures/courtyard-horizon-bluehour.jpg`,
  ]);

  useEffect(() => {
    [duskTex, nightTex].forEach((tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.MirroredRepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
    });
  }, [duskTex, nightTex]);

  const skyMaterial = useMemo(
    () => createAlpineSkyMaterial(LIGHTING_PRESETS.alpenglow, duskTex, nightTex),
    [duskTex, nightTex],
  );

  useFrame((state) => {
    if (transitionRuntime.activeScene !== 'ski') return;

    if (skyRef.current) {
      skyRef.current.position.copy(camera.position);
    }

    const u = skyMaterial.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uSunDir.value.set(...lighting.sunDirection).normalize();
    u.uZenithColor.value.set(lighting.zenithColor);
    u.uMidSkyColor.value.set(lighting.midSkyColor);
    u.uHorizonColor.value.set(lighting.horizonColor);
    u.uSunColor.value.set(lighting.sunColor);
    u.uIsSunset.value = lighting.isSunsetMode ? 1.0 : 0.0;
    u.uIsNight.value = lighting.id === 'aurora' ? 1.0 : 0.0;
    u.uValleyShade.value = liveSkier.valleyShade;
  });

  return (
    <mesh ref={skyRef} material={skyMaterial} frustumCulled={false} renderOrder={-10}>
      <sphereGeometry args={[1200, 48, 32]} />
    </mesh>
  );
}
