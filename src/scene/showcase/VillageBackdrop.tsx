import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { envRuntime, useWorldStore } from '../../store/useWorldStore';
import { transitionRuntime } from '../../store/useAppModeStore';
import { createCourtyardSnowMaterial, updateSnowLight } from '../../shaders/courtyardSnowShader';
import { roofSnow } from './snowGeometry';
import { getCourtyardHeight, leftSpruce, rearGateZ } from './courtyardHeight';
import { courtyardFenceClearance, forestXOutsideFence } from './fenceGeometry';
import {
  getBarkTexture,
  getDarkEvergreenBoughTextures,
  getDarkLogTextures,
  getForestSpruceBoughTexture,
} from './courtyardTextures';
import { getDrapedSnowMantleGeometry, getVolumetricBoughGeometry } from './spruceGeometry';
import { NaturalSnowSpruce } from './NaturalSnowSpruce';
import { createSeededRandom } from '../../utils/math';

const _dummy = new THREE.Object3D();
interface CompanionSpruceProps {
  position: [number, number, number];
  height: number;
  baseRadius: number;
  seed: number;
  warmLitRight?: boolean;
  mantleMat: THREE.MeshStandardMaterial;
}

/**
 * Dual-Layer Companion Snow-Laden Spruce:
 * Deep velvety dark forest-green needles underneath + bespoke sculpted 3D draped snow mantles
 * resting naturally across the upper/outer boughs (100% eliminates spiky flat 2D card look!).
 */
function CompanionSnowSpruce({
  position,
  height,
  baseRadius,
  seed,
  warmLitRight = false,
  mantleMat,
}: CompanionSpruceProps) {
  const boughsRef = useRef<THREE.InstancedMesh>(null);
  const mantlesRef = useRef<THREE.InstancedMesh>(null);

  const boughGeo = useMemo(() => getVolumetricBoughGeometry(), []);
  const mantleGeo = useMemo(() => getDrapedSnowMantleGeometry(), []);

  const boughMat = useMemo(() => {
    const { map, bumpMap } = getDarkEvergreenBoughTextures();
    return new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: 0.04,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.9,
      color: warmLitRight ? '#f2e8d4' : '#ffffff',
    });
  }, [warmLitRight]);

  const barkMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: getBarkTexture(), roughness: 0.95 }),
    [],
  );

  const data = useMemo(() => {
    const rng = createSeededRandom(seed);
    const boughs: { pos: THREE.Vector3; rot: THREE.Euler; scale: THREE.Vector3; ao: THREE.Color }[] = [];
    const mantles: { pos: THREE.Vector3; rot: THREE.Euler; scale: THREE.Vector3 }[] = [];

    const startY = 0.65;
    const spanY = height - startY;
    const whorls = 28;

    for (let w = 0; w < whorls; w++) {
      const s = w / (whorls - 1);
      const yBase = startY + s * spanY;
      const silhouette = 1.0 - Math.pow(s, 0.84);
      const r = baseRadius * Math.max(0.14, silhouette);
      const count = Math.max(5, Math.round(17 - s * 10));
      const yawOff = w * 2.39996 + rng() * 0.45;

      for (let b = 0; b < count; b++) {
        const yaw = yawOff + (b / count) * Math.PI * 2 + (rng() - 0.5) * 0.32;
        const len = r * (0.72 + rng() * 0.42);
        const wid = Math.max(0.32, len * 0.64);
        const pitch = 0.28 * (1 - s * 1.45) + (rng() - 0.5) * 0.22;
        const roll = (rng() - 0.5) * 0.35;
        const y = yBase + (rng() - 0.5) * 0.22;

        const bx = Math.sin(yaw) * 0.1;
        const bz = Math.cos(yaw) * 0.1;
        const aoV = 0.58 + s * 0.28 + rng() * 0.2;

        boughs.push({
          pos: new THREE.Vector3(bx, y, bz),
          rot: new THREE.Euler(pitch, yaw, roll, 'YXZ'),
          scale: new THREE.Vector3(wid, wid * 0.88, len),
          ao: new THREE.Color(aoV * 0.85, aoV * 1.0, aoV * 0.9),
        });

        // Plush 3D draped snow mantles resting over ~55% of outer dark evergreen boughs!
        if (s < 0.92 && rng() < 0.54) {
          mantles.push({
            pos: new THREE.Vector3(bx, y + 0.05, bz),
            rot: new THREE.Euler(pitch + 0.08, yaw, roll * 0.6, 'YXZ'),
            scale: new THREE.Vector3(
              wid * (0.85 + rng() * 0.22),
              wid * (0.72 + rng() * 0.26),
              len * (0.94 + rng() * 0.12),
            ),
          });
        }
      }
    }

    // Dark inner volume core so tree silhouette reads thick and solid
    for (let i = 0; i < 48; i++) {
      const s = rng() * 0.88;
      const y = startY + s * spanY * 0.92;
      const yaw = rng() * Math.PI * 2;
      const len = baseRadius * (1 - s * 0.72) * 0.62;
      boughs.push({
        pos: new THREE.Vector3(0, y, 0),
        rot: new THREE.Euler(0.15, yaw, 0, 'YXZ'),
        scale: new THREE.Vector3(len * 0.8, len * 0.7, len),
        ao: new THREE.Color(0.28, 0.34, 0.3),
      });
    }

    return { boughs, mantles };
  }, [height, baseRadius, seed]);

  useEffect(() => {
    if (boughsRef.current) {
      data.boughs.forEach((b, i) => {
        _dummy.position.copy(b.pos);
        _dummy.rotation.copy(b.rot);
        _dummy.scale.copy(b.scale);
        _dummy.updateMatrix();
        boughsRef.current!.setMatrixAt(i, _dummy.matrix);
        boughsRef.current!.setColorAt(i, b.ao);
      });
      boughsRef.current.instanceMatrix.needsUpdate = true;
      if (boughsRef.current.instanceColor) {
        boughsRef.current.instanceColor.needsUpdate = true;
      }
    }
    if (mantlesRef.current) {
      data.mantles.forEach((m, i) => {
        _dummy.position.copy(m.pos);
        _dummy.rotation.copy(m.rot);
        _dummy.scale.copy(m.scale);
        _dummy.updateMatrix();
        mantlesRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      mantlesRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [data]);

  return (
    <group position={position}>
      <mesh position={[0, height * 0.44, 0]} material={barkMat} castShadow receiveShadow>
        <cylinderGeometry args={[0.04, 0.24, height * 0.88, 9]} />
      </mesh>
      <instancedMesh ref={boughsRef} args={[boughGeo, boughMat, data.boughs.length]} receiveShadow />
      <instancedMesh ref={mantlesRef} args={[mantleGeo, mantleMat, data.mantles.length]} receiveShadow />
    </group>
  );
}

interface AlpineChaletProps {
  x: number;
  z: number;
  rotY: number;
  scale?: number;
  litWindows?: boolean;
  logMat: THREE.MeshStandardMaterial;
  roofSnowMat: THREE.MeshStandardMaterial;
  windowMat: THREE.MeshBasicMaterial;
  roofSnowGeo: THREE.BufferGeometry;
  porchSnowGeo: THREE.BufferGeometry;
}

/**
 * Steep-roofed dark alpine snow chalet matching Concept 01 & Concept 03:
 * - Dark weathered horizontal log walls, steep A-frame triangular gable with upper balcony
 * - Luminous crisp white snow roof overhang + covered timber porch
 * - Divided dark mullion window panes with warm cozy indoor glow + gentle chimney smoke
 */
function SnowAlpineChalet({
  x,
  z,
  rotY,
  scale = 1,
  litWindows = true,
  logMat,
  roofSnowMat,
  windowMat,
  roofSnowGeo,
  porchSnowGeo,
}: AlpineChaletProps) {
  const smokeMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute float aPhase;
          uniform float uTime;
          varying float vAlpha;
          void main() {
            float phase = fract(uTime * 0.14 + aPhase);
            float scale = 0.2 + phase * 0.72;
            vec3 offset = vec3(
              sin(uTime * 0.65 + aPhase * 8.0) * 0.32 * phase + phase * 0.9,
              phase * 4.6,
              phase * 0.5
            );
            vec3 transformed = position * scale + offset;
            vAlpha = (1.0 - phase) * 0.16;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          void main() {
            gl_FragColor = vec4(0.784, 0.855, 0.941, vAlpha);
            #include <colorspace_fragment>
          }
        `,
      }),
    [],
  );

  const smokeGeo = useMemo(() => {
    const base = new THREE.SphereGeometry(0.4, 7, 6);
    const inst = new THREE.InstancedBufferGeometry();
    inst.index = base.index;
    inst.attributes.position = base.attributes.position;
    const phases = new Float32Array(8);
    for (let i = 0; i < 8; i++) phases[i] = i / 8;
    inst.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    inst.instanceCount = 8;
    return inst;
  }, []);

  useEffect(
    () => () => {
      smokeGeo.dispose();
      smokeMat.dispose();
    },
    [smokeGeo, smokeMat],
  );

  const y = useMemo(() => getCourtyardHeight(x, z), [x, z]);

  useFrame((state) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    smokeMat.uniforms.uTime.value = state.clock.elapsedTime;
  });

  const renderPanedWindow = (wx: number, wy: number, wz: number, rot = 0, w = 1.0, h = 0.95) => (
    <group position={[wx, wy, wz]} rotation={[0, rot, 0]}>
      <mesh material={windowMat}>
        <planeGeometry args={[w, h]} />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <boxGeometry args={[w + 0.08, 0.06, 0.04]} />
        <meshStandardMaterial color="#1a130e" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <boxGeometry args={[0.06, h + 0.08, 0.04]} />
        <meshStandardMaterial color="#1a130e" roughness={0.9} />
      </mesh>
    </group>
  );

  return (
    <group position={[x, y - 0.16, z]} rotation={[0, rotY, 0]} scale={scale}>
      <mesh position={[0, 1.7, 0]} material={logMat} castShadow receiveShadow>
        <boxGeometry args={[7.4, 3.4, 6.2]} />
      </mesh>
      <mesh position={[0, 4.55, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.02, 1.0, 0.85]} material={logMat}>
        <coneGeometry args={[5.2, 3.3, 4]} />
      </mesh>

      {/* Dark Timber Roof Under-Slabs */}
      <mesh position={[-2.35, 4.78, 0]} rotation={[0, 0, 0.72]} castShadow>
        <boxGeometry args={[6.0, 0.22, 7.8]} />
        <meshStandardMaterial color="#1a1411" roughness={0.94} />
      </mesh>
      <mesh position={[2.35, 4.78, 0]} rotation={[0, 0, -0.72]} castShadow>
        <boxGeometry args={[6.0, 0.22, 7.8]} />
        <meshStandardMaterial color="#1a1411" roughness={0.94} />
      </mesh>

      <mesh geometry={roofSnowGeo} material={roofSnowMat} castShadow receiveShadow />

      {/* Upper Wooden Balcony Rail on Front Gable (Concept 01 left chalet detail!) */}
      <group position={[0, 3.05, 3.4]}>
        <mesh position={[0, 0, 0]} material={logMat}>
          <boxGeometry args={[3.4, 0.14, 0.85]} />
        </mesh>
        <mesh position={[0, 0.65, 0.36]} material={logMat}>
          <boxGeometry args={[3.4, 0.08, 0.08]} />
        </mesh>
        {[-1.5, -0.75, 0, 0.75, 1.5].map((bx, bi) => (
          <mesh key={bi} position={[bx, 0.32, 0.36]} material={logMat}>
            <boxGeometry args={[0.08, 0.65, 0.08]} />
          </mesh>
        ))}
      </group>

      {/* Front Covered Timber Porch + Snow Roof */}
      <group position={[0, 0, 3.7]}>
        <mesh position={[-1.4, 1.15, 0.65]} material={logMat} castShadow>
          <boxGeometry args={[0.22, 2.3, 0.22]} />
        </mesh>
        <mesh position={[1.4, 1.15, 0.65]} material={logMat} castShadow>
          <boxGeometry args={[0.22, 2.3, 0.22]} />
        </mesh>
        <mesh position={[0, 2.35, 0.08]} material={logMat}>
          <boxGeometry args={[3.4, 0.16, 1.75]} />
        </mesh>
        <mesh position={[0, 2.411, 0.12]} geometry={porchSnowGeo} material={roofSnowMat} castShadow receiveShadow />
      </group>

      {/* Subtle Warm Glowing Paned Windows */}
      {litWindows && (
        <>
          {renderPanedWindow(1.75, 1.65, 3.12, 0, 1.05, 0.92)}
          {renderPanedWindow(-1.75, 1.65, 3.12, 0, 0.95, 0.92)}
          {renderPanedWindow(0, 4.2, 3.04, 0, 0.82, 0.88)}
          {renderPanedWindow(3.72, 1.7, 0.6, Math.PI / 2, 1.05, 0.92)}
          {renderPanedWindow(-3.72, 1.7, 0.6, -Math.PI / 2, 1.05, 0.92)}
        </>
      )}

      {/* Stone Chimney + Delicate Rising Smoke (GPU instanced: 1 draw call) */}
      <mesh position={[-1.45, 6.0, -1.1]} castShadow>
        <boxGeometry args={[0.8, 2.3, 0.8]} />
        <meshStandardMaterial color="#424852" roughness={0.95} />
      </mesh>
      <mesh
        position={[-1.45, 7.25, -1.1]}
        geometry={smokeGeo}
        material={smokeMat}
        frustumCulled={false}
      />
    </group>
  );
}

/**
 * Full 360° Photorealistic Snow Village Backdrop aligned to Concepts 01, 02, 03 & 04:
 * - Left-Foreground Dual-Layer Tall Snow-Laden Spruce + Far-Right Warm-Lit Framing Spruce
 * - Primary Left-Third Dark Alpine Chalet (positioned cleanly inside opening frame!) + baby front pine
 * - 2 Neighboring Village Chalets with glowing windows & hearth smoke for Concept 03 panorama
 * - Dense Lush Encircling Snow-Dusted Spruce Forest + Distant Pinpoint Village Lights
 */
export function VillageBackdrop() {
  const forestBoughsRef = useRef<THREE.InstancedMesh>(null);
  const forestTrunksRef = useRef<THREE.InstancedMesh>(null);
  const rightSpruceLightRef = useRef<THREE.PointLight>(null);

  const logTex = useMemo(() => getDarkLogTextures(), []);
  const logMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: logTex.map,
        bumpMap: logTex.bumpMap,
        bumpScale: 0.05,
        color: '#806d5e',
        roughness: 0.9,
      }),
    [logTex],
  );

  // Keep the companion branches on their own UV-mapped material.
  const chaletSnow = useMemo(() => createCourtyardSnowMaterial('roof'), []);
  const { material: villageSnowMat, uniforms: villageSnowUniforms } = useMemo(
    () => createCourtyardSnowMaterial('bough'),
    [],
  );

  const windowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.45, 0.95, 0.42),
        toneMapped: false,
      }),
    [],
  );

  const distantLampMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(3.4, 2.4, 1.15),
        toneMapped: false,
      }),
    [],
  );

  const chaletRoofSnowGeo = useMemo(() => {
    const ridge = 4.78 + Math.tan(0.72) * 2.35;
    return roofSnow(4.06, 4.82, 0.56, [38, 7, 60], 24, 0.72)
      .rotateY(Math.PI / 2).translate(0, ridge + 0.083, 0);
  }, []);
  const chaletPorchSnowGeo = useMemo(() => roofSnow(1.84, 0.996, 0.364, [24, 6, 14], 38), []);

  const boughGeo = useMemo(() => getVolumetricBoughGeometry(), []);
  const forestBoughMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: getForestSpruceBoughTexture(),
        alphaTest: 0.36,
        side: THREE.DoubleSide,
        roughness: 0.9,
        color: '#d2e2f7',
      }),
    [],
  );
  const barkMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: getBarkTexture(), roughness: 0.95 }),
    [],
  );

  // Exact Concept 01 positions for framing conifers
  const leftSprucePos = useMemo<[number, number, number]>(
    () => [leftSpruce.x, getCourtyardHeight(leftSpruce.x, leftSpruce.y) - 0.18, leftSpruce.y],
    [],
  );
  const rightEdgeSprucePos = useMemo<[number, number, number]>(() => {
    const x = 13.55;
    return [x, getCourtyardHeight(x, 5.2) - 0.18, 5.2];
  }, []);

  const forestData = useMemo(() => {
    const rng = createSeededRandom(782026);
    const trunks: { pos: THREE.Vector3; scale: THREE.Vector3 }[] = [];
    const boughs: { pos: THREE.Vector3; rot: THREE.Euler; scale: THREE.Vector3 }[] = [];

    const addForestSpruce = (
      x: number,
      z: number,
      h: number,
      r: number,
      tiers = 10,
      dense = false,
    ) => {
      const y = getCourtyardHeight(x, z) - 0.25;

      trunks.push({
        pos: new THREE.Vector3(x, y + h * 0.36, z),
        scale: new THREE.Vector3(r * 0.065, h * 0.72, r * 0.065),
      });

      const startFrac = dense ? 0.08 : 0.1;
      const spanFrac = dense ? 0.88 : 0.84;
      const widthMul = dense ? 1.04 : 0.96;
      for (let t = 0; t < tiers; t++) {
        const s = t / (tiers - 1);
        const ty = y + h * (startFrac + s * spanFrac);
        const tr = r * (1.16 * (1 - Math.pow(s, 0.85)) + 0.16);
        const spokes = dense
          ? s < 0.52
            ? 8
            : s < 0.8
              ? 6
              : 4
          : t < 5
            ? 5
            : t < 8
              ? 4
              : 3;
        const yawBase = rng() * Math.PI * 2 + t * 2.39996;

        for (let k = 0; k < spokes; k++) {
          const yaw = yawBase + (k / spokes) * Math.PI * 2 + (rng() - 0.5) * 0.24;
          const pitch = 0.32 * (1 - s * 1.45);
          boughs.push({
            pos: new THREE.Vector3(x, ty, z),
            rot: new THREE.Euler(pitch, yaw, 0, 'YXZ'),
            scale: new THREE.Vector3(tr * widthMul, tr * 0.88, tr * 1.18),
          });
        }
      }
    };

    const placedTrees: { x: number; z: number }[] = [];

    for (let i = 0; i < 115; i++) {
      const angle = rng() * Math.PI * 2;
      const dist = 20.5 + Math.pow(rng(), 0.82) * 34;
      let x = Math.cos(angle) * dist;
      let z = Math.sin(angle) * dist;

      if (z > 6 && Math.abs(x) < 17) continue;
      if (z < 12 && z > -46 && Math.abs(x) < 6.8) continue;
      if (Math.hypot(x - 4.5, z + 1.8) < 14.2) continue;
      // Keep sightline to the Left-Third Alpine Chalets 100% open!
      if (x < -4.5 && x > -16 && z > -14 && z < 4) continue;
      if (Math.hypot(x + 10.2, z + 11.4) < 7.6) continue;
      if (Math.hypot(x + 19.8, z + 23.0) < 7.5) continue;
      if (Math.hypot(x - 17.0, z + 20.5) < 7.5) continue;

      const h = 6.2 + rng() * 5.8;
      const r = h * (0.28 + rng() * 0.07);
      // Set back trees beside the new cross-fence without crowding the gate.
      if (Math.abs(x) > 16) x = forestXOutsideFence(x, z, r);
      else if (z < 0 && z > rearGateZ - 2 * r - 1.6) z = rearGateZ - 2 * r - 1.6;
      addForestSpruce(x, z, h, r);
      placedTrees.push({ x, z });
    }

    // Light outer spruce supplement around the existing perimeter forest
    const outerRng = createSeededRandom(942026);
    const canPlaceOuterSpruce = (x: number, z: number, r: number, minGap: number) => {
      // Keep front entrance and camera sightlines unobstructed
      if (z > 8 && Math.abs(x) < 22 + Math.max(0, z - 10) * 0.45) return false;
      // Keep immediate rear gate exit lane clear
      if (z < 12 && z > -47 && Math.abs(x) < 6.8) return false;
      // Stay cleanly outside the courtyard fence perimeter
      if (courtyardFenceClearance(x, z) < 2 * r + 2.0) return false;
      for (let j = 0; j < placedTrees.length; j++) {
        if (Math.hypot(x - placedTrees[j].x, z - placedTrees[j].z) < minGap) return false;
      }
      return true;
    };

    const supplementCount = 48;
    const forestCenterX = -0.8;
    const forestCenterZ = -12.5;
    for (let i = 0; i < supplementCount; i++) {
      for (let attempt = 0; attempt < 12; attempt++) {
        const angle = ((i + outerRng() * 0.88) / supplementCount) * Math.PI * 2;
        const radialT = outerRng();
        const rx = 31 + radialT * 26;
        const rz = 29 + (radialT * 0.72 + outerRng() * 0.28) * 24;
        const x = forestCenterX + Math.cos(angle) * rx;
        const z = forestCenterZ + Math.sin(angle) * rz;
        const h = 6.2 + outerRng() * 5.8;
        const r = h * (0.28 + outerRng() * 0.065);
        if (canPlaceOuterSpruce(x, z, r, 6.8)) {
          addForestSpruce(x, z, h, r, 9);
          placedTrees.push({ x, z });
          break;
        }
      }
    }

    // Large dense rear-left courtyard spruce & smaller rear-right spruce matching outer forest spruces
    addForestSpruce(-9.2, -24.1, 12.2, 3.45, 18, true);
    addForestSpruce(14.2, -30.2, 2.8, 0.825, 11, true);

    return { trunks, boughs };
  }, []);

  const distantLights = useMemo(() => {
    const coords: [number, number, number][] = [
      [-5.6, 1.9, -39.5],
      [5.3, 2.1, -38.0],
      [-11.0, 2.4, -27.0],
      [11.8, 2.4, -31.0],
      [-2.4, 2.6, -46.0],
    ];
    return coords.map(([x, hOff, z]) => [x, getCourtyardHeight(x, z) + hOff, z] as [number, number, number]);
  }, []);

  useEffect(() => {
    if (forestTrunksRef.current) {
      forestData.trunks.forEach((tr, i) => {
        _dummy.position.copy(tr.pos);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.copy(tr.scale);
        _dummy.updateMatrix();
        forestTrunksRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      forestTrunksRef.current.instanceMatrix.needsUpdate = true;
    }
    if (forestBoughsRef.current) {
      forestData.boughs.forEach((b, i) => {
        _dummy.position.copy(b.pos);
        _dummy.rotation.copy(b.rot);
        _dummy.scale.copy(b.scale);
        _dummy.updateMatrix();
        forestBoughsRef.current!.setMatrixAt(i, _dummy.matrix);
      });
      forestBoughsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [forestData]);

  useFrame((state) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    const dn = envRuntime.dayNight;
    const night = dn.nightFactor;
    const lit = useWorldStore.getState().cabinLit;
    updateSnowLight(chaletSnow.uniforms, state.clock.elapsedTime, lit);
    updateSnowLight(villageSnowUniforms, state.clock.elapsedTime, lit);

    const winBoost = lit ? 0.28 + night * 1.45 : 0.08;
    windowMat.color.setRGB(1.0 * winBoost, 0.68 * winBoost, 0.28 * winBoost);

    const lampBoost = lit ? 0.35 + night * 2.5 : 0.08;
    distantLampMat.color.setRGB(1.0 * lampBoost, 0.78 * lampBoost, 0.42 * lampBoost);

    if (rightSpruceLightRef.current) {
      rightSpruceLightRef.current.intensity = lit ? 2.0 + night * 9.5 : 0;
    }
  });

  return (
    <group>
      <NaturalSnowSpruce position={leftSprucePos} />

      {/* Far-Right Warm-Lit Framing Spruce */}
      <CompanionSnowSpruce
        position={rightEdgeSprucePos}
        height={8.6}
        baseRadius={2.2}
        seed={6262026}
        warmLitRight
        mantleMat={villageSnowMat}
      />
      <pointLight
        ref={rightSpruceLightRef}
        position={[rightEdgeSprucePos[0] - 0.8, 3.8, 7.6]}
        color="#ffba52"
        intensity={9.5}
        distance={12}
        decay={1.8}
      />

      {/* Accent Midground Snow Spruces (behind gazebo & cute baby pine in front of left chalet like Concept 01!) */}
      <CompanionSnowSpruce
        position={[8.1, getCourtyardHeight(8.1, -9.6) - 0.18, -9.6]}
        height={7.2}
        baseRadius={1.85}
        seed={7372026}
        mantleMat={villageSnowMat}
      />
      <CompanionSnowSpruce
        position={[-8.8, getCourtyardHeight(-8.8, -7.8) - 0.16, -7.8]}
        height={3.4}
        baseRadius={1.1}
        seed={8482026}
        mantleMat={villageSnowMat}
      />

      {/* Primary Left-Third Dark Alpine Chalet (fully framed inside left third of Concept 01!) */}
      <SnowAlpineChalet
        x={-10.2}
        z={-11.4}
        rotY={0.14}
        scale={0.82}
        logMat={logMat}
        roofSnowMat={chaletSnow.material}
        windowMat={windowMat}
        roofSnowGeo={chaletRoofSnowGeo}
        porchSnowGeo={chaletPorchSnowGeo}
      />

      {/* Neighboring Village Chalets for Concept 03 Panoramic Village Composition */}
      <SnowAlpineChalet
        x={-19.8}
        z={-23.0}
        rotY={0.52}
        scale={0.84}
        logMat={logMat}
        roofSnowMat={chaletSnow.material}
        windowMat={windowMat}
        roofSnowGeo={chaletRoofSnowGeo}
        porchSnowGeo={chaletPorchSnowGeo}
      />
      <SnowAlpineChalet
        x={17.0}
        z={-20.5}
        rotY={-0.48}
        scale={0.84}
        logMat={logMat}
        roofSnowMat={chaletSnow.material}
        windowMat={windowMat}
        roofSnowGeo={chaletRoofSnowGeo}
        porchSnowGeo={chaletPorchSnowGeo}
      />

      {/* Dense Lush Encircling Snow-Dusted Spruce Forest */}
      <instancedMesh ref={forestTrunksRef} args={[undefined, barkMat, forestData.trunks.length]}>
        <cylinderGeometry args={[0.25, 1.0, 1.0, 6]} />
      </instancedMesh>
      <instancedMesh ref={forestBoughsRef} args={[boughGeo, forestBoughMat, forestData.boughs.length]} />

      {/* Distant Warm Pinpoint Village Lights */}
      <group>
        {distantLights.map((lp, idx) => (
          <mesh key={idx} position={lp} material={distantLampMat}>
            <sphereGeometry args={[idx === 0 ? 0.18 : 0.13, 8, 8]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
