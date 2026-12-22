import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { skiRuntime, useGameStore } from '../../store/useGameStore';
import { envRuntime } from '../../store/useWorldStore';
import { createSeededRandom } from '../../utils/math';

/**
 * Towering panoramic Canadian Rockies / Alps mountain range ring that follows
 * the skier at the distant horizon, delivering Riders Republic-scale verticality
 * and misty deep-valley depth during cliff drops!
 */
export function SkiBackdrop() {
  const groupRef = useRef<THREE.Group>(null);
  const hazePlaneMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const peaks = useMemo(() => {
    const rng = createSeededRandom(442026);
    const items: {
      pos: [number, number, number];
      radius: number;
      height: number;
      rotY: number;
      snowRatio: number;
    }[] = [];

    // 28 monumental jagged alpine peaks encircling the horizon (densest ahead toward -Z)
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      const dist = 165 + rng() * 95;
      const x = Math.sin(ang) * dist;
      const z = -Math.cos(ang) * dist;
      const height = 65 + rng() * 95;
      const radius = 36 + rng() * 44;
      items.push({
        pos: [x, -58 + height * 0.36, z],
        radius,
        height,
        rotY: rng() * Math.PI * 2,
        snowRatio: 0.42 + rng() * 0.22,
      });
    }
    return items;
  }, []);

  useFrame(() => {
    const mode = useGameStore.getState().mode;
    const active = mode === 'skiing' || mode === 'paused' || mode === 'game_over' || mode === 'exiting_ski';
    if (!groupRef.current) return;
    groupRef.current.visible = active;
    if (!active) return;

    // Follow skier smoothly with subtle vertical parallax so peaks feel colossal & infinite
    groupRef.current.position.set(
      skiRuntime.x,
      skiRuntime.y - 16,
      skiRuntime.z - 25,
    );

    if (hazePlaneMatRef.current) {
      hazePlaneMatRef.current.color.copy(envRuntime.dayNight.fog);
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      {peaks.map((p, idx) => (
        <group key={idx} position={p.pos} rotation={[0, p.rotY, 0]}>
          {/* Dark Granite Mountain Massif */}
          <mesh>
            <coneGeometry args={[p.radius, p.height, 6]} />
            <meshStandardMaterial color="#495a70" roughness={0.94} flatShading />
          </mesh>
          {/* Gleaming Alpine Snow Crown */}
          <mesh position={[0, p.height * (0.5 - p.snowRatio * 0.5) + 0.5, 0]}>
            <coneGeometry args={[p.radius * p.snowRatio * 1.03, p.height * p.snowRatio, 6]} />
            <meshStandardMaterial color="#e8f3ff" roughness={0.82} flatShading />
          </mesh>
        </group>
      ))}

      {/* Deep Misty Alpine Valley Sea below the cliffs */}
      <mesh position={[0, -56, -75]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[320, 32]} />
        <meshBasicMaterial ref={hazePlaneMatRef} color="#a8c8e8" transparent opacity={0.62} />
      </mesh>
    </group>
  );
}
