import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getCourseCenterX, getPisteHalfWidth, getTerrainHeight } from '../terrain';
import { COURSE_LENGTH, LIGHTING_PRESETS } from '../types';
import { useMontBlancStore } from '../store';
import { transitionRuntime } from '../../store/useAppModeStore';

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Merged 4-tier slightly irregular evergreen spruce crown (1 draw call via InstancedMesh!) */
function createLayeredSpruceCrownGeometry(): THREE.BufferGeometry {
  const tiers = [
    { rTop: 0.25, rBot: 1.0, h: 0.42, y: 0.24, rot: 0.0 },
    { rTop: 0.2, rBot: 0.82, h: 0.36, y: 0.46, rot: 0.42 },
    { rTop: 0.14, rBot: 0.62, h: 0.32, y: 0.66, rot: 0.95 },
    { rTop: 0.02, rBot: 0.4, h: 0.28, y: 0.85, rot: 1.55 },
  ];
  const parts = tiers.map((t) => {
    const g = new THREE.CylinderGeometry(t.rTop, t.rBot, t.h, 8);
    g.rotateY(t.rot);
    // Subtle scalloped edge displacement for organic pine boughs
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y < 0) {
        const ang = Math.atan2(z, x);
        const wave = 0.88 + 0.2 * Math.sin(ang * 4.0 + t.rot * 2.0);
        pos.setXYZ(i, x * wave, y - (wave - 0.88) * 0.12, z * wave);
      }
    }
    g.translate(0, t.y, 0);
    g.computeVertexNormals();
    return g;
  });
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** Matching 4-tier snow-cap mantle sitting cleanly atop the spruce crown tiers */
function createLayeredSpruceSnowGeometry(): THREE.BufferGeometry {
  const tiers = [
    { rTop: 0.2, rBot: 0.94, h: 0.16, y: 0.36, rot: 0.0 },
    { rTop: 0.16, rBot: 0.76, h: 0.14, y: 0.56, rot: 0.42 },
    { rTop: 0.11, rBot: 0.57, h: 0.13, y: 0.74, rot: 0.95 },
    { rTop: 0.02, rBot: 0.35, h: 0.12, y: 0.92, rot: 1.55 },
  ];
  const parts = tiers.map((t) => {
    const g = new THREE.CylinderGeometry(t.rTop, t.rBot, t.h, 8);
    g.rotateY(t.rot);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y < 0) {
        const ang = Math.atan2(z, x);
        const wave = 0.86 + 0.2 * Math.sin(ang * 4.0 + t.rot * 2.0);
        pos.setXYZ(i, x * wave, y - (wave - 0.86) * 0.1, z * wave);
      }
    }
    g.translate(0, t.y, 0);
    g.computeVertexNormals();
    return g;
  });
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

function createPennantFlagGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.85, -0.2);
  shape.lineTo(0, -0.44);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Snow-Laden Alpine Spruces & Festive Slope-Side Decorations for the 2,600m Altay Ski Run.
 * 100% InstancedMesh — minimal draw calls, strictly placed outside the orange B-netting,
 * keeping the golden left sunset sightline completely clear at Summit Launch!
 */
export function SlopeSpruceAndDecor() {
  const lightingKey = useMontBlancStore((s) => s.lighting);
  const lighting = LIGHTING_PRESETS[lightingKey];

  const trunksRef = useRef<THREE.InstancedMesh>(null);
  const crownsRef = useRef<THREE.InstancedMesh>(null);
  const snowsRef = useRef<THREE.InstancedMesh>(null);
  const lanternPostsRef = useRef<THREE.InstancedMesh>(null);
  const lanternBulbsRef = useRef<THREE.InstancedMesh>(null);
  const lanternCapsRef = useRef<THREE.InstancedMesh>(null);
  const flagPolesRef = useRef<THREE.InstancedMesh>(null);
  const flagsRef = useRef<THREE.InstancedMesh>(null);
  const fairyBulbsRef = useRef<THREE.InstancedMesh>(null);
  const baublesRef = useRef<THREE.InstancedMesh>(null);
  const starsRef = useRef<THREE.InstancedMesh>(null);

  const crownGeo = useMemo(() => createLayeredSpruceCrownGeometry(), []);
  const snowGeo = useMemo(() => createLayeredSpruceSnowGeometry(), []);
  const flagGeo = useMemo(() => createPennantFlagGeometry(), []);

  // Deterministic placement of spruces, warm lanterns, alpine pennant flags, and festive trees
  const data = useMemo(() => {
    const rng = seededRand(20261225);

    const trees: { x: number; y: number; z: number; h: number; r: number; rotY: number; shade: number; festive: boolean }[] = [];
    const lanterns: { x: number; y: number; z: number }[] = [];
    const flags: { x: number; y: number; z: number; side: number; colorHex: string }[] = [];
    const fairyBulbs: { x: number; y: number; z: number; phase: number; scale: number }[] = [];
    const baubles: { x: number; y: number; z: number; colorHex: string; scale: number }[] = [];
    const stars: { x: number; y: number; z: number; scale: number }[] = [];

    const baublePalette = ['#d62839', '#eab308', '#f59e0b', '#be123c'];

    // 1. Roadside framing snow-laden spruces along BOTH sides (z: -16 -> -2580)
    let stepIdx = 0;
    for (let d = 16; d <= COURSE_LENGTH - 20; d += 18 + Math.floor(rng() * 12)) {
      const z = -d;
      const cx = getCourseCenterX(z);
      const hw = getPisteHalfWidth(z);

      for (const side of [-1, 1]) {
        // Keep a slim left gap right at launch so the golden sunset sun stays unobstructed
        const extraLeftGap = side === -1 && d < 55 ? 4.2 : 0;
        const offset = hw + 2.6 + extraLeftGap + rng() * 5.8;
        const x = cx + side * offset;
        const y = getTerrainHeight(x, z) - 0.25;
        const h = (d < 65 ? 6.0 : 6.8) + rng() * 5.2;
        const r = h * (0.29 + rng() * 0.08);
        const isFestive = stepIdx % 2 === 0 && offset < hw + 13;

        trees.push({
          x,
          y,
          z,
          h,
          r,
          rotY: rng() * Math.PI * 2,
          shade: 0.78 + rng() * 0.34,
          festive: isFestive,
        });

        // Decorate prominent roadside spruces with warm fairy bulbs, baubles, and golden star topper!
        if (isFestive) {
          stars.push({ x, y: y + h * 1.03, z, scale: 0.24 + rng() * 0.1 });
          const bulbCount = d < 350 ? 18 : 10;
          for (let b = 0; b < bulbCount; b++) {
            const f = b / bulbCount;
            const s = 0.22 + f * 0.68;
            const ang = f * Math.PI * 6.0 + stepIdx;
            const br = r * (1 - s * 0.82) * 0.94;
            fairyBulbs.push({
              x: x + Math.cos(ang) * br,
              y: y + h * s,
              z: z + Math.sin(ang) * br,
              phase: rng() * Math.PI * 2,
              scale: 0.09 + rng() * 0.05,
            });
          }
          const baubleCount = d < 350 ? 6 : 3;
          for (let o = 0; o < baubleCount; o++) {
            const s = 0.28 + rng() * 0.48;
            const ang = rng() * Math.PI * 2;
            const br = r * (1 - s * 0.82) * 0.92;
            baubles.push({
              x: x + Math.cos(ang) * br,
              y: y + h * s,
              z: z + Math.sin(ang) * br,
              colorHex: baublePalette[(stepIdx + o) % baublePalette.length],
              scale: 0.16 + rng() * 0.06,
            });
          }
        }
      }
      stepIdx++;
    }

    // 2. Outer backdrop spruce forest line for alpine depth
    for (let i = 0; i < 110; i++) {
      const d = 55 + rng() * (COURSE_LENGTH - 95);
      const z = -d;
      const cx = getCourseCenterX(z);
      const hw = getPisteHalfWidth(z);
      const side = rng() > 0.5 ? 1 : -1;
      const offset = hw + 14 + rng() * 28;
      const x = cx + side * offset;
      const y = getTerrainHeight(x, z) - 0.35;
      const h = 7.5 + rng() * 7.2;
      const r = h * (0.28 + rng() * 0.08);
      trees.push({
        x,
        y,
        z,
        h,
        r,
        rotY: rng() * Math.PI * 2,
        shade: 0.65 + rng() * 0.32,
        festive: false,
      });
    }

    // 3. Festive Warm Timber Slope Lanterns lining both sides right outside the red netting
    for (let d = 14; d <= COURSE_LENGTH - 40; d += 44) {
      const z = -d;
      const cx = getCourseCenterX(z);
      const hw = getPisteHalfWidth(z);
      for (const side of [-1, 1]) {
        const x = cx + side * (hw + 1.35);
        const y = getTerrainHeight(x, z) - 0.1;
        lanterns.push({ x, y, z });
      }
    }

    // 4. Festive Alternating Red & Gold Alpine Pennant Flags along the netting edges
    let fIdx = 0;
    for (let d = 12; d <= COURSE_LENGTH - 30; d += 26) {
      const z = -d;
      const cx = getCourseCenterX(z);
      const hw = getPisteHalfWidth(z);
      for (const side of [-1, 1]) {
        const x = cx + side * (hw + 0.55);
        const y = getTerrainHeight(x, z) - 0.08;
        flags.push({
          x,
          y,
          z,
          side,
          colorHex: fIdx % 2 === 0 ? '#e63946' : '#f4b942',
        });
      }
      fIdx++;
    }

    return { trees, lanterns, flags, fairyBulbs, baubles, stars };
  }, []);

  // Populate static InstancedMeshes once
  useEffect(() => {
    if (trunksRef.current && crownsRef.current && snowsRef.current) {
      data.trees.forEach((tr, i) => {
        // Trunk
        _dummy.position.set(tr.x, tr.y + tr.h * 0.22, tr.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(tr.r * 0.1, tr.h * 0.44, tr.r * 0.1);
        _dummy.updateMatrix();
        trunksRef.current!.setMatrixAt(i, _dummy.matrix);

        // Layered evergreen crown
        _dummy.position.set(tr.x, tr.y, tr.z);
        _dummy.rotation.set(0, tr.rotY, 0);
        _dummy.scale.set(tr.r, tr.h, tr.r);
        _dummy.updateMatrix();
        crownsRef.current!.setMatrixAt(i, _dummy.matrix);
        _col.setRGB(0.14 * tr.shade, 0.3 * tr.shade, 0.22 * tr.shade);
        crownsRef.current!.setColorAt(i, _col);

        // Matching snow caps
        snowsRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      trunksRef.current.instanceMatrix.needsUpdate = true;
      crownsRef.current.instanceMatrix.needsUpdate = true;
      if (crownsRef.current.instanceColor) crownsRef.current.instanceColor.needsUpdate = true;
      snowsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lanternPostsRef.current && lanternBulbsRef.current && lanternCapsRef.current) {
      data.lanterns.forEach((lp, i) => {
        _dummy.position.set(lp.x, lp.y + 1.35, lp.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lanternPostsRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(lp.x, lp.y + 2.75, lp.z);
        _dummy.updateMatrix();
        lanternBulbsRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(lp.x, lp.y + 3.04, lp.z);
        _dummy.scale.set(1.0, 0.65, 1.0);
        _dummy.updateMatrix();
        lanternCapsRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      lanternPostsRef.current.instanceMatrix.needsUpdate = true;
      lanternBulbsRef.current.instanceMatrix.needsUpdate = true;
      lanternCapsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (flagPolesRef.current && flagsRef.current) {
      data.flags.forEach((fl, i) => {
        _dummy.position.set(fl.x, fl.y + 1.3, fl.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        flagPolesRef.current!.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(fl.x, fl.y + 2.55, fl.z);
        _dummy.rotation.set(0, fl.side > 0 ? 0.25 : Math.PI - 0.25, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        flagsRef.current!.setMatrixAt(i, _dummy.matrix);
        _col.set(fl.colorHex);
        flagsRef.current!.setColorAt(i, _col);
      });
      flagPolesRef.current.instanceMatrix.needsUpdate = true;
      flagsRef.current.instanceMatrix.needsUpdate = true;
      if (flagsRef.current.instanceColor) flagsRef.current.instanceColor.needsUpdate = true;
    }

    if (baublesRef.current && data.baubles.length > 0) {
      data.baubles.forEach((b, i) => {
        _dummy.position.set(b.x, b.y, b.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(b.scale);
        _dummy.updateMatrix();
        baublesRef.current!.setMatrixAt(i, _dummy.matrix);
        _col.set(b.colorHex);
        baublesRef.current!.setColorAt(i, _col);
      });
      baublesRef.current.instanceMatrix.needsUpdate = true;
      if (baublesRef.current.instanceColor) baublesRef.current.instanceColor.needsUpdate = true;
    }

    if (starsRef.current && data.stars.length > 0) {
      data.stars.forEach((s, i) => {
        _dummy.position.set(s.x, s.y, s.z);
        _dummy.rotation.set(0, i * 0.7, 0);
        _dummy.scale.setScalar(s.scale);
        _dummy.updateMatrix();
        starsRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      starsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [data]);

  // Gentle festive twinkle on the roadside Christmas tree bulbs
  useFrame((state) => {
    if (transitionRuntime.activeScene !== 'ski' || !fairyBulbsRef.current) return;
    const t = state.clock.elapsedTime;
    const glowBase = lighting.id === 'summit' ? 1.15 : 2.3;
    for (let i = 0; i < data.fairyBulbs.length; i++) {
      const fb = data.fairyBulbs[i];
      const twinkle = 0.62 + 0.38 * Math.sin(t * 3.2 + fb.phase);
      _dummy.position.set(fb.x, fb.y, fb.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(fb.scale * (0.85 + 0.25 * twinkle));
      _dummy.updateMatrix();
      fairyBulbsRef.current.setMatrixAt(i, _dummy.matrix);
      _col.setRGB(1.0 * glowBase * twinkle, 0.78 * glowBase * twinkle, 0.36 * glowBase * twinkle);
      fairyBulbsRef.current.setColorAt(i, _col);
    }
    fairyBulbsRef.current.instanceMatrix.needsUpdate = true;
    if (fairyBulbsRef.current.instanceColor) fairyBulbsRef.current.instanceColor.needsUpdate = true;
  });

  const snowTint =
    lighting.id === 'aurora' ? '#8fb3eb' : lighting.isSunsetMode ? '#f2dfe4' : '#f4f8ff';

  return (
    <group>
      {/* 1. Snow-Laden Alpine Spruces along BOTH sides (frustumCulled=false: slope sits at y≈620m, far from origin!) */}
      <instancedMesh ref={trunksRef} args={[undefined, undefined, data.trees.length]} frustumCulled={false} castShadow>
        <cylinderGeometry args={[0.35, 0.55, 1.0, 6]} />
        <meshStandardMaterial color="#4a3527" roughness={0.94} />
      </instancedMesh>
      <instancedMesh ref={crownsRef} args={[crownGeo, undefined, data.trees.length]} frustumCulled={false} castShadow receiveShadow>
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={snowsRef} args={[snowGeo, undefined, data.trees.length]} frustumCulled={false} receiveShadow>
        <meshStandardMaterial color={snowTint} roughness={0.86} />
      </instancedMesh>

      {/* 2. Festive Timber Slope Lanterns lining both sides */}
      <instancedMesh ref={lanternPostsRef} args={[undefined, undefined, data.lanterns.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.07, 0.1, 2.7, 6]} />
        <meshStandardMaterial color="#593c28" roughness={0.82} />
      </instancedMesh>
      <instancedMesh ref={lanternBulbsRef} args={[undefined, undefined, data.lanterns.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.18, 0.16, 0.42, 8]} />
        <meshBasicMaterial color={[2.8, 2.05, 0.9]} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={lanternCapsRef} args={[undefined, undefined, data.lanterns.length]} frustumCulled={false}>
        <sphereGeometry args={[0.26, 10, 7]} />
        <meshStandardMaterial color={snowTint} roughness={0.85} />
      </instancedMesh>

      {/* 3. Alternating Red & Gold Alpine Pennant Flags */}
      <instancedMesh ref={flagPolesRef} args={[undefined, undefined, data.flags.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.03, 0.04, 2.6, 5]} />
        <meshStandardMaterial color="#2b2f3a" roughness={0.65} />
      </instancedMesh>
      <instancedMesh ref={flagsRef} args={[flagGeo, undefined, data.flags.length]} frustumCulled={false}>
        <meshStandardMaterial side={THREE.DoubleSide} roughness={0.65} />
      </instancedMesh>

      {/* 4. Festive Tree Lights, Baubles & Golden Stars (0 extra PointLights!) */}
      <instancedMesh ref={fairyBulbsRef} args={[undefined, undefined, data.fairyBulbs.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={baublesRef} args={[undefined, undefined, data.baubles.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshStandardMaterial roughness={0.18} metalness={0.82} />
      </instancedMesh>
      <instancedMesh ref={starsRef} args={[undefined, undefined, data.stars.length]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color={[2.8, 2.1, 0.9]} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}
