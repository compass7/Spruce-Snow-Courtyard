import { useEffect, useMemo } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getBaseSpineY,
  getCourseCenterX,
  getPisteHalfWidth,
  getTerrainHeight,
  getValleyShadeFactor,
} from '../terrain';
import { createSnowTerrainMaterial } from '../shaders/snowTerrainShader';
import { COURSE_LENGTH, LIGHTING_PRESETS } from '../types';
import { useMontBlancStore } from '../store';
import { transitionRuntime } from '../../store/useAppModeStore';

/**
 * Continuous High-Resolution 2,600m Altay Sunset Groomed Piste & Flanking Canyon Slopes.
 * Concentrates lateral mesh vertices tightly across the playable piste & B-netting shoulders
 * while expanding smoothly out to ±110m flanking mountain walls!
 */
export function AlpineTerrain() {
  const lightingKey = useMontBlancStore((s) => s.lighting);
  const lighting = LIGHTING_PRESETS[lightingKey];

  const [snowAlbedo, snowNormal] = useLoader(THREE.TextureLoader, [
    `${import.meta.env.BASE_URL}textures/courtyard-snow-pbr.jpg`,
    `${import.meta.env.BASE_URL}textures/courtyard-snow-normal.jpg`,
  ]);

  useEffect(() => {
    [snowAlbedo, snowNormal].forEach((tex, idx) => {
      if (idx === 0) tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
    });
  }, [snowAlbedo, snowNormal]);

  const { material, uniforms } = useMemo(
    () => createSnowTerrainMaterial(LIGHTING_PRESETS.alpenglow, snowAlbedo, snowNormal),
    [snowAlbedo, snowNormal],
  );

  // Build continuous 2,840m groomed resort piste + sweeping mountain walls geometry
  const geometry = useMemo(() => {
    const segX = 76;
    const segZ = 340;
    const zStart = 55;
    const zEnd = -(COURSE_LENGTH + 185);
    const halfSpanX = 115;

    const vertCount = (segX + 1) * (segZ + 1);
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const pisteMeta = new Float32Array(vertCount * 3);

    let ptr = 0;
    let uvPtr = 0;
    let metaPtr = 0;

    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ;
      const z = zStart + (zEnd - zStart) * tz;
      const cx = getCourseCenterX(z);
      const halfW = getPisteHalfWidth(z);
      const spineY = getBaseSpineY(z);
      const valleyShade = getValleyShadeFactor(z);

      for (let ix = 0; ix <= segX; ix++) {
        const u = (ix / segX) * 2 - 1; // -1..1
        // Non-linear lateral concentration: dense smooth vertices inside piste, broad coverage out to ±115m
        const dx = Math.sign(u) * (Math.abs(u) * 0.24 + Math.pow(Math.abs(u), 2.15) * 0.76) * halfSpanX;
        const x = cx + dx;
        const y = getTerrainHeight(x, z);

        positions[ptr++] = x;
        positions[ptr++] = y;
        positions[ptr++] = z;

        uvs[uvPtr++] = dx * 0.14;
        uvs[uvPtr++] = z * 0.14;

        pisteMeta[metaPtr++] = Math.abs(dx) / halfW;
        pisteMeta[metaPtr++] = Math.max(0, y - spineY);
        pisteMeta[metaPtr++] = valleyShade;
      }
    }

    const indices: number[] = [];
    const rowStride = segX + 1;
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * rowStride + ix;
        const b = a + 1;
        const c = a + rowStride;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aPisteMeta', new THREE.BufferAttribute(pisteMeta, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useFrame((state) => {
    if (transitionRuntime.activeScene !== 'ski') return;
    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uSunDir.value.set(...lighting.sunDirection).normalize();
    uniforms.uShadowTint.value.set(lighting.shadowTint);
    uniforms.uAlpenglowColor.value.set(lighting.alpenglowColor);
    uniforms.uValleyShadeColor.value.set(lighting.valleyShadeColor);
    uniforms.uFogColor.value.set(lighting.fogColor);
    uniforms.uIsSunset.value = lighting.isSunsetMode ? 1.0 : 0.0;
    uniforms.uIsNight.value = lighting.id === 'aurora' ? 1.0 : 0.0;
  });

  return <mesh geometry={geometry} material={material} receiveShadow />;
}
