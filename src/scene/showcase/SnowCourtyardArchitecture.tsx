import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { envRuntime, requestShadowUpdate, useWorldStore } from '../../store/useWorldStore';
import { transitionRuntime } from '../../store/useAppModeStore';
import { createCourtyardSnowMaterial, updateSnowLight } from '../../shaders/courtyardSnowShader';
import { buildFence, buildFrontGateLeaf, buildFrontPortal, buildGateLeaf, type GateLeaf } from './fenceGeometry';
import {
  fenceZ, frontGateGround, gatePostX, pergolaCenter, postZ, rearGateGround, rearGateZ, rightFenceX,
} from './courtyardHeight';
import { cedarMaterial } from './cedarMaterial';
import { GateWreath } from './GateWreath';
import { soundManager } from '../../audio/SoundManager';

import { postSnow } from './snowGeometry';
import { SnowGazebo } from './SnowGazebo';
import { SnowPergola } from './SnowPergola';
import { ChristmasSnowman } from './ChristmasSnowman';
import { CourtyardMailbox } from './CourtyardMailbox';

// In local space the leaves swing toward -Z, away from the courtyard.
const gates = [
  { open: 'frontGateOpen', toggle: 'toggleFrontGate', position: [0, frontGateGround, fenceZ], yaw: Math.PI },
  { open: 'rearGateOpen', toggle: 'toggleRearGate', position: [0, rearGateGround, rearGateZ], yaw: 0 },
  {
    open: 'pergolaGateOpen', toggle: 'togglePergolaGate',
    position: [rightFenceX, pergolaCenter.y, pergolaCenter.z], yaw: -Math.PI / 2,
  },
] as const;

interface CourtyardGateProps {
  gate: (typeof gates)[number];
  leaf: GateLeaf;
  cedar: THREE.Material;
  snow: THREE.Material;
  metal: THREE.Material;
}

function CourtyardGate({ gate, leaf, cedar, snow, metal }: CourtyardGateProps) {
  const { hingeX, leafWidth, wreath } = leaf;
  const open = useWorldStore((s) => s[gate.open]);
  const toggle = useWorldStore((s) => s[gate.toggle]);
  const leftHinge = useRef<THREE.Group>(null);
  const rightHinge = useRef<THREE.Group>(null);
  const opening = useRef(open ? 1 : 0);

  useFrame((_, dt) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    const goal = open ? 1 : 0;
    const remaining = goal - opening.current;
    if (Math.abs(remaining) > 0.0005) {
      opening.current += THREE.MathUtils.clamp(remaining, -dt, dt);
      requestShadowUpdate(2);
    } else {
      opening.current = goal;
    }
    const swing = 1.91 * THREE.MathUtils.smoothstep(opening.current, 0, 1);
    if (leftHinge.current) leftHinge.current.rotation.y = swing;
    if (rightHinge.current) rightHinge.current.rotation.y = Math.PI - swing;
  });

  return (
    <group position={[...gate.position]} rotation-y={gate.yaw}>
      {[-1, 1].map((side) => (
        <group
          key={side}
          ref={side < 0 ? leftHinge : rightHinge}
          position={[side * hingeX, 0, -0.14]}
          onClick={(e) => {
            e.stopPropagation();
            if (e.delta > 5) return;
            toggle();
            soundManager.playClick();
          }}
          onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
          onPointerOut={() => { document.body.style.cursor = 'auto'; }}
        >
          <mesh geometry={leaf.wood} material={cedar} castShadow receiveShadow />
          <mesh geometry={leaf.snow} material={snow} castShadow receiveShadow />
          {leaf.iron && <mesh geometry={leaf.iron} material={metal} castShadow />}
          {leaf.hinges.map((y) => (
            <mesh key={y} material={metal} position={[0, y, 0]}>
              <cylinderGeometry args={[0.06, 0.06, 0.2, 12]} />
            </mesh>
          ))}
          <mesh position={[leafWidth - 0.08, leaf.latchY, 0]} material={metal}>
            <boxGeometry args={[0.17, 0.115, 0.18]} />
          </mesh>
          {/* Hang a wreath on both faces, since the two leaves are mirror images. */}
          {wreath && [-1, 1].map((s) => (
            <GateWreath key={s} position={[wreath[0], wreath[1], s * wreath[2]]} rotationY={s < 0 ? Math.PI : 0} />
          ))}
          {/* Keep the spaces between braces clickable as the leaf rotates. */}
          <mesh position={[leafWidth / 2, leaf.height / 2 + 0.06, 0]}>
            <boxGeometry args={[leafWidth, leaf.height, 0.25]} />
            <meshBasicMaterial visible={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Fine-Carpentry Rustic Cedar Courtyard Architecture matching Concept 01, 02 & 03:
 * 1. Continuous cedar fence with beveled diagonal slats,
 *    chunky organic rail snow, snow-dome posts, clear-glass solar lanterns, and a
 *    shadow-casting warm SpotLight throwing crisp diagonal blue shadows across the snow path!
 * 2. Hero Snow-Mushroom Gazebo:
 *    - Smooth, plush, taut overhanging snow blanket with warm underside eaves bounce
 *    - Exposed interior pitched wood rafters & planked timber roof ceiling
 *    - Real black curved catenary wires (TubeGeometry) with sockets & warm Edison bulbs
 *    - Multi-plank chamfered picnic table & benches, caged brass storm lantern & steaming mugs
 * 3. Round-log & doubled-beam Rustic Pergola with slatted roof, X-braced panels & cedar bench
 */
export function SnowCourtyardArchitecture() {
  const gateSpotRef = useRef<THREE.SpotLight>(null);
  const gateSpotTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(-0.2, 0.35, 8.6);
    return obj;
  }, []);
  const fenceLampLightLRef = useRef<THREE.PointLight>(null);
  const fenceLampLightRRef = useRef<THREE.PointLight>(null);
  const portalBulbsRef = useRef<THREE.InstancedMesh>(null);

  const fence = useMemo(buildFence, []);
  const leaf = useMemo(() => buildGateLeaf(gatePostX - 0.13), []);
  const frontLeaf = useMemo(() => buildFrontGateLeaf(gatePostX - 0.17), []);
  const portal = useMemo(buildFrontPortal, []);
  const pergolaLeaf = useMemo(() => buildGateLeaf(postZ - 0.15), []);
  const lampCap = useMemo(() => postSnow(0.15, 0.084, 38.2, true), []);
  const fenceLight = useMemo(() => ({ value: 0 }), []);
  const cedar = useMemo(() => cedarMaterial(fenceLight, 'fence'), [fenceLight]);

  const starMat = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: '#f2c75c', metalness: 0.55, roughness: 0.3, emissive: '#ffb238', emissiveIntensity: 0.15,
    }),
    [],
  );
  const starGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.075 : 0.18;
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.035, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.014, bevelSegments: 2,
    }).translate(0, 0, -0.0175);
  }, []);

  // Luminous Wrap-BRDF snow material for roofs, fence rails & post mushrooms!
  const { material: roofSnowMat, uniforms: roofSnowUniforms } = useMemo(
    () => createCourtyardSnowMaterial('roof'),
    [],
  );

  const lanternGlassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffeac2',
        transparent: true,
        opacity: 0.34,
        roughness: 0.12,
        metalness: 0.12,
        depthWrite: false,
      }),
    [],
  );

  const darkMetalMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1e2126',
        roughness: 0.42,
        metalness: 0.8,
      }),
    [],
  );

  const filamentMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(4.4, 3.0, 1.2),
        toneMapped: false,
      }),
    [],
  );

  // Attach SpotLight target cleanly & populate instanced portal string bulbs
  useEffect(() => {
    if (gateSpotRef.current) {
      gateSpotRef.current.target = gateSpotTarget;
    }
  }, [gateSpotTarget]);

  useEffect(() => {
    const mesh = portalBulbsRef.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    portal.bulbs.forEach((p, i) => {
      m.makeTranslation(p[0], p[1], p[2]);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [portal.bulbs]);

  useFrame((state, dt) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    const t = state.clock.elapsedTime;
    const dn = envRuntime.dayNight;
    const night = dn.nightFactor;
    const lit = useWorldStore.getState().cabinLit;
    updateSnowLight(roofSnowUniforms, t, lit);

    fenceLight.value = lit ? 0.24 + 0.76 * night : 0;
    const flicker = 0.96 + 0.04 * Math.sin(t * 4.3) * Math.cos(t * 2.7);
    const activeGlow = lit ? (0.42 + night * 0.88) * flicker : 0.06;

    filamentMat.color.setRGB(4.4 * activeGlow, 3.0 * activeGlow, 1.2 * activeGlow);
    starMat.emissiveIntensity = lit ? 0.35 + 1.9 * night * flicker : 0.08;
    if (gateSpotRef.current) {
      // Soft high porch SpotLight washing warm amber evenly across the cedar fence & throwing
      // genuine diagonal blue shadows across the shoveled snow path (ZERO bottom-right white glare!)
      gateSpotRef.current.intensity = lit ? 4.5 + night * 24.0 : 0;
    }
    if (fenceLampLightLRef.current) {
      fenceLampLightLRef.current.intensity = lit ? 0.21 + night * 0.71 : 0;
    }
    if (fenceLampLightRRef.current) {
      fenceLampLightRRef.current.intensity = lit ? 0.21 + night * 0.71 : 0;
    }
  });

  const toggleLights = () => {
    useWorldStore.getState().toggleCabinLit();
    soundManager.playClick();
  };

  const handleToggleLights = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    toggleLights();
  };

  return (
    <group>
      <primitive object={gateSpotTarget} />

      <group>
        <mesh geometry={fence.wood} material={cedar} castShadow receiveShadow />
        <mesh geometry={fence.snow} material={roofSnowMat} castShadow receiveShadow />
        {gates.map((gate) => (
          <CourtyardGate
            key={gate.open}
            gate={gate}
            leaf={gate.open === 'frontGateOpen' ? frontLeaf : gate.open === 'pergolaGateOpen' ? pergolaLeaf : leaf}
            cedar={cedar}
            snow={roofSnowMat}
            metal={darkMetalMat}
          />
        ))}

        {/* Arched entrance portal: string lights and a star mark the main gate. */}
        <mesh geometry={portal.wood} material={cedar} castShadow receiveShadow />
        <mesh geometry={portal.snow} material={roofSnowMat} castShadow receiveShadow />
        <mesh geometry={portal.cable} material={darkMetalMat} />
        <instancedMesh
          ref={portalBulbsRef}
          args={[undefined, filamentMat, portal.bulbs.length]}
        >
          <sphereGeometry args={[0.03, 10, 8]} />
        </instancedMesh>
        <group position={portal.star} onClick={handleToggleLights}>
          <mesh geometry={starGeometry} material={starMat} castShadow />
          <mesh position={[0, -0.21, 0]} material={darkMetalMat}>
            <cylinderGeometry args={[0.012, 0.012, 0.12, 6]} />
          </mesh>
        </group>
        {fence.lamps.map((position, idx) => (
          <group
            key={idx}
            position={position}
            onClick={handleToggleLights}
            onPointerOver={() => {
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'auto';
            }}
          >
            {/* Metal Mounting Clip reaching down to clamp the cedar rail */}
            <mesh position={[0, -0.17, 0.055]} material={darkMetalMat}>
              <boxGeometry args={[0.04, 0.34, 0.03]} />
            </mesh>
            <mesh position={[0, 0.03, 0]} material={darkMetalMat}>
              <cylinderGeometry args={[0.09, 0.098, 0.05, 14]} />
            </mesh>
            <mesh position={[0, 0.165, 0]} material={lanternGlassMat}>
              <cylinderGeometry args={[0.09, 0.082, 0.22, 16]} />
            </mesh>
            {/* Glowing Inner Warm Edison Filament Bulb */}
            <mesh position={[0, 0.155, 0]} material={filamentMat}>
              <capsuleGeometry args={[0.026, 0.07, 6, 8]} />
            </mesh>
            <mesh position={[0, 0.29, 0]} material={darkMetalMat}>
              <cylinderGeometry args={[0.08, 0.108, 0.045, 14]} />
            </mesh>
            <mesh position={[0, 0.31, 0]} geometry={lampCap} material={roofSnowMat} receiveShadow />
          </group>
        ))}

        {/* Shadow-Casting Warm Porch SpotLight (washes BOTH fence panels warmly & casts iconic diagonal
            blue shadows across the shoveled snow path without ANY ground glare!) */}
        <spotLight
          ref={gateSpotRef}
          position={[2.6, 5.4, 16.8]}
          color="#ffaa4c"
          intensity={24.0}
          distance={26}
          angle={0.92}
          penumbra={0.82}
          decay={1.45}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-bias={-0.0005}
        />
        <pointLight
          ref={fenceLampLightLRef}
          position={[fence.lamps[0][0], fence.lamps[0][1] + 0.16, fence.lamps[0][2] + 0.14]}
          color="#ffc56e"
          intensity={1.9}
          distance={5.5}
          decay={2.0}
        />
        <pointLight
          ref={fenceLampLightRRef}
          position={[fence.lamps[1][0], fence.lamps[1][1] + 0.16, fence.lamps[1][2] + 0.14]}
          color="#ffc56e"
          intensity={1.9}
          distance={5.5}
          decay={2.0}
        />
      </group>

      <SnowGazebo snow={roofSnowMat} onToggle={toggleLights} />
      <SnowPergola snow={roofSnowMat} />
      <ChristmasSnowman />
      <CourtyardMailbox cedar={cedar} snow={roofSnowMat} metal={darkMetalMat} />
    </group>
  );
}
