import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getCourseCenterX, getPisteHalfWidth, getTerrainHeight } from '../terrain';
import { COURSE_LENGTH, LIGHTING_PRESETS } from '../types';
import { useMontBlancStore } from '../store';
import { transitionRuntime } from '../../store/useAppModeStore';
import { createSeededRandom } from '../../utils/math';
import {
  AlpineSprucePrototype,
  createAlpineSpruceMaterials,
  getAlpineSprucePrototype,
} from './alpineSpruceGeometry';

const _dummy = new THREE.Object3D();

interface TreeInstance {
  x: number;
  y: number;
  z: number;
  h: number;
  widthScale: number;
  rotY: number;
  tiltX: number;
  tiltZ: number;
}

const SECTOR_COUNT = 5;

/**
 * Computes slope-safe base Y so trunks & lowest boughs always stay rooted inside steep canyon walls.
 */
function getGroundedTreeY(x: number, z: number, r: number): number {
  const probe = Math.min(1.6, r * 0.42);
  const hC = getTerrainHeight(x, z);
  const hL = getTerrainHeight(x - probe, z);
  const hR = getTerrainHeight(x + probe, z);
  const hF = getTerrainHeight(x, z - probe);
  const hB = getTerrainHeight(x, z + probe);
  return Math.min(hC, hL, hR, hF, hB) - 0.28;
}

function SpruceSectorGroup({
  trees,
  prototype,
  barkMat,
  foliageMat,
  snowMat,
  castShadow,
}: {
  trees: TreeInstance[];
  prototype: AlpineSprucePrototype;
  barkMat: THREE.MeshStandardMaterial;
  foliageMat: THREE.MeshStandardMaterial;
  snowMat: THREE.MeshStandardMaterial;
  castShadow: boolean;
}) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const foliageRef = useRef<THREE.InstancedMesh>(null);
  const snowRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    if (trees.length === 0) return;
    const meshes = [trunkRef.current, foliageRef.current, snowRef.current];
    for (let i = 0; i < trees.length; i++) {
      const tr = trees[i];
      _dummy.position.set(tr.x, tr.y, tr.z);
      _dummy.rotation.set(tr.tiltX, tr.rotY, tr.tiltZ, 'YXZ');
      _dummy.scale.set(tr.h * tr.widthScale, tr.h, tr.h * tr.widthScale);
      _dummy.updateMatrix();
      for (const m of meshes) {
        if (m) m.setMatrixAt(i, _dummy.matrix);
      }
    }
    for (const m of meshes) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [trees]);

  if (trees.length === 0) return null;

  return (
    <group>
      <instancedMesh
        ref={trunkRef}
        args={[prototype.trunk, barkMat, trees.length]}
        castShadow={castShadow}
        receiveShadow
      />
      {/* Alpha-tested pine needles do not cast real-time shadows to prevent shadow-map strobing */}
      <instancedMesh
        ref={foliageRef}
        args={[prototype.foliage, foliageMat, trees.length]}
        castShadow={false}
        receiveShadow
      />
      {/* Solid 3D snow mantles cast clean, flicker-free tree silhouettes */}
      <instancedMesh
        ref={snowRef}
        args={[prototype.snow, snowMat, trees.length]}
        castShadow={castShadow}
        receiveShadow
      />
    </group>
  );
}

/**
 * Pure Snow-Laden Natural Alpine Spruces framing the 2,600m ski run:
 * - Styled directly after Snow Courtyard's NaturalSnowSpruce (dark velvety needles + fluffy 3D draped snow)
 * - Clean natural alpine mountain feel (no Christmas baubles, stars, fairy lights, flags, or lanterns)
 * - Split into 5 longitudinal Z-sectors with exact bounding spheres for automatic frustum culling
 * - Two-tier LOD: dual-variant detailed spruces near the piste + lightweight snow-dusted spruce groves on outer walls
 */
export function SlopeSpruceAndDecor() {
  const lightingKey = useMontBlancStore((s) => s.lighting);
  const lighting = LIGHTING_PRESETS[lightingKey];

  const nearProtoA = useMemo(() => getAlpineSprucePrototype('near', 0), []);
  const nearProtoB = useMemo(() => getAlpineSprucePrototype('near', 1), []);
  const farProto = useMemo(() => getAlpineSprucePrototype('far', 0), []);

  const mats = useMemo(() => createAlpineSpruceMaterials(LIGHTING_PRESETS.alpenglow), []);
  useEffect(() => () => mats.dispose(), [mats]);

  // Partition near (variant A/B) and far trees into 5 Z-sectors for crisp frustum culling
  const sectors = useMemo(() => {
    const rng = createSeededRandom(20261225);
    const list = Array.from({ length: SECTOR_COUNT }, () => ({
      nearA: [] as TreeInstance[],
      nearB: [] as TreeInstance[],
      far: [] as TreeInstance[],
    }));

    const sectorFor = (z: number) => {
      const frac = Math.max(0, Math.min(0.999, -z / COURSE_LENGTH));
      return Math.floor(frac * SECTOR_COUNT);
    };

    // 1. Roadside framing snow-laden spruces in organic alpine clusters (z: -18 -> -2575)
    let treeCounter = 0;
    for (let d = 18; d <= COURSE_LENGTH - 24; d += 19 + Math.floor(rng() * 14)) {
      const zBase = -d;
      for (const side of [-1, 1]) {
        // Keep the left summit launch horizon completely unobstructed for the golden sunset sun
        if (side === -1 && d < 62) continue;

        // Occasional natural open vista gap so forest rhythm feels organic
        if (d > 80 && rng() < 0.14) continue;

        const clusterSize = rng() < 0.34 ? 2 : 1;
        for (let c = 0; c < clusterSize; c++) {
          const z = zBase + (c === 0 ? 0 : (rng() - 0.5) * 9.5);
          const cx = getCourseCenterX(z);
          const hw = getPisteHalfWidth(z);
          const extraLeftGap = side === -1 && -z < 95 ? 4.5 : 0;
          const offset = hw + 3.0 + extraLeftGap + c * 3.2 + rng() * 7.5;
          const x = cx + side * offset;

          const h = (c === 0 ? 7.6 + rng() * 5.2 : 5.6 + rng() * 4.4) * (-z < 75 ? 0.88 : 1.0);
          const widthScale = 0.88 + rng() * 0.24;
          const y = getGroundedTreeY(x, z, h * 0.275 * widthScale);

          const inst: TreeInstance = {
            x,
            y,
            z,
            h,
            widthScale,
            rotY: rng() * Math.PI * 2,
            tiltX: (rng() - 0.5) * 0.06,
            tiltZ: (rng() - 0.5) * 0.06,
          };

          const sec = list[sectorFor(z)];
          if (treeCounter % 2 === 0) sec.nearA.push(inst);
          else sec.nearB.push(inst);
          treeCounter++;
        }
      }
    }

    // 2. Outer mountain slope snow-spruce forest groves for alpine depth
    for (let g = 0; g < 68; g++) {
      const centerD = 75 + rng() * (COURSE_LENGTH - 125);
      const side = rng() > 0.5 ? 1 : -1;
      const baseOffset = 15 + Math.pow(rng(), 0.85) * 42;
      const groveCount = 2 + Math.floor(rng() * 3);

      for (let k = 0; k < groveCount; k++) {
        const d = Math.max(45, Math.min(COURSE_LENGTH - 25, centerD + (rng() - 0.5) * 28));
        const z = -d;
        const cx = getCourseCenterX(z);
        const hw = getPisteHalfWidth(z);
        const offset = Math.max(14, baseOffset + (rng() - 0.5) * 14);
        const x = cx + side * (hw + offset);

        const h = 8.0 + rng() * 6.8;
        const widthScale = 0.88 + rng() * 0.26;
        const y = getGroundedTreeY(x, z, h * 0.275 * widthScale);

        list[sectorFor(z)].far.push({
          x,
          y,
          z,
          h,
          widthScale,
          rotY: rng() * Math.PI * 2,
          tiltX: (rng() - 0.5) * 0.07,
          tiltZ: (rng() - 0.5) * 0.07,
        });
      }
    }

    return list;
  }, []);

  useFrame(() => {
    if (transitionRuntime.activeScene !== 'ski') return;
    const u = mats.uniforms;
    u.uSunDir.value.set(...lighting.sunDirection).normalize();
    u.uFogColor.value.set(lighting.fogColor);
    u.uShadowTint.value.set(lighting.shadowTint);
    u.uIsSunset.value = lighting.isSunsetMode ? 1.0 : 0.0;
    u.uIsNight.value = lighting.id === 'aurora' ? 1.0 : 0.0;
  });

  return (
    <group>
      {sectors.map((sec, idx) => (
        <group key={idx}>
          <SpruceSectorGroup
            trees={sec.nearA}
            prototype={nearProtoA}
            barkMat={mats.barkMat}
            foliageMat={mats.nearFoliageMat}
            snowMat={mats.snowMantleMat}
            castShadow
          />
          <SpruceSectorGroup
            trees={sec.nearB}
            prototype={nearProtoB}
            barkMat={mats.barkMat}
            foliageMat={mats.nearFoliageMat}
            snowMat={mats.snowMantleMat}
            castShadow
          />
          <SpruceSectorGroup
            trees={sec.far}
            prototype={farProto}
            barkMat={mats.barkMat}
            foliageMat={mats.farFoliageMat}
            snowMat={mats.snowMantleMat}
            castShadow={false}
          />
        </group>
      ))}
    </group>
  );
}
