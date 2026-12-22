import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { envRuntime } from '../../store/useWorldStore';
import { skiRuntime, useGameStore } from '../../store/useGameStore';
import { getSkiNormal } from './TerrainHeight';
import { damp } from '../../utils/math';

const _normal = new THREE.Vector3();

/**
 * High-contrast Riders Republic-inspired rider supporting:
 * - Instant switching between Snowboard and Twin Skis
 * - Frontflip / Backflip / 360-720 Spin / Indy & X-Cross Grab poses
 * - Clean upper-body hiding in 1st-Person GoPro POV while keeping board/ski tips visible
 * - Automatic night-skiing headlamp under Aurora Borealis
 */
export function SkierModel() {
  const rootRef = useRef<THREE.Group>(null);
  const trickPivotRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const upperBodyRef = useRef<THREE.Group>(null);
  const boardGroupRef = useRef<THREE.Group>(null);
  const leftSkiRef = useRef<THREE.Mesh>(null);
  const rightSkiRef = useRef<THREE.Mesh>(null);
  const scarfRef = useRef<THREE.Mesh>(null);
  const headlampRef = useRef<THREE.SpotLight>(null);
  const headlampTargetRef = useRef<THREE.Object3D>(null);

  const gearType = useGameStore((s) => s.gearType);
  const cameraView = useGameStore((s) => s.cameraView);
  const isFirstPerson = cameraView === 'first_person';

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    const mode = useGameStore.getState().mode;
    if (mode !== 'skiing' && mode !== 'paused' && mode !== 'game_over') return;

    if (rootRef.current && trickPivotRef.current && bodyRef.current) {
      rootRef.current.position.set(skiRuntime.x, skiRuntime.y, skiRuntime.z);

      getSkiNormal(skiRuntime.x, skiRuntime.z, _normal);
      const slopePitch = skiRuntime.airborne ? -0.14 : -Math.atan2(_normal.z, _normal.y);
      rootRef.current.rotation.set(slopePitch, skiRuntime.yaw, 0);

      // Apply airborne flips (pitchAngle) and spins (spinAngle) around rider center of mass
      trickPivotRef.current.rotation.set(skiRuntime.pitchAngle, skiRuntime.spinAngle, 0);

      // Carve banking + landing squash/rebound + grab tuck
      bodyRef.current.rotation.z = skiRuntime.roll;
      const targetSquash =
        skiRuntime.grabbing
          ? 0.72
          : skiRuntime.landingImpact > 0.08
            ? 1 - skiRuntime.landingImpact * 0.25
            : skiRuntime.tucking
              ? 0.8
              : 1.0;
      bodyRef.current.scale.y = damp(bodyRef.current.scale.y, targetSquash, 12, dt);

      // Invincibility blink feedback
      bodyRef.current.visible =
        skiRuntime.invincibleTimer <= 0 || Math.floor(skiRuntime.invincibleTimer * 14) % 2 === 0;
    }

    // Grab pose animation for Snowboard vs Twin Skis
    if (gearType === 'snowboard' && boardGroupRef.current) {
      const targetBoardTilt = skiRuntime.grabbing ? 0.52 : 0;
      boardGroupRef.current.rotation.z = damp(boardGroupRef.current.rotation.z, targetBoardTilt, 12, dt);
      boardGroupRef.current.position.y = damp(boardGroupRef.current.position.y, skiRuntime.grabbing ? 0.25 : 0, 12, dt);
    }

    if (gearType === 'ski' && leftSkiRef.current && rightSkiRef.current) {
      // Iconic freestyle X-Cross ski grab while airborne!
      const crossYaw = skiRuntime.grabbing ? 0.42 : 0;
      leftSkiRef.current.rotation.y = damp(leftSkiRef.current.rotation.y, -crossYaw, 12, dt);
      rightSkiRef.current.rotation.y = damp(rightSkiRef.current.rotation.y, crossYaw, 12, dt);
    }

    // Fluttering scarf driven by speed
    if (scarfRef.current) {
      scarfRef.current.rotation.x = 0.55 + Math.sin(t * (10 + skiRuntime.speedNorm * 14)) * 0.22;
      scarfRef.current.rotation.y = Math.cos(t * 9) * 0.18 - skiRuntime.roll * 0.6;
    }

    // Hide upper body in 1st-person POV so helmet/torso never block the GoPro lens
    if (upperBodyRef.current) {
      upperBodyRef.current.visible = !isFirstPerson;
    }

    // Night skiing headlamp
    if (headlampRef.current && headlampTargetRef.current) {
      const night = envRuntime.dayNight.nightFactor;
      headlampRef.current.intensity = night > 0.18 ? night * 52 : 0;
      headlampTargetRef.current.position.set(
        skiRuntime.x - Math.sin(skiRuntime.yaw) * 16,
        skiRuntime.y - 5.5,
        skiRuntime.z - 32,
      );
      headlampTargetRef.current.updateMatrixWorld();
    }
  });

  return (
    <>
      <group ref={rootRef}>
        {/* Pivot raised to rider waist (y=1.0) so Frontflips & Backflips rotate cleanly around center of mass */}
        <group ref={trickPivotRef} position={[0, 1.0, 0]}>
          <group ref={bodyRef} position={[0, -1.0, 0]}>
            {/* --- GEAR: SNOWBOARD --- */}
            {gearType === 'snowboard' && (
              <group ref={boardGroupRef}>
                {/* Freestyle Twin-Tip Snowboard Deck */}
                <mesh position={[0, 0.06, 0]} castShadow>
                  <boxGeometry args={[0.48, 0.07, 2.2]} />
                  <meshStandardMaterial color="#ff3b5c" roughness={0.32} metalness={0.28} />
                </mesh>
                {/* Racing Center Stripe */}
                <mesh position={[0, 0.1, 0]}>
                  <boxGeometry args={[0.16, 0.02, 1.95]} />
                  <meshStandardMaterial color="#00e5ff" roughness={0.3} />
                </mesh>
                {/* Upturned Curved Nose & Tail */}
                <mesh position={[0, 0.13, -1.16]} rotation={[0.38, 0, 0]} castShadow>
                  <boxGeometry args={[0.44, 0.06, 0.34]} />
                  <meshStandardMaterial color="#e9f52b" roughness={0.35} />
                </mesh>
                <mesh position={[0, 0.13, 1.16]} rotation={[-0.38, 0, 0]} castShadow>
                  <boxGeometry args={[0.44, 0.06, 0.34]} />
                  <meshStandardMaterial color="#e9f52b" roughness={0.35} />
                </mesh>
                {/* Bindings */}
                <mesh position={[0, 0.14, -0.34]}>
                  <boxGeometry args={[0.34, 0.1, 0.22]} />
                  <meshStandardMaterial color="#1a2230" roughness={0.7} />
                </mesh>
                <mesh position={[0, 0.14, 0.34]}>
                  <boxGeometry args={[0.34, 0.1, 0.22]} />
                  <meshStandardMaterial color="#1a2230" roughness={0.7} />
                </mesh>
              </group>
            )}

            {/* --- GEAR: TWIN SKIS --- */}
            {gearType === 'ski' && (
              <group>
                <mesh ref={leftSkiRef} position={[-0.3, 0.06, -0.05]} castShadow>
                  <boxGeometry args={[0.17, 0.07, 2.35]} />
                  <meshStandardMaterial color="#18a0fb" roughness={0.32} metalness={0.3} />
                </mesh>
                <mesh ref={rightSkiRef} position={[0.3, 0.06, -0.05]} castShadow>
                  <boxGeometry args={[0.17, 0.07, 2.35]} />
                  <meshStandardMaterial color="#18a0fb" roughness={0.32} metalness={0.3} />
                </mesh>
              </group>
            )}

            {/* --- RIDER BODY (Sideways stance for Snowboard, Forward for Skis) --- */}
            <group
              ref={upperBodyRef}
              rotation={[0, gearType === 'snowboard' ? Math.PI * 0.32 : 0, 0]}
            >
              {/* Alpine Cyan Insulated Ski Pants / Legs */}
              <mesh position={[-0.24, 0.48, 0.06]} castShadow>
                <boxGeometry args={[0.24, 0.74, 0.26]} />
                <meshStandardMaterial color="#168aad" roughness={0.78} flatShading />
              </mesh>
              <mesh position={[0.24, 0.48, 0.06]} castShadow>
                <boxGeometry args={[0.24, 0.74, 0.26]} />
                <meshStandardMaterial color="#168aad" roughness={0.78} flatShading />
              </mesh>

              {/* High-Visibility Riders Republic Neon Yellow-Lime Jacket */}
              <mesh position={[0, 1.16, 0.02]} rotation={[0.18, 0, 0]} castShadow>
                <boxGeometry args={[0.74, 0.88, 0.44]} />
                <meshStandardMaterial color="#e6f02e" roughness={0.72} flatShading />
              </mesh>

              {/* Arms (Spread out for balance on snowboard, tucked with poles on skis) */}
              <mesh
                position={[-0.54, 1.15, 0.04]}
                rotation={[0.2, 0, gearType === 'snowboard' ? 0.58 : 0.22]}
                castShadow
              >
                <boxGeometry args={[0.22, 0.68, 0.22]} />
                <meshStandardMaterial color="#d4df22" roughness={0.75} flatShading />
              </mesh>
              <mesh
                position={[0.54, 1.15, 0.04]}
                rotation={[0.2, 0, gearType === 'snowboard' ? -0.58 : -0.22]}
                castShadow
              >
                <boxGeometry args={[0.22, 0.68, 0.22]} />
                <meshStandardMaterial color="#d4df22" roughness={0.75} flatShading />
              </mesh>

              {/* Sporty Dark Slate & Red Backpack */}
              <mesh position={[0, 1.2, 0.3]} rotation={[0.18, 0, 0]} castShadow>
                <boxGeometry args={[0.48, 0.58, 0.24]} />
                <meshStandardMaterial color="#1f2937" roughness={0.82} />
              </mesh>
              <mesh position={[0, 1.26, 0.43]} rotation={[0.18, 0, 0]}>
                <boxGeometry args={[0.34, 0.14, 0.04]} />
                <meshStandardMaterial color="#ff3b5c" roughness={0.5} />
              </mesh>

              {/* Fluttering Crimson Scarf */}
              <mesh ref={scarfRef} position={[0, 1.56, 0.28]} rotation={[0.55, 0, 0]}>
                <boxGeometry args={[0.22, 0.12, 0.72]} />
                <meshStandardMaterial color="#ff3b5c" roughness={0.8} />
              </mesh>

              {/* White Extreme-Sports Helmet + Luminous Cyan Mirror Goggles */}
              <mesh position={[0, 1.84, -0.04]} castShadow>
                <dodecahedronGeometry args={[0.33, 1]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.35} flatShading />
              </mesh>
              <mesh position={[0, 1.84, -0.33]}>
                <boxGeometry args={[0.4, 0.16, 0.1]} />
                <meshBasicMaterial color={[0.35, 1.75, 2.3]} toneMapped={false} />
              </mesh>

              {/* Ski Poles (only shown in Ski mode) */}
              {gearType === 'ski' && (
                <>
                  <mesh position={[-0.56, 0.92, 0.46]} rotation={[0.88, 0, 0.2]}>
                    <cylinderGeometry args={[0.025, 0.025, 1.55, 5]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.6} />
                  </mesh>
                  <mesh position={[0.56, 0.92, 0.46]} rotation={[0.88, 0, -0.2]}>
                    <cylinderGeometry args={[0.025, 0.025, 1.55, 5]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.6} />
                  </mesh>
                </>
              )}
            </group>
          </group>
        </group>

        {/* Night Skiing Headlamp SpotLight */}
        <spotLight
          ref={headlampRef}
          position={[0, 2.0, -0.4]}
          angle={0.58}
          penumbra={0.55}
          distance={72}
          decay={1.35}
          color="#fff4d6"
          intensity={0}
          target={headlampTargetRef.current ?? undefined}
        />
      </group>
      <object3D ref={headlampTargetRef} />
    </>
  );
}
