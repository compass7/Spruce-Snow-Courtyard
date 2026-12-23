import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useLoader } from '@react-three/fiber';
import { createSkyMaterial } from '../../shaders/skyShader';
import { createAuroraMaterial } from '../../shaders/auroraShader';
import { envRuntime, useWorldStore } from '../../store/useWorldStore';
import { transitionRuntime } from '../../store/useAppModeStore';
import { damp, smoothstep } from '../../utils/math';

function buildCurvedRibbonGeometry(width: number, height: number, arcRadius: number) {
  const geo = new THREE.PlaneGeometry(width, height, 64, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const angle = (x / width) * Math.PI * 0.72;
    const curvedX = Math.sin(angle) * arcRadius;
    const curvedZ = -Math.cos(angle) * arcRadius + arcRadius * 0.35;
    const archY = y + Math.cos(angle * 1.4) * 8;
    pos.setXYZ(i, curvedX, archY, curvedZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Photorealistic Panoramic Blue Hour / Alpenglow Mountain-Forest Sky Dome
 * + delicate northern aurora curtains at deep midnight.
 */
export function SkyAndAurora() {
  const groupRef = useRef<THREE.Group>(null);
  const auroraBoostRef = useRef(0);

  const [blueHourTex, duskTex] = useLoader(THREE.TextureLoader, [
    `${import.meta.env.BASE_URL}textures/courtyard-horizon-bluehour.jpg`,
    `${import.meta.env.BASE_URL}textures/courtyard-horizon-dusk.jpg`,
  ]);

  useEffect(() => {
    [blueHourTex, duskTex].forEach((tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.MirroredRepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
    });
  }, [blueHourTex, duskTex]);

  const skyMaterial = useMemo(
    () => createSkyMaterial(blueHourTex, duskTex),
    [blueHourTex, duskTex],
  );
  const auroraMats = useMemo(
    () => [createAuroraMaterial(0.0), createAuroraMaterial(2.6), createAuroraMaterial(5.1)],
    [],
  );

  const ribbonGeos = useMemo(
    () => [
      buildCurvedRibbonGeometry(250, 52, 165),
      buildCurvedRibbonGeometry(210, 42, 140),
      buildCurvedRibbonGeometry(185, 36, 180),
    ],
    [],
  );

  useFrame((state, rawDt) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    const dn = envRuntime.dayNight;
    const hour = envRuntime.effectiveTime;
    const preset = useWorldStore.getState().cameraPreset;

    if (groupRef.current) {
      groupRef.current.position.set(0, 0, 0);
    }

    // Smooth time-of-day blending across our Blue Hour & Alpenglow panoramas
    const duskPeak = Math.max(
      1 - Math.min(1, Math.abs(hour - 17.4) / 2.1),
      1 - Math.min(1, Math.abs(hour - 6.6) / 1.9),
    );
    const dayPeak = smoothstep(8.2, 10.5, hour) * (1 - smoothstep(15.2, 17.2, hour));
    const midnightPeak =
      Math.max(smoothstep(21.2, 23.0, hour), 1 - smoothstep(2.5, 5.0, hour));

    skyMaterial.uniforms.uDuskWeight.value = duskPeak;
    skyMaterial.uniforms.uDayWeight.value = dayPeak;
    skyMaterial.uniforms.uMidnightWeight.value = midnightPeak;
    skyMaterial.uniforms.uZenithColor.value.copy(dn.zenith);
    skyMaterial.uniforms.uMidColor.value.copy(dn.midSky);
    skyMaterial.uniforms.uHorizonColor.value.copy(dn.horizon);
    skyMaterial.uniforms.uSunDir.value.copy(dn.sunDirection);
    skyMaterial.uniforms.uSunColor.value.copy(dn.sunColor);
    skyMaterial.uniforms.uStarFactor.value = midnightPeak * 0.85;
    skyMaterial.uniforms.uTime.value = t;

    // Show ethereal emerald-teal aurora automatically in Overview Panorama (Concept 03!) and Aurora view at night!
    const targetPresetAurora =
      dn.nightFactor > 0.35
        ? preset === 'aurora'
          ? 0.92
          : preset === 'overview'
            ? 0.62
            : 0.0
        : 0.0;
    auroraBoostRef.current = damp(auroraBoostRef.current, targetPresetAurora, 3.2, dt);

    const auroraStrength = Math.max(dn.auroraBaseFactor * 0.72, auroraBoostRef.current);
    for (let i = 0; i < auroraMats.length; i++) {
      auroraMats[i].uniforms.uTime.value = t;
      auroraMats[i].uniforms.uIntensity.value =
        auroraStrength * (i === 0 ? 1.0 : i === 1 ? 0.68 : 0.48);
    }
  });

  return (
    <group ref={groupRef}>
      <mesh material={skyMaterial} renderOrder={-2}>
        <sphereGeometry args={[320, 48, 32]} />
      </mesh>

      <group position={[0, 46, -42]}>
        <mesh geometry={ribbonGeos[0]} material={auroraMats[0]} position={[0, 6, 0]} />
        <mesh
          geometry={ribbonGeos[1]}
          material={auroraMats[1]}
          position={[18, 16, -24]}
          rotation={[0, 0.24, 0.05]}
        />
        <mesh
          geometry={ribbonGeos[2]}
          material={auroraMats[2]}
          position={[-22, 2, -12]}
          rotation={[0, -0.28, -0.04]}
        />
      </group>
    </group>
  );
}
