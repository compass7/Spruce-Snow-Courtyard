import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getCourseCenterX,
  getFellowRiders,
  getHillsideScrubs,
  getPisteHalfWidth,
  getSnowCannons,
  getTerrainHeight,
  getTrailLamps,
} from '../terrain';
import { COURSE_LENGTH, LIGHTING_PRESETS } from '../types';
import { useMontBlancStore } from '../store';
import { createPowderPuffTexture, createSafetyNetTexture } from '../shaders/snowEffectsShader';
import { SlopeSpruceAndDecor } from './SlopeSpruceAndDecor';
import { transitionRuntime } from '../../store/useAppModeStore';

const _dummy = new THREE.Object3D();

/**
 * Builds continuous 2,600m translucent orange-red ski resort safety B-netting ribbons
 * hugging BOTH left & right edges of the groomed piste (signature visual of the reference video!).
 */
function buildSafetyNetRibbon(side: -1 | 1): {
  geo: THREE.BufferGeometry;
  polePositions: [number, number, number][];
} {
  const stepZ = 7.5;
  const count = Math.floor((COURSE_LENGTH + 40) / stepZ);
  const netH = 1.65;

  const positions = new Float32Array((count + 1) * 2 * 3);
  const uvs = new Float32Array((count + 1) * 2 * 2);
  const indices: number[] = [];
  const polePositions: [number, number, number][] = [];

  for (let i = 0; i <= count; i++) {
    const z = 15 - i * stepZ;
    const cx = getCourseCenterX(z);
    const hw = getPisteHalfWidth(z);
    const x = cx + side * hw;
    const y = getTerrainHeight(x, z);

    const vIdx = i * 6;
    positions[vIdx] = x;
    positions[vIdx + 1] = y - 0.12;
    positions[vIdx + 2] = z;

    positions[vIdx + 3] = x;
    positions[vIdx + 4] = y + netH;
    positions[vIdx + 5] = z;

    const uvIdx = i * 4;
    uvs[uvIdx] = i * 2.2;
    uvs[uvIdx + 1] = 0;
    uvs[uvIdx + 2] = i * 2.2;
    uvs[uvIdx + 3] = 1;

    polePositions.push([x, y, z]);

    if (i < count) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return { geo, polePositions };
}

/**
 * Working Backlit Resort Snow Cannon shooting a dreamy golden-pink mist plume across the slope!
 */
function SnowCannonPlume({
  x,
  z,
  aimX,
  puffTex,
}: {
  x: number;
  z: number;
  aimX: number;
  puffTex: THREE.CanvasTexture;
}) {
  const ptsRef = useRef<THREE.Points>(null);
  const lightingKey = useMontBlancStore((s) => s.lighting);
  const y = useMemo(() => getTerrainHeight(x, z), [x, z]);

  const count = 90;
  const { geo, seeds } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const s = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      s[i * 3] = i / count; // phase offset 0..1
      s[i * 3 + 1] = (Math.random() - 0.5) * 2;
      s[i * 3 + 2] = (Math.random() - 0.5) * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geo: g, seeds: s };
  }, []);

  useFrame((state) => {
    if (transitionRuntime.activeScene !== 'ski' || !ptsRef.current) return;
    const t = state.clock.elapsedTime;
    const attr = ptsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;

    for (let i = 0; i < count; i++) {
      const phase = (t * 0.38 + seeds[i * 3]) % 1;
      const spread = 0.6 + phase * 6.8;
      // Billowing jet arching up & drifting gracefully across the ski run!
      arr[i * 3] = aimX * (1.2 + phase * 24.0) + seeds[i * 3 + 1] * spread * 0.65;
      arr[i * 3 + 1] = 2.4 + Math.sin(phase * Math.PI * 0.78) * 6.2 + seeds[i * 3 + 2] * spread * 0.45;
      arr[i * 3 + 2] = -phase * 9.5 + seeds[i * 3 + 1] * spread * 0.8;
    }
    attr.needsUpdate = true;

    const mat = ptsRef.current.material as THREE.PointsMaterial;
    const isSunset = LIGHTING_PRESETS[lightingKey].isSunsetMode;
    mat.color.set(isSunset ? '#ffccb5' : '#e8f4ff');
  });

  return (
    <group position={[x, y, z]}>
      {/* Orange-Red Resort Fan-Gun Snow Cannon Hardware */}
      <mesh position={[0, 1.0, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.24, 2.0, 8]} />
        <meshStandardMaterial color="#303540" roughness={0.6} metalness={0.6} />
      </mesh>
      <mesh
        position={[aimX * 0.25, 2.15, 0]}
        rotation={[0, 0, aimX > 0 ? -1.15 : 1.15]}
        castShadow
      >
        <cylinderGeometry args={[0.52, 0.44, 1.55, 12]} />
        <meshStandardMaterial color="#e6492d" roughness={0.45} metalness={0.3} />
      </mesh>

      {/* Luminous Backlit Mist Plume Shooting Across the Piste */}
      <points ref={ptsRef} geometry={geo} frustumCulled={false}>
        <pointsMaterial
          map={puffTex}
          color="#ffccb5"
          size={5.8}
          transparent
          opacity={0.34}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
    </group>
  );
}

/**
 * Overhead Diagonal Gondola Lift System across Act 3 Twilight Canyon (matches frames 05, 06, 08!):
 * - Steel lattice lift towers perched on high flanking canyon ridges
 * - Twin dark steel haul cables stretching high overhead across the sunset twilight sky
 * - 14 Animated Gondola Cabins gliding smoothly back & forth above the snowboarder!
 */
function GondolaLiftSystem() {
  const cabinsRef = useRef<THREE.Group>(null);

  const liftLines = useMemo(() => {
    // 2 scenic diagonal aerial gondola crossings spanning Act 3 (1350m..2050m)
    const configs = [
      { zA: -1360, sideA: -1, zB: -1680, sideB: 1, hLift: 24 },
      { zA: -1720, sideA: 1, zB: -2060, sideB: -1, hLift: 23 },
    ];

    return configs.map((cfg) => {
      const xA = getCourseCenterX(cfg.zA) + cfg.sideA * (getPisteHalfWidth(cfg.zA) + 42);
      const yA = getTerrainHeight(xA, cfg.zA) + cfg.hLift;
      const xB = getCourseCenterX(cfg.zB) + cfg.sideB * (getPisteHalfWidth(cfg.zB) + 44);
      const yB = getTerrainHeight(xB, cfg.zB) + cfg.hLift;

      const pA = new THREE.Vector3(xA, yA, cfg.zA);
      const pB = new THREE.Vector3(xB, yB, cfg.zB);

      // Build dual parallel catenary cables (offset laterally by ±2.4m)
      const dir = pB.clone().sub(pA).normalize();
      const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(2.4);

      const makeCable = (offset: THREE.Vector3) => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 16; i++) {
          const t = i / 16;
          const p = pA.clone().lerp(pB, t).add(offset);
          p.y -= Math.sin(t * Math.PI) * 5.2; // Natural steel cable sag!
          pts.push(p);
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        return { curve, geo: new THREE.TubeGeometry(curve, 28, 0.08, 5, false) };
      };

      const cableUp = makeCable(perp);
      const cableDown = makeCable(perp.clone().negate());

      return {
        pA,
        pB,
        groundA: yA - cfg.hLift,
        groundB: yB - cfg.hLift,
        hLift: cfg.hLift,
        cableUp,
        cableDown,
      };
    });
  }, []);

  // Animate 16 gondola cabins gliding smoothly along the twin cables overhead!
  useFrame((state) => {
    if (transitionRuntime.activeScene !== 'ski' || !cabinsRef.current) return;
    const t = state.clock.elapsedTime;
    let idx = 0;
    liftLines.forEach((line, li) => {
      for (let c = 0; c < 4; c++) {
        const uUp = (t * 0.018 + c / 4 + li * 0.13) % 1;
        const pUp = line.cableUp.curve.getPoint(uUp);
        const childUp = cabinsRef.current!.children[idx++];
        if (childUp) childUp.position.copy(pUp);

        const uDown = 1 - ((t * 0.018 + c / 4 + 0.5 + li * 0.21) % 1);
        const pDown = line.cableDown.curve.getPoint(uDown);
        const childDown = cabinsRef.current!.children[idx++];
        if (childDown) childDown.position.copy(pDown);
      }
    });
  });

  return (
    <group>
      {/* Steel Lift Towers & Overhead Twin Haul Cables */}
      {liftLines.map((line, li) => (
        <group key={li}>
          {/* Tower A */}
          <group position={[line.pA.x, line.groundA, line.pA.z]}>
            <mesh position={[0, line.hLift * 0.5, 0]}>
              <cylinderGeometry args={[0.42, 0.85, line.hLift, 6]} />
              <meshStandardMaterial color="#3c4352" roughness={0.7} metalness={0.6} />
            </mesh>
            <mesh position={[0, line.hLift, 0]}>
              <boxGeometry args={[6.4, 0.55, 0.65]} />
              <meshStandardMaterial color="#3c4352" roughness={0.7} metalness={0.6} />
            </mesh>
          </group>
          {/* Tower B */}
          <group position={[line.pB.x, line.groundB, line.pB.z]}>
            <mesh position={[0, line.hLift * 0.5, 0]}>
              <cylinderGeometry args={[0.42, 0.85, line.hLift, 6]} />
              <meshStandardMaterial color="#3c4352" roughness={0.7} metalness={0.6} />
            </mesh>
            <mesh position={[0, line.hLift, 0]}>
              <boxGeometry args={[6.4, 0.55, 0.65]} />
              <meshStandardMaterial color="#3c4352" roughness={0.7} metalness={0.6} />
            </mesh>
          </group>

          {/* Twin Dark Steel Cables Crossing Overhead */}
          <mesh geometry={line.cableUp.geo}>
            <meshBasicMaterial color="#181c26" />
          </mesh>
          <mesh geometry={line.cableDown.geo}>
            <meshBasicMaterial color="#181c26" />
          </mesh>
        </group>
      ))}

      {/* 16 Animated Overhead Gondola Cabins */}
      <group ref={cabinsRef}>
        {Array.from({ length: 16 }).map((_, ci) => (
          <group key={ci}>
            {/* Hanger Arm */}
            <mesh position={[0, -1.0, 0]}>
              <cylinderGeometry args={[0.06, 0.06, 2.0, 6]} />
              <meshStandardMaterial color="#232833" metalness={0.7} roughness={0.5} />
            </mesh>
            {/* Gondola Cabin Body */}
            <mesh position={[0, -2.55, 0]}>
              <boxGeometry args={[1.7, 1.85, 2.1]} />
              <meshStandardMaterial color={ci % 3 === 0 ? '#b8252f' : '#252c38'} roughness={0.4} metalness={0.45} />
            </mesh>
            {/* Cabin Panoramic Window Band */}
            <mesh position={[0, -2.35, 0]}>
              <boxGeometry args={[1.76, 0.82, 1.85]} />
              <meshStandardMaterial color="#7da2c8" roughness={0.15} metalness={0.7} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

/**
 * 22 Colorful Animated AI Fellow Snowboarders & Skiers carving gracefully down the resort piste!
 */
function FellowRidersLayer() {
  const riders = useMemo(() => getFellowRiders(), []);
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (transitionRuntime.activeScene !== 'ski' || !groupRef.current) return;
    const t = state.clock.elapsedTime;

    riders.forEach((r, idx) => {
      const child = groupRef.current!.children[idx];
      if (!child) return;

      const z = r.startZ - ((t * r.speedMs) % (COURSE_LENGTH - 120));
      const cx = getCourseCenterX(z);
      const hw = getPisteHalfWidth(z);
      const weave = Math.sin(t * r.weaveFreq + r.phase);
      const weaveVel = Math.cos(t * r.weaveFreq + r.phase) * r.weaveAmp * r.weaveFreq;

      const x =
        cx +
        THREE.MathUtils.clamp(r.baseOffsetRatio * hw + weave * r.weaveAmp, -hw + 2.2, hw - 2.2);
      const y = getTerrainHeight(x, z);

      child.position.set(x, y, z);
      child.rotation.set(0.14, Math.atan2(-weaveVel, r.speedMs), -weave * 0.28, 'YXZ');
    });
  });

  return (
    <group ref={groupRef}>
      {riders.map((r) => (
        <group key={r.id}>
          {/* Snowboard or Skis */}
          {r.isSnowboard ? (
            <mesh position={[0, 0.04, 0]} castShadow>
              <boxGeometry args={[0.28, 0.04, 1.55]} />
              <meshStandardMaterial color="#e5e7eb" roughness={0.4} />
            </mesh>
          ) : (
            <>
              <mesh position={[-0.14, 0.03, 0]} castShadow>
                <boxGeometry args={[0.09, 0.03, 1.65]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.4} />
              </mesh>
              <mesh position={[0.14, 0.03, 0]} castShadow>
                <boxGeometry args={[0.09, 0.03, 1.65]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.4} />
              </mesh>
            </>
          )}
          {/* Legs */}
          <mesh position={[-0.1, 0.45, 0]} castShadow>
            <capsuleGeometry args={[0.1, 0.55, 6, 8]} />
            <meshStandardMaterial color={r.pantsColor} roughness={0.8} />
          </mesh>
          <mesh position={[0.1, 0.45, 0]} castShadow>
            <capsuleGeometry args={[0.1, 0.55, 6, 8]} />
            <meshStandardMaterial color={r.pantsColor} roughness={0.8} />
          </mesh>
          {/* Jacket Torso */}
          <mesh position={[0, 1.05, 0]} castShadow>
            <capsuleGeometry args={[0.2, 0.42, 6, 10]} />
            <meshStandardMaterial color={r.jacketColor} roughness={0.7} />
          </mesh>
          {/* Arms */}
          <mesh position={[-0.32, 1.02, 0]} rotation={[0, 0, 0.65]} castShadow>
            <capsuleGeometry args={[0.07, 0.38, 5, 8]} />
            <meshStandardMaterial color={r.jacketColor} roughness={0.7} />
          </mesh>
          <mesh position={[0.32, 1.02, 0]} rotation={[0, 0, -0.65]} castShadow>
            <capsuleGeometry args={[0.07, 0.38, 5, 8]} />
            <meshStandardMaterial color={r.jacketColor} roughness={0.7} />
          </mesh>
          {/* Helmet */}
          <mesh position={[0, 1.5, 0]} castShadow>
            <sphereGeometry args={[0.16, 10, 8]} />
            <meshStandardMaterial color={r.helmetColor} roughness={0.45} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Complete Resort World Facilities & Atmosphere for the 2,600m Altay Sunset Snowboard Run:
 * - Full-length Translucent Glowing Orange-Red Safety B-Netting & Dark Flex Poles
 * - 3 Working Backlit Snow Cannons spraying sunset mist plumes
 * - Overhead Act 3 Gondola Lift System with 16 moving cabins
 * - 22 Colorful Animated AI Fellow Snowboarders & Skiers
 * - Authentic Altay Hillside Dark Winter Scrub Bushes & Rocky Outcrops (outside nets)
 * - Act 4 Warm Twilight Trail Lamps & Sunset Lodge Finish Arch
 */
export function AlpineLandmarks() {
  const phase = useMontBlancStore((s) => s.phase);
  const showAerialRoute = useMontBlancStore((s) => s.showAerialRoute);
  const lightingKey = useMontBlancStore((s) => s.lighting);

  const polesRef = useRef<THREE.InstancedMesh>(null);
  const scrubsRef = useRef<THREE.InstancedMesh>(null);
  const lampBulbsRef = useRef<THREE.InstancedMesh>(null);

  const netTex = useMemo(() => createSafetyNetTexture(), []);
  const puffTex = useMemo(() => createPowderPuffTexture(), []);
  const cannons = useMemo(() => getSnowCannons(), []);
  const scrubs = useMemo(() => getHillsideScrubs(), []);
  const lamps = useMemo(() => getTrailLamps(), []);

  // Build left & right continuous 2,600m orange-red safety B-netting ribbons
  const { leftNet, rightNet, allPoles } = useMemo(() => {
    const l = buildSafetyNetRibbon(-1);
    const r = buildSafetyNetRibbon(1);
    return {
      leftNet: l.geo,
      rightNet: r.geo,
      allPoles: [...l.polePositions, ...r.polePositions],
    };
  }, []);

  // Finish Sunset Station position at 2,600m
  const finishStation = useMemo(() => {
    const z = -COURSE_LENGTH;
    const x = getCourseCenterX(z);
    const y = getTerrainHeight(x, z);
    const hw = getPisteHalfWidth(z);
    return { x, y, z, hw };
  }, []);

  // Aerial route preview ribbon (only shown when user opens Aerial Map)
  const aerialRouteGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let d = 0; d <= COURSE_LENGTH; d += 25) {
      const z = -d;
      const x = getCourseCenterX(z);
      const y = getTerrainHeight(x, z) + 2.5;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 160, 0.55, 6, false);
  }, []);

  // Populate static InstancedMeshes (B-net poles, hillside scrubs, Act 4 trail lamps)
  useEffect(() => {
    if (polesRef.current) {
      allPoles.forEach(([x, y, z], i) => {
        _dummy.position.set(x, y + 0.9, z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        polesRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      polesRef.current.instanceMatrix.needsUpdate = true;
    }

    if (scrubsRef.current) {
      scrubs.forEach((sc, i) => {
        const y = getTerrainHeight(sc.x, sc.z);
        _dummy.position.set(sc.x, y - 0.1 * sc.scaleY, sc.z);
        _dummy.rotation.set(0, sc.rotY, 0);
        _dummy.scale.set(sc.scaleX, sc.scaleY, sc.scaleZ);
        _dummy.updateMatrix();
        scrubsRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      scrubsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lampBulbsRef.current) {
      lamps.forEach((lp, i) => {
        const y = getTerrainHeight(lp.x, lp.z);
        _dummy.position.set(lp.x, y + 5.6, lp.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lampBulbsRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      lampBulbsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [allPoles, scrubs, lamps]);

  const isSunset = LIGHTING_PRESETS[lightingKey].isSunsetMode;

  return (
    <group>
      {/* 1. CONTINUOUS 2,600m TRANSLUCENT GLOWING ORANGE-RED SAFETY B-NETTING */}
      <mesh geometry={leftNet} renderOrder={2}>
        <meshStandardMaterial
          map={netTex}
          color={isSunset ? '#ff6a47' : '#f25738'}
          emissive={isSunset ? '#c43218' : '#3a0e06'}
          emissiveIntensity={isSunset ? 0.35 : 0.08}
          transparent
          opacity={0.86}
          alphaTest={0.05}
          side={THREE.DoubleSide}
          roughness={0.75}
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={rightNet} renderOrder={2}>
        <meshStandardMaterial
          map={netTex}
          color={isSunset ? '#ff6a47' : '#f25738'}
          emissive={isSunset ? '#c43218' : '#3a0e06'}
          emissiveIntensity={isSunset ? 0.35 : 0.08}
          transparent
          opacity={0.86}
          alphaTest={0.05}
          side={THREE.DoubleSide}
          roughness={0.75}
          depthWrite={false}
        />
      </mesh>

      {/* Slim Dark Flex Netting Poles */}
      <instancedMesh ref={polesRef} args={[undefined, undefined, allPoles.length]}>
        <cylinderGeometry args={[0.045, 0.055, 1.9, 5]} />
        <meshStandardMaterial color="#1d2029" roughness={0.65} />
      </instancedMesh>

      {/* 2. WORKING BACKLIT RESORT SNOW CANNONS (Act 1 & Act 2!) */}
      {cannons.map((c) => (
        <SnowCannonPlume key={c.id} x={c.x} z={c.z} aimX={c.aimX} puffTex={puffTex} />
      ))}

      {/* 3. OVERHEAD DIAGONAL GONDOLA LIFT SYSTEM (Act 3 Twilight Canyon!) */}
      <GondolaLiftSystem />

      {/* 4. 22 COLORFUL ANIMATED AI FELLOW SNOWBOARDERS & SKIERS */}
      <FellowRidersLayer />

      {/* 5. SNOW-LADEN ALPINE SPRUCES & FESTIVE DECORATIONS ALONG BOTH SIDES */}
      <SlopeSpruceAndDecor />

      {/* 6. AUTHENTIC ALTAY HILLSIDE DARK WINTER SCRUB BUSHES & ROCKS (Outside Nets) */}
      <instancedMesh ref={scrubsRef} args={[undefined, undefined, scrubs.length]}>
        <dodecahedronGeometry args={[0.85, 0]} />
        <meshStandardMaterial color="#2a2733" roughness={0.95} flatShading />
      </instancedMesh>

      {/* 6. ACT 4 WARM TWILIGHT TRAIL LAMPS + FINISH SUNSET LODGE ARCH */}
      {lamps.map((lp, idx) => {
        const y = getTerrainHeight(lp.x, lp.z);
        return (
          <mesh key={`lpost-${idx}`} position={[lp.x, y + 2.8, lp.z]}>
            <cylinderGeometry args={[0.08, 0.12, 5.6, 6]} />
            <meshStandardMaterial color="#2c3342" roughness={0.6} metalness={0.5} />
          </mesh>
        );
      })}
      <instancedMesh ref={lampBulbsRef} args={[undefined, undefined, lamps.length]}>
        <sphereGeometry args={[0.32, 8, 8]} />
        <meshBasicMaterial color={[2.8, 2.0, 0.95]} toneMapped={false} />
      </instancedMesh>

      {/* Finish Line Sunset Arch & Cozy Resort Timber Lodge */}
      <group position={[finishStation.x, finishStation.y, finishStation.z]}>
        {/* Wide Celebratory Timber Finish Arch */}
        <mesh position={[-9.5, 4.2, 0]} castShadow>
          <boxGeometry args={[0.75, 8.4, 0.75]} />
          <meshStandardMaterial color="#8c5432" roughness={0.75} />
        </mesh>
        <mesh position={[9.5, 4.2, 0]} castShadow>
          <boxGeometry args={[0.75, 8.4, 0.75]} />
          <meshStandardMaterial color="#8c5432" roughness={0.75} />
        </mesh>
        <mesh position={[0, 8.0, 0]} castShadow>
          <boxGeometry args={[20.5, 1.25, 0.9]} />
          <meshStandardMaterial color="#e65336" roughness={0.55} />
        </mesh>
        {/* Glowing Warm Finish Strip */}
        <mesh position={[0, 7.25, 0.48]}>
          <boxGeometry args={[18.8, 0.22, 0.12]} />
          <meshBasicMaterial color={[2.8, 2.1, 1.0]} toneMapped={false} />
        </mesh>

        {/* Cozy Warm-Lit Valley Station Lodge beside Finish */}
        <group position={[18.5, 0, -12]} rotation={[0, -0.45, 0]}>
          <mesh position={[0, 2.8, 0]} castShadow>
            <boxGeometry args={[11, 5.6, 8]} />
            <meshStandardMaterial color="#4a3426" roughness={0.85} />
          </mesh>
          <mesh position={[0, 6.8, 0]}>
            <coneGeometry args={[8.5, 3.8, 4]} />
            <meshStandardMaterial color="#eef4ff" roughness={0.8} />
          </mesh>
          <mesh position={[-2.6, 2.6, 4.05]}>
            <planeGeometry args={[2.6, 1.8]} />
            <meshBasicMaterial color={[2.2, 1.55, 0.75]} toneMapped={false} />
          </mesh>
          <mesh position={[2.6, 2.6, 4.05]}>
            <planeGeometry args={[2.6, 1.8]} />
            <meshBasicMaterial color={[2.2, 1.55, 0.75]} toneMapped={false} />
          </mesh>
        </group>
      </group>

      {/* Aerial Map Golden Route Line (only visible in Aerial Overview mode!) */}
      {phase === 'aerial' && showAerialRoute && (
        <mesh geometry={aerialRouteGeo}>
          <meshBasicMaterial color={[2.6, 1.5, 0.7]} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}
