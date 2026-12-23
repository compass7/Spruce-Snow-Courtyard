import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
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
import { useWorldStore } from '../../store/useWorldStore';
import { transitionRuntime } from '../../store/useAppModeStore';

/**
 * Continuous High-Resolution 2,600m Alpine Piste & Flanking Snow Canyon Walls:
 * - Adaptive longitudinal/lateral subdivision concentrating dense smooth vertices across
 *   the playable groomed piste & pushed snow berms while spanning ±118m flanking slopes.
 * - Pre-bakes two-scale valley concavity sky occlusion (matching Snow Courtyard terrain)
 *   and cumulative course arc-length UVs so corduroy ridges follow every S-curve naturally.
 */
export function AlpineTerrain() {
  const lightingKey = useMontBlancStore((s) => s.lighting);
  const lighting = LIGHTING_PRESETS[lightingKey];
  const low = useWorldStore((s) => s.quality === 'low');

  const { material, uniforms } = useMemo(
    () => createSnowTerrainMaterial(LIGHTING_PRESETS.alpenglow),
    [],
  );

  useEffect(() => () => material.dispose(), [material]);

  const geometry = useMemo(() => {
    const segX = low ? 68 : 92;
    const segZ = low ? 480 : 760;
    const zStart = 55;
    const zEnd = -(COURSE_LENGTH + 185);
    const halfSpanX = 118;

    const stride = segX + 1;
    const vertCount = stride * (segZ + 1);
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const detail = new Float32Array(vertCount * 4);
    const dxRow = new Float32Array(stride);

    for (let ix = 0; ix <= segX; ix++) {
      const u = (ix / segX) * 2 - 1;
      const au = Math.abs(u);
      // Dense sampling inside groomed piste & snow berm edge, sweeping smoothly to ±118m
      dxRow[ix] = Math.sign(u) * (au * 0.22 + Math.pow(au, 2.25) * 0.78) * halfSpanX;
    }

    const zCoords = new Float32Array(segZ + 1);
    let arcS = 0;
    let prevCx = getCourseCenterX(zStart);
    let prevZ = zStart;

    let ptr = 0;
    let uvPtr = 0;
    let detPtr = 0;

    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ;
      const z = zStart + (zEnd - zStart) * tz;
      zCoords[iz] = z;
      const cx = getCourseCenterX(z);
      if (iz > 0) {
        arcS += Math.hypot(cx - prevCx, z - prevZ);
      }
      prevCx = cx;
      prevZ = z;

      const halfW = getPisteHalfWidth(z);
      const spineY = getBaseSpineY(z);
      const valleyShade = getValleyShadeFactor(z);

      for (let ix = 0; ix <= segX; ix++) {
        const dx = dxRow[ix];
        const x = cx + dx;
        const y = getTerrainHeight(x, z);

        positions[ptr++] = x;
        positions[ptr++] = y;
        positions[ptr++] = z;

        // Store course-aligned local coordinates (lateral dx, cumulative arc length) for corduroy & carve grooves
        uvs[uvPtr++] = dx;
        uvs[uvPtr++] = arcS;

        detail[detPtr++] = Math.abs(dx) / halfW;
        detail[detPtr++] = Math.max(0, y - spineY);
        detail[detPtr++] = valleyShade;
        detail[detPtr++] = 1.0; // placeholder for baked concavity AO
      }
    }

    // Two-scale concavity sky occlusion (same hollow() estimator used in Snow Courtyard terrain)
    const getY = (k: number) => positions[k * 3 + 1];
    const hollowX = (k: number, ix: number, step: number) => {
      const y = getY(k);
      const spanL = Math.max(0.2, dxRow[ix] - dxRow[ix - step]);
      const spanR = Math.max(0.2, dxRow[ix + step] - dxRow[ix]);
      const a = (getY(k - step) - y) / spanL;
      const b = (getY(k + step) - y) / spanR;
      return Math.max(0, Math.atan(a) + Math.atan(b));
    };
    const hollowZ = (k: number, iz: number, step: number) => {
      const y = getY(k);
      const spanA = Math.max(0.2, Math.abs(zCoords[iz] - zCoords[iz - step]));
      const spanB = Math.max(0.2, Math.abs(zCoords[iz + step] - zCoords[iz]));
      const a = (getY(k - step * stride) - y) / spanA;
      const b = (getY(k + step * stride) - y) / spanB;
      return Math.max(0, Math.atan(a) + Math.atan(b));
    };

    for (let iz = 4; iz <= segZ - 4; iz++) {
      for (let ix = 4; ix <= segX - 4; ix++) {
        const k = iz * stride + ix;
        const small = hollowX(k, ix, 2) + hollowZ(k, iz, 2);
        const wide = hollowX(k, ix, 4) + hollowZ(k, iz, 4);
        detail[k * 4 + 3] = Math.max(0.64, 1.0 - 0.11 * small - 0.16 * wide);
      }
    }

    const indices = new Uint32Array(segX * segZ * 6);
    let idxPtr = 0;
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * stride + ix;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices[idxPtr++] = a;
        indices[idxPtr++] = b;
        indices[idxPtr++] = c;
        indices[idxPtr++] = b;
        indices[idxPtr++] = d;
        indices[idxPtr++] = c;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aTerrainDetail', new THREE.BufferAttribute(detail, 4));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeVertexNormals();
    return geo;
  }, [low]);

  useEffect(() => () => geometry.dispose(), [geometry]);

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
