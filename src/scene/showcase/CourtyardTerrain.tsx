import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { createCourtyardSnowMaterial, updateSnowLight } from '../../shaders/courtyardSnowShader';
import { useWorldStore } from '../../store/useWorldStore';
import { transitionRuntime } from '../../store/useAppModeStore';
import { getCourtyardHeight, pathEdge, pathExtraWidth, rearGateZ, snowmanBase, snowmanScale } from './courtyardHeight';
import { createSeededRandom, smoothstep } from '../../utils/math';

// One continuous grid with most of the samples in the near field. Each
// pair is an end coordinate and the number of intervals up to that point.
function axis(start: number, bands: [number, number][]) {
  const coords = [start];
  for (const [end, count] of bands) {
    for (let i = 1; i <= count; i++) coords.push(start + (end - start) * i / count);
    start = end;
  }
  return coords;
}

// Subdivide the grid through the drift, keeping the original samples elsewhere.
function refineDrift(coords: number[], center: number, low: boolean) {
  const result = [coords[0]];
  const step = (low ? 0.08 : 0.044) * snowmanScale;
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1], b = coords[i];
    if (Math.abs((a + b) / 2 - center) < 1.3 * snowmanScale) {
      const count = Math.ceil((b - a) / step);
      for (let j = 1; j < count; j++) result.push(a + (b - a) * j / count);
    }
    result.push(b);
  }
  return result;
}

function makeTerrain(low: boolean) {
  const xs = refineDrift(axis(-120, [[-26, 26], [-6, 46], [6, low ? 80 : 152], [23, 56], [120, 26]]), snowmanBase.x, low);
  const zs = refineDrift(axis(-120, [[-37, 24], [-6, 63], [13, low ? 92 : 204], [25, 19], [120, 22]]), snowmanBase.z, low);
  const geo = new THREE.PlaneGeometry(240, 240, xs.length - 1, zs.length - 1);
  const pos = geo.attributes.position;
  const surface = geo.attributes.uv;
  const stride = xs.length;
  for (let j = 0; j < zs.length; ++j) {
    const z = zs[j];
    const fade = smoothstep(20, 14.5, z) * smoothstep(rearGateZ - 10, rearGateZ - 4, z);
    for (let i = 0; i < stride; ++i) {
      const k = i + j * stride, x = xs[i];
      pos.setXYZ(k, x, getCourtyardHeight(x, z), z);
      surface.setXY(k, smoothstep(0.26, -0.16, pathEdge(x, z)) * fade, 1);
    }
  }
  // Estimate sky occlusion from changes in slope at two scales. Only
  // valleys trap light, so an uninterrupted plane retains its full value.
  function hollow(k: number, offset: number, axis: number[], i: number, n: number) {
    const y = pos.getY(k);
    const a = (pos.getY(k - offset) - y) / (axis[i] - axis[i - n]);
    const b = (pos.getY(k + offset) - y) / (axis[i + n] - axis[i]);
    return Math.max(0, Math.atan(a) + Math.atan(b));
  }
  for (let j = 6; j < zs.length - 6; j++) {
    for (let i = 6; i < stride - 6; i++) {
      const k = i + j * stride;
      const small = hollow(k, 2, xs, i, 2) + hollow(k, 2 * stride, zs, j, 2);
      const wide = hollow(k, 6, xs, i, 6) + hollow(k, 6 * stride, zs, j, 6);
      surface.setY(k, Math.max(0.61, 1 - 0.12 * small - 0.17 * wide));
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export function CourtyardTerrain() {
  const low = useWorldStore((s) => s.quality === 'low');
  const { material: snowMat, uniforms: snowUniforms } = useMemo(
    () => createCourtyardSnowMaterial('terrain'), [],
  );
  const terrainGeo = useMemo(() => makeTerrain(low), [low]);
  useEffect(() => () => terrainGeo.dispose(), [terrainGeo]);

  // Delicate dry winter meadow twigs poking out of the right/left snowbanks (matches Concept 01!)
  const winterTwigs = useMemo(() => {
    const rng = createSeededRandom(33019);
    const coords: [number, number][] = [
      [1.68, 7.6],
      [2.05, 6.9],
      [1.82, 6.2],
      [-2.1, 7.2],
      [-3.5, 5.1],
      [2.85, 4.0],
      [-5.6, 8.1],
      [5.4, 8.6],
    ];
    return coords.map(([originalX, z]) => {
      const x = originalX + Math.sign(originalX) * pathExtraWidth(z);
      const y = getCourtyardHeight(x, z);
      const stalks = Array.from({ length: 4 + Math.floor(rng() * 4) }, () => ({
        rotX: (rng() - 0.5) * 0.48,
        rotZ: (rng() - 0.5) * 0.48,
        rotY: rng() * Math.PI * 2,
        h: 0.22 + rng() * 0.32,
      }));
      return { pos: [x, y - 0.04, z] as [number, number, number], stalks };
    });
  }, []);

  useFrame((state) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    updateSnowLight(snowUniforms, state.clock.elapsedTime, useWorldStore.getState().cabinLit);
  });

  return (
    <group>
      <mesh geometry={terrainGeo} material={snowMat} receiveShadow />

      <group>
        {winterTwigs.map((cluster, ci) => (
          <group key={ci} position={cluster.pos}>
            {cluster.stalks.map((st, si) => (
              <mesh
                key={si}
                position={[0, st.h * 0.45, 0]}
                rotation={[st.rotX, st.rotY, st.rotZ]}
              >
                <cylinderGeometry args={[0.007, 0.015, st.h, 5]} />
                <meshStandardMaterial color="#4e3c2e" roughness={0.95} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </group>
  );
}
