import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { liveSkier } from '../store';
import { transitionRuntime } from '../../store/useAppModeStore';

/** Creates an authentic rounded twin-tip snowboard geometry with upturned nose & tail rockers */
function createSnowboardGeometry(): THREE.BufferGeometry {
  const length = 1.62;
  const waistW = 0.27;
  const tipW = 0.31;

  const shape = new THREE.Shape();
  const halfL = length * 0.5;
  shape.moveTo(-waistW * 0.5, -halfL * 0.55);
  shape.bezierCurveTo(-tipW * 0.55, -halfL * 0.92, -tipW * 0.36, -halfL, 0, -halfL);
  shape.bezierCurveTo(tipW * 0.36, -halfL, tipW * 0.55, -halfL * 0.92, waistW * 0.5, -halfL * 0.55);
  shape.quadraticCurveTo(waistW * 0.44, 0, waistW * 0.5, halfL * 0.55);
  shape.bezierCurveTo(tipW * 0.55, halfL * 0.92, tipW * 0.36, halfL, 0, halfL);
  shape.bezierCurveTo(-tipW * 0.36, halfL, -tipW * 0.55, halfL * 0.92, -waistW * 0.5, halfL * 0.55);
  shape.quadraticCurveTo(-waistW * 0.44, 0, -waistW * 0.5, -halfL * 0.55);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 16,
  });

  // Lay flat in XZ plane (nose toward -Z, tail toward +Z) and bend subtle tip rockers upward!
  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const absZ = Math.abs(z);
    if (absZ > 0.52) {
      const t = (absZ - 0.52) / 0.3;
      pos.setY(i, pos.getY(i) + t * t * 0.085);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Hero Healing Sunset Snowboarder Character (100% faithfully modeled after the reference video & Concept 03!):
 * - Baggy, puffy pastel ice-blue hooded snowboard jacket & loose pants (#a6c8e0)
 * - Fluffy cream-white cat-ear helmet cover (#f8f2ea) with pastel pink inner ears & pink goggle strap
 * - Multi-strand flowing dark hair streaming dynamically from under the helmet in the wind
 * - Fluttering waist/hood drawcord ribbons whipping dynamically behind her
 * - Pastel pink mittens on expressive wide-balancing arms
 * - Cream-ivory twin-tip snowboard with upturned nose/tail & dual black bindings
 */
export function SkierCharacter() {
  const riderRootRef = useRef<THREE.Group>(null);
  const upperBodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const hairCenterRef = useRef<THREE.Group>(null);
  const hairLeftRef = useRef<THREE.Group>(null);
  const hairRightRef = useRef<THREE.Group>(null);
  const strapLeftRef = useRef<THREE.Mesh>(null);
  const strapRightRef = useRef<THREE.Mesh>(null);

  const boardGeo = useMemo(() => createSnowboardGeometry(), []);

  // Materials matching exact reference video palette
  const mats = useMemo(
    () => ({
      suitLightBlue: new THREE.MeshStandardMaterial({
        color: '#a8cbe2', // Signature pastel ice-blue baggy snowboard suit!
        roughness: 0.72,
        metalness: 0.03,
      }),
      suitShadowBlue: new THREE.MeshStandardMaterial({
        color: '#93bad6',
        roughness: 0.76,
        metalness: 0.03,
      }),
      helmetCream: new THREE.MeshStandardMaterial({
        color: '#f7f1ea', // Fluffy cream-white plush cat-ear helmet cover
        roughness: 0.88,
        metalness: 0.01,
      }),
      pastelPink: new THREE.MeshStandardMaterial({
        color: '#f2adc2', // Pastel pink mittens, goggle strap & inner cat ears!
        roughness: 0.75,
        metalness: 0.02,
      }),
      goggleLens: new THREE.MeshStandardMaterial({
        color: '#ff96b8',
        roughness: 0.12,
        metalness: 0.85,
      }),
      darkHair: new THREE.MeshStandardMaterial({
        color: '#191417', // Flowing glossy dark long hair
        roughness: 0.55,
        metalness: 0.08,
      }),
      snowboardCream: new THREE.MeshStandardMaterial({
        color: '#ece6d8', // Wide cream-ivory twin-tip snowboard!
        roughness: 0.28,
        metalness: 0.14,
      }),
      darkBinding: new THREE.MeshStandardMaterial({
        color: '#1c1e24',
        roughness: 0.52,
        metalness: 0.35,
      }),
      beltStrap: new THREE.MeshStandardMaterial({
        color: '#88adc8',
        roughness: 0.7,
      }),
    }),
    [],
  );

  useFrame((state) => {
    if (transitionRuntime.activeScene !== 'ski') return;
    const t = state.clock.elapsedTime;
    const speedNorm = Math.min(1, liveSkier.speed / 26);
    const carve = liveSkier.carveAngle; // -1..1
    const isTuck = liveSkier.isTucking;
    const isBrake = liveSkier.isBraking;
    const isAir = liveSkier.isAirborne;
    const grab = liveSkier.grabAmount;

    // Natural crouch / knee-flex absorbing terrain rollers, carving, and landings
    const crouchY =
      (isTuck ? -0.18 : 0) -
      Math.abs(carve) * 0.09 -
      (isBrake ? 0.11 : 0) -
      liveSkier.landingImpact * 0.16 +
      (isAir ? 0.08 : 0);

    if (riderRootRef.current) {
      riderRootRef.current.position.y = crouchY;
    }

    // Dynamic sideways snowboard upper-body lean & carve counter-rotation
    if (upperBodyRef.current) {
      const targetPitch = isTuck ? 0.38 : isBrake ? -0.18 : 0.16 + Math.abs(carve) * 0.14;
      const targetRoll = -carve * 0.24;
      upperBodyRef.current.rotation.x = THREE.MathUtils.lerp(upperBodyRef.current.rotation.x, targetPitch, 0.18);
      upperBodyRef.current.rotation.z = THREE.MathUtils.lerp(upperBodyRef.current.rotation.z, targetRoll, 0.18);
    }

    // Head looks naturally down the mountain toward the sunset horizon!
    if (headRef.current) {
      const targetHeadYaw = -0.52 + carve * 0.24;
      headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, targetHeadYaw, 0.16);
      headRef.current.rotation.x = isTuck ? -0.2 : -0.04;
    }

    // Joyous wide outstretched balancing arms (iconic silhouette from frame 00 & Concept 03!)
    const sway = Math.sin(t * (2.6 + speedNorm * 2.5)) * (0.04 + speedNorm * 0.04);
    if (leftArmRef.current) {
      const targetZ = isAir && grab > 0.1 ? 0.45 : isTuck ? 0.35 : 0.88 + carve * 0.25 + sway;
      const targetX = isAir && grab > 0.1 ? 0.72 : -0.08 - carve * 0.22;
      leftArmRef.current.rotation.z = THREE.MathUtils.lerp(leftArmRef.current.rotation.z, targetZ, 0.18);
      leftArmRef.current.rotation.x = THREE.MathUtils.lerp(leftArmRef.current.rotation.x, targetX, 0.18);
    }
    if (rightArmRef.current) {
      const targetZ = isAir && grab > 0.1 ? -0.85 : isTuck ? -0.35 : -0.88 + carve * 0.25 - sway;
      const targetX = isAir && grab > 0.1 ? 0.35 : 0.14 + carve * 0.2;
      rightArmRef.current.rotation.z = THREE.MathUtils.lerp(rightArmRef.current.rotation.z, targetZ, 0.18);
      rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, targetX, 0.18);
    }

    // Flowing long dark hair whipping dynamically behind helmet in the wind!
    const windFreq = 8.0 + speedNorm * 12.0;
    const windLift = 0.22 + speedNorm * 0.62;
    if (hairCenterRef.current) {
      hairCenterRef.current.rotation.x = windLift + Math.sin(t * windFreq) * (0.08 + speedNorm * 0.12);
      hairCenterRef.current.rotation.z = -carve * 0.32 + Math.cos(t * windFreq * 0.75) * 0.09;
    }
    if (hairLeftRef.current) {
      hairLeftRef.current.rotation.x = windLift * 0.92 + Math.cos(t * windFreq * 1.1) * 0.12;
      hairLeftRef.current.rotation.z = 0.18 - carve * 0.36 + Math.sin(t * windFreq * 0.85) * 0.12;
    }
    if (hairRightRef.current) {
      hairRightRef.current.rotation.x = windLift * 0.95 + Math.sin(t * windFreq * 1.18 + 1.2) * 0.12;
      hairRightRef.current.rotation.z = -0.18 - carve * 0.36 + Math.cos(t * windFreq * 0.9) * 0.12;
    }

    // Signature fluttering waist/jacket drawcord ribbons trailing playfully in the wind (frames 04, 06, 07!)
    if (strapLeftRef.current) {
      strapLeftRef.current.rotation.x = 0.55 + speedNorm * 0.75 + Math.sin(t * (windFreq * 1.3)) * 0.22;
      strapLeftRef.current.rotation.z = 0.32 - carve * 0.45 + Math.cos(t * windFreq) * 0.2;
    }
    if (strapRightRef.current) {
      strapRightRef.current.rotation.x = 0.62 + speedNorm * 0.8 + Math.cos(t * (windFreq * 1.25) + 1.0) * 0.24;
      strapRightRef.current.rotation.z = -0.24 - carve * 0.48 + Math.sin(t * windFreq * 1.1) * 0.22;
    }
  });

  return (
    <group>
      {/* ====================================================================
          1. CREAM-IVORY TWIN-TIP SNOWBOARD + DUAL BLACK BINDINGS
         ==================================================================== */}
      <group position={[0, 0.04, 0]}>
        <mesh geometry={boardGeo} material={mats.snowboardCream} castShadow receiveShadow />

        {/* Front & Rear Black Snowboard Bindings (angled in natural Regular stance) */}
        <group position={[0, 0.035, -0.26]} rotation={[0, 0.26, 0]}>
          <mesh material={mats.darkBinding} castShadow>
            <boxGeometry args={[0.24, 0.05, 0.14]} />
          </mesh>
          <mesh position={[-0.1, 0.1, 0]} rotation={[0, 0, -0.18]} material={mats.darkBinding}>
            <boxGeometry args={[0.04, 0.16, 0.13]} />
          </mesh>
        </group>

        <group position={[0, 0.035, 0.26]} rotation={[0, -0.14, 0]}>
          <mesh material={mats.darkBinding} castShadow>
            <boxGeometry args={[0.24, 0.05, 0.14]} />
          </mesh>
          <mesh position={[-0.1, 0.1, 0]} rotation={[0, 0, -0.18]} material={mats.darkBinding}>
            <boxGeometry args={[0.04, 0.16, 0.13]} />
          </mesh>
        </group>
      </group>

      {/* ====================================================================
          2. PASTEL ICE-BLUE BAGGY SNOWBOARDER (SIDEWAYS REGULAR STANCE)
         ==================================================================== */}
      <group ref={riderRootRef} position={[0, 0, 0]}>
        {/* Black Snowboard Boots */}
        <mesh position={[0, 0.16, -0.26]} rotation={[0, 0.26, 0]} material={mats.darkBinding} castShadow>
          <boxGeometry args={[0.23, 0.2, 0.13]} />
        </mesh>
        <mesh position={[0, 0.16, 0.26]} rotation={[0, -0.14, 0]} material={mats.darkBinding} castShadow>
          <boxGeometry args={[0.23, 0.2, 0.13]} />
        </mesh>

        {/* Baggy Ice-Blue Snowboard Pants (Loose relaxed knees & wide snowy cuffs!) */}
        {/* Front Leg */}
        <mesh position={[0.02, 0.42, -0.24]} rotation={[0.12, 0, 0.08]} material={mats.suitShadowBlue} castShadow>
          <capsuleGeometry args={[0.115, 0.34, 8, 12]} />
        </mesh>
        <mesh position={[0.04, 0.72, -0.18]} rotation={[-0.14, 0, 0.05]} material={mats.suitLightBlue} castShadow>
          <capsuleGeometry args={[0.125, 0.32, 8, 12]} />
        </mesh>
        {/* Back Leg */}
        <mesh position={[-0.02, 0.42, 0.24]} rotation={[-0.12, 0, 0.08]} material={mats.suitShadowBlue} castShadow>
          <capsuleGeometry args={[0.115, 0.34, 8, 12]} />
        </mesh>
        <mesh position={[0.01, 0.72, 0.18]} rotation={[0.14, 0, 0.05]} material={mats.suitLightBlue} castShadow>
          <capsuleGeometry args={[0.125, 0.32, 8, 12]} />
        </mesh>

        {/* Seamless Pelvis / Baggy Snow-Pants Waist Block (eliminates hip joint gap!) */}
        <mesh position={[0, 0.82, 0]} scale={[1.05, 0.82, 1.38]} material={mats.suitShadowBlue} castShadow>
          <sphereGeometry args={[0.21, 12, 10]} />
        </mesh>

        {/* Upper Body pivoted at hips & rotated into natural back-3/4 snowboard stance (~34°) */}
        <group ref={upperBodyRef} position={[0, 0.86, 0]} rotation={[0, 0.58, 0]}>
          {/* Puffy Relaxed Baggy Ice-Blue Snowboard Parka Jacket */}
          <mesh position={[0, 0.25, 0]} scale={[1.24, 1.06, 0.96]} material={mats.suitLightBlue} castShadow>
            <capsuleGeometry args={[0.215, 0.34, 10, 14]} />
          </mesh>
          {/* Seamless Rounded Dropped Shoulders */}
          <mesh position={[-0.21, 0.43, 0]} material={mats.suitLightBlue} castShadow>
            <sphereGeometry args={[0.115, 10, 8]} />
          </mesh>
          <mesh position={[0.21, 0.43, 0]} material={mats.suitLightBlue} castShadow>
            <sphereGeometry args={[0.115, 10, 8]} />
          </mesh>
          {/* Flared Puffy Lower Jacket Hem Skirt */}
          <mesh position={[0, 0.02, 0.02]} material={mats.suitShadowBlue} castShadow>
            <cylinderGeometry args={[0.24, 0.29, 0.28, 14]} />
          </mesh>
          {/* Relaxed Cozy Hood Draped Behind Neck */}
          <mesh position={[0, 0.48, 0.15]} rotation={[0.45, 0, 0]} material={mats.suitShadowBlue} castShadow>
            <sphereGeometry args={[0.17, 12, 10]} />
          </mesh>
          {/* Waist Cinch Belt + Iconic Fluttering Jacket Drawcord Ribbons */}
          <mesh position={[0, 0.12, 0]} material={mats.beltStrap}>
            <torusGeometry args={[0.24, 0.018, 6, 18]} />
          </mesh>
          <mesh ref={strapLeftRef} position={[-0.14, 0.12, 0.19]} material={mats.beltStrap}>
            <boxGeometry args={[0.026, 0.48, 0.01]} />
          </mesh>
          <mesh ref={strapRightRef} position={[0.12, 0.1, 0.2]} material={mats.beltStrap}>
            <boxGeometry args={[0.026, 0.54, 0.01]} />
          </mesh>

          {/* Left Outstretched Balancing Arm + Pastel Pink Mitten */}
          <group ref={leftArmRef} position={[-0.23, 0.43, 0]} rotation={[0, 0, 0.88]}>
            <mesh position={[0, -0.17, 0]} material={mats.suitLightBlue} castShadow>
              <capsuleGeometry args={[0.095, 0.3, 8, 10]} />
            </mesh>
            <mesh position={[0, -0.4, 0.03]} material={mats.suitShadowBlue} castShadow>
              <capsuleGeometry args={[0.084, 0.22, 8, 10]} />
            </mesh>
            {/* Fluffy Pastel Pink Snowboard Mitten */}
            <mesh position={[0, -0.56, 0.05]} scale={[1.05, 1.28, 0.85]} material={mats.pastelPink} castShadow>
              <sphereGeometry args={[0.078, 10, 8]} />
            </mesh>
          </group>

          {/* Right Outstretched Balancing Arm + Pastel Pink Mitten */}
          <group ref={rightArmRef} position={[0.23, 0.43, 0]} rotation={[0, 0, -0.88]}>
            <mesh position={[0, -0.17, 0]} material={mats.suitLightBlue} castShadow>
              <capsuleGeometry args={[0.095, 0.3, 8, 10]} />
            </mesh>
            <mesh position={[0, -0.4, 0.03]} material={mats.suitShadowBlue} castShadow>
              <capsuleGeometry args={[0.084, 0.22, 8, 10]} />
            </mesh>
            <mesh position={[0, -0.56, 0.05]} scale={[1.05, 1.28, 0.85]} material={mats.pastelPink} castShadow>
              <sphereGeometry args={[0.078, 10, 8]} />
            </mesh>
          </group>

          {/* Head + Fluffy Cream-White Cat-Ear Helmet + Pink Goggle Strap + Lush Flowing Dark Hair! */}
          <group ref={headRef} position={[0, 0.65, 0]} rotation={[0, -0.52, 0]}>
            <mesh material={mats.helmetCream} castShadow>
              <sphereGeometry args={[0.178, 16, 14]} />
            </mesh>

            {/* Adorable Fluffy Cat/Bear Ears on Top of Helmet */}
            {[-1, 1].map((side) => (
              <group
                key={side}
                position={[side * 0.115, 0.158, 0.01]}
                rotation={[0.08, 0, -side * 0.28]}
              >
                <mesh scale={[1.0, 1.15, 0.72]} material={mats.helmetCream} castShadow>
                  <coneGeometry args={[0.068, 0.125, 12]} />
                </mesh>
                <mesh position={[0, -0.005, -0.028]} scale={[0.62, 0.75, 0.4]} material={mats.pastelPink}>
                  <coneGeometry args={[0.055, 0.098, 10]} />
                </mesh>
              </group>
            ))}

            <mesh position={[0, 0.01, 0.01]} rotation={[Math.PI / 2, 0, 0]} material={mats.pastelPink}>
              <torusGeometry args={[0.174, 0.024, 8, 22]} />
            </mesh>
            <mesh position={[0, 0.01, -0.15]} scale={[1.25, 0.65, 0.55]} material={mats.goggleLens}>
              <sphereGeometry args={[0.105, 12, 10]} />
            </mesh>

            {/* Lush Multi-Layered Flowing Long Dark Hair cascading visibly down her back! */}
            <group position={[0, -0.05, 0.14]}>
              <group ref={hairCenterRef}>
                <mesh position={[0, -0.28, 0.05]} scale={[1.35, 1.0, 0.48]} material={mats.darkHair} castShadow>
                  <capsuleGeometry args={[0.085, 0.48, 8, 10]} />
                </mesh>
              </group>
              <group ref={hairLeftRef} position={[-0.085, 0.01, -0.01]}>
                <mesh position={[0, -0.24, 0.04]} scale={[0.98, 1.0, 0.44]} material={mats.darkHair} castShadow>
                  <capsuleGeometry args={[0.068, 0.4, 6, 8]} />
                </mesh>
              </group>
              <group ref={hairRightRef} position={[0.085, 0.01, -0.01]}>
                <mesh position={[0, -0.24, 0.04]} scale={[0.98, 1.0, 0.44]} material={mats.darkHair} castShadow>
                  <capsuleGeometry args={[0.068, 0.4, 6, 8]} />
                </mesh>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
