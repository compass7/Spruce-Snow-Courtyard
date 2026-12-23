import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { getDirectionalWoodTextures } from '../../../scene/showcase/courtyardTextures';
import { useMontBlancStore } from '../../store';
import { createWoodSignTexture, PlazaFrame, plazaGroundedWorld, plazaToWorld } from './finishLayout';

const BOARD_COLORS = ['#d85545', '#3e84b8', '#e5a94c', '#3d9986', '#7a63a8'];

/** Reusable casual wooden ski & snowboard rack holding colorful boards/skis. */
export function WoodenSkiRack({
  position,
  rotationY,
  woodMap,
  seedOffset = 0,
}: {
  position: [number, number, number];
  rotationY: number;
  woodMap: THREE.Texture;
  seedOffset?: number;
}) {
  const slots = [-0.95, -0.48, 0, 0.48, 0.95];
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* A-frame side posts */}
      {[-1.25, 1.25].map((sx) => (
        <group key={sx} position={[sx, 0, 0]}>
          <mesh position={[0, 0.72, -0.22]} rotation={[0.16, 0, 0]} castShadow>
            <boxGeometry args={[0.1, 1.5, 0.1]} />
            <meshStandardMaterial map={woodMap} color="#63422b" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.72, 0.22]} rotation={[-0.16, 0, 0]} castShadow>
            <boxGeometry args={[0.1, 1.5, 0.1]} />
            <meshStandardMaterial map={woodMap} color="#63422b" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.12, 0]}>
            <boxGeometry args={[0.1, 0.08, 0.72]} />
            <meshStandardMaterial color="#4f3422" roughness={0.88} />
          </mesh>
        </group>
      ))}
      {/* Horizontal rack bars + snow dusting */}
      <mesh position={[0, 1.18, 0]} castShadow>
        <boxGeometry args={[2.68, 0.09, 0.12]} />
        <meshStandardMaterial map={woodMap} color="#6c4930" roughness={0.84} />
      </mesh>
      <mesh position={[0, 1.24, 0]}>
        <boxGeometry args={[2.64, 0.05, 0.14]} />
        <meshStandardMaterial color="#edf4fc" roughness={0.92} />
      </mesh>
      <mesh position={[0, 0.32, 0.12]}>
        <boxGeometry args={[2.6, 0.07, 0.09]} />
        <meshStandardMaterial color="#583b27" roughness={0.88} />
      </mesh>

      {/* Leaning snowboards & skis */}
      {slots.map((x, idx) => {
        const isSkiPair = (idx + seedOffset) % 2 === 0;
        const col = BOARD_COLORS[(idx + seedOffset) % BOARD_COLORS.length];
        if (isSkiPair) {
          return (
            <group key={idx} position={[x, 0.86, 0.09]} rotation={[-0.14, 0, (idx - 2) * 0.025]}>
              <mesh position={[-0.06, 0, 0]} castShadow>
                <boxGeometry args={[0.09, 1.66, 0.03]} />
                <meshStandardMaterial color={col} roughness={0.42} metalness={0.12} />
              </mesh>
              <mesh position={[0.06, 0, 0]} castShadow>
                <boxGeometry args={[0.09, 1.66, 0.03]} />
                <meshStandardMaterial color={col} roughness={0.42} metalness={0.12} />
              </mesh>
            </group>
          );
        }
        return (
          <mesh
            key={idx}
            position={[x, 0.8, 0.11]}
            rotation={[-0.15, 0, (idx - 2) * 0.03]}
            castShadow
          >
            <boxGeometry args={[0.29, 1.54, 0.035]} />
            <meshStandardMaterial color={col} roughness={0.38} metalness={0.14} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Cozy Nordic timber path lantern post matching the warm alpine village feel. */
function TimberLanternPost({
  position,
  rotationY,
  glowIntensity,
}: {
  position: [number, number, number];
  rotationY: number;
  glowIntensity: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 1.65, 0]} castShadow>
        <boxGeometry args={[0.16, 3.4, 0.16]} />
        <meshStandardMaterial color="#4e3423" roughness={0.88} />
      </mesh>
      <mesh position={[0.32, 3.22, 0]} castShadow>
        <boxGeometry args={[0.84, 0.12, 0.12]} />
        <meshStandardMaterial color="#4e3423" roughness={0.86} />
      </mesh>
      {/* Diagonal brace */}
      <mesh position={[0.24, 2.94, 0]} rotation={[0, 0, 0.78]}>
        <boxGeometry args={[0.52, 0.08, 0.08]} />
        <meshStandardMaterial color="#4e3423" roughness={0.88} />
      </mesh>
      {/* Snow cap on beam */}
      <mesh position={[0.26, 3.31, 0]}>
        <boxGeometry args={[0.88, 0.07, 0.16]} />
        <meshStandardMaterial color="#edf4fc" roughness={0.92} />
      </mesh>
      {/* Hanging iron lantern */}
      <group position={[0.64, 2.86, 0]}>
        <mesh position={[0, 0.25, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 0.16, 6]} />
          <meshStandardMaterial color="#24272f" metalness={0.6} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.15, 0]}>
          <coneGeometry args={[0.22, 0.14, 4]} />
          <meshStandardMaterial color="#272b34" metalness={0.5} roughness={0.55} />
        </mesh>
        <mesh position={[0, -0.02, 0]}>
          <boxGeometry args={[0.22, 0.28, 0.22]} />
          <meshBasicMaterial
            color={[2.2 * glowIntensity, 1.55 * glowIntensity, 0.68 * glowIntensity]}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, -0.18, 0]}>
          <boxGeometry args={[0.26, 0.05, 0.26]} />
          <meshStandardMaterial color="#272b34" metalness={0.5} roughness={0.55} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Modest weathered-timber FINISH archway with snow cap, light pine garland & warm fairy lights,
 * plus casual ski-base props: 2600M wooden signpost, left ski rack, path lanterns, and
 * a single relaxed strand of warm festoon bulbs connecting the cabin eave to a clearing post.
 */
export function FinishArchAndProps({ frame }: { frame: PlazaFrame }) {
  const lightingKey = useMontBlancStore((s) => s.lighting);
  const wood = useMemo(() => getDirectionalWoodTextures('vertical'), []);

  const finishSignTex = useMemo(
    () =>
      createWoodSignTexture(['FINISH'], {
        width: 512,
        height: 150,
        bg: '#5f3d26',
        border: '#3a2214',
        fg: '#fff3d6',
        fontSize: 82,
      }),
    [],
  );

  const mileSignTex = useMemo(
    () =>
      createWoodSignTexture(['2600M'], {
        width: 320,
        height: 112,
        bg: '#66432b',
        border: '#3e2616',
        fg: '#fff2d2',
        fontSize: 56,
      }),
    [],
  );

  useEffect(
    () => () => {
      finishSignTex.dispose();
      mileSignTex.dispose();
    },
    [finishSignTex, mileSignTex],
  );

  const archCenter = useMemo(() => plazaGroundedWorld(frame, 0, 6.0, 1.2, 0.15), [frame]);
  const signPostPos = useMemo(() => plazaToWorld(frame, -13.6, 1.4, -0.08), [frame]);
  const leftRackPos = useMemo(() => plazaGroundedWorld(frame, -11.2, 0.2, 0.8, 0.06), [frame]);

  const lanternPosts = useMemo(
    () => [
      { pos: plazaToWorld(frame, -16.8, -5.5, -0.1), rot: frame.yaw + 0.28 },
      { pos: plazaToWorld(frame, -15.4, -17.0, -0.1), rot: frame.yaw + 0.85 },
      { pos: plazaToWorld(frame, 17.5, -0.8, -0.1), rot: frame.yaw - 2.6 },
    ],
    [frame],
  );

  // One relaxed warm festoon bulb strand from a wooden post near the tree clearing to the cabin eave
  const festoon = useMemo(() => {
    const postBase = plazaToWorld(frame, -3.2, -16.2, -0.12);
    const cabinHook = plazaToWorld(frame, 8.6, -11.4, 3.65);
    const start = new THREE.Vector3(postBase[0], postBase[1] + 4.35, postBase[2]);
    const end = new THREE.Vector3(cabinHook[0], cabinHook[1], cabinHook[2]);

    const pts: THREE.Vector3[] = [];
    const bulbPositions: THREE.Vector3[] = [];
    const segs = 16;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = start.clone().lerp(end, t);
      p.y -= Math.sin(t * Math.PI) * 1.15;
      pts.push(p);
      if (i > 0 && i < segs) {
        bulbPositions.push(p.clone().add(new THREE.Vector3(0, -0.12, 0)));
      }
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const wireGeo = new THREE.TubeGeometry(curve, 24, 0.018, 5, false);
    return { postBase, wireGeo, bulbPositions };
  }, [frame]);

  useEffect(() => () => festoon.wireGeo.dispose(), [festoon]);

  // Subtle garland puffs + fairy lights along the finish arch beam & upper posts
  const garlandDetails = useMemo(() => {
    const puffs: { pos: [number, number, number]; r: number }[] = [];
    const bulbs: [number, number, number][] = [];
    const spanHalf = 6.25;
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const x = -spanHalf + t * spanHalf * 2;
      const droop = Math.sin(t * Math.PI) * 0.34;
      puffs.push({ pos: [x, 5.02 - droop, 0.36], r: 0.24 + (i % 3) * 0.04 });
      if (i % 2 === 1) {
        bulbs.push([x, 4.92 - droop, 0.56]);
      }
    }
    for (const side of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        const y = 2.6 + j * 0.42;
        const wrap = Math.sin(j * 1.35) * 0.24;
        puffs.push({ pos: [side * (6.2 + wrap * 0.3), y, 0.34], r: 0.21 });
        if (j % 2 === 0) {
          bulbs.push([side * (6.2 + wrap * 0.45), y, 0.52]);
        }
      }
    }
    return { puffs, bulbs };
  }, []);

  const glow = lightingKey === 'summit' ? 0.58 : lightingKey === 'aurora' ? 1.25 : 1.0;

  return (
    <group>
      {/* ① MODEST WEATHERED-TIMBER FINISH ARCHWAY */}
      <group position={archCenter} rotation={[0, frame.yaw, 0]}>
        {/* Left & right heavy timber posts */}
        {[-6.2, 6.2].map((px) => (
          <group key={px} position={[px, 0, 0]}>
            <mesh position={[0, 2.75, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.48, 5.5, 0.48]} />
              <meshStandardMaterial map={wood.map} color="#63422b" roughness={0.86} />
            </mesh>
            {/* Diagonal knee brace */}
            <mesh
              position={[px < 0 ? 0.72 : -0.72, 4.42, 0]}
              rotation={[0, 0, px < 0 ? -0.76 : 0.76]}
              castShadow
            >
              <boxGeometry args={[0.24, 1.8, 0.26]} />
              <meshStandardMaterial map={wood.map} color="#5a3b26" roughness={0.86} />
            </mesh>
          </group>
        ))}

        {/* Top timber lintel beam */}
        <mesh position={[0, 5.36, 0]} castShadow receiveShadow>
          <boxGeometry args={[14.2, 0.52, 0.54]} />
          <meshStandardMaterial map={wood.map} color="#68452d" roughness={0.84} />
        </mesh>

        {/* Thick natural snow blanket sitting atop the arch beam */}
        <mesh position={[0, 5.72, 0]} castShadow receiveShadow>
          <boxGeometry args={[14.35, 0.28, 0.64]} />
          <meshStandardMaterial color="#eef5fd" roughness={0.92} />
        </mesh>
        <mesh position={[-3.4, 5.84, 0.04]}>
          <sphereGeometry args={[0.42, 10, 6]} />
          <meshStandardMaterial color="#eef5fd" roughness={0.92} />
        </mesh>
        <mesh position={[2.8, 5.83, -0.02]}>
          <sphereGeometry args={[0.38, 10, 6]} />
          <meshStandardMaterial color="#eef5fd" roughness={0.92} />
        </mesh>

        {/* Suspended wooden FINISH sign */}
        {[-1.55, 1.55].map((cx) => (
          <mesh key={cx} position={[cx, 4.86, 0]}>
            <cylinderGeometry args={[0.025, 0.025, 0.58, 6]} />
            <meshStandardMaterial color="#252830" metalness={0.65} roughness={0.5} />
          </mesh>
        ))}
        <mesh position={[0, 4.18, 0]} castShadow>
          <boxGeometry args={[4.2, 1.18, 0.14]} />
          <meshStandardMaterial color="#4b301f" roughness={0.84} />
        </mesh>
        <mesh position={[0, 4.18, 0.08]}>
          <planeGeometry args={[4.05, 1.06]} />
          <meshStandardMaterial
            map={finishSignTex}
            emissive="#ffca7a"
            emissiveMap={finishSignTex}
            emissiveIntensity={lightingKey === 'summit' ? 0.1 : 0.34}
            roughness={0.78}
          />
        </mesh>
        <mesh position={[0, 4.18, -0.08]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[4.05, 1.06]} />
          <meshStandardMaterial
            map={finishSignTex}
            emissive="#ffca7a"
            emissiveMap={finishSignTex}
            emissiveIntensity={lightingKey === 'summit' ? 0.1 : 0.34}
            roughness={0.78}
          />
        </mesh>

        {/* Light evergreen pine garland + subtle warm fairy lights */}
        {garlandDetails.puffs.map((pf, idx) => (
          <mesh key={`gp-${idx}`} position={pf.pos}>
            <dodecahedronGeometry args={[pf.r, 0]} />
            <meshStandardMaterial color="#244a32" roughness={0.92} />
          </mesh>
        ))}
        {garlandDetails.bulbs.map((bp, idx) => (
          <mesh key={`gb-${idx}`} position={bp}>
            <sphereGeometry args={[0.068, 6, 6]} />
            <meshBasicMaterial
              color={[2.4 * glow, 1.65 * glow, 0.65 * glow]}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* ② 2600M WOODEN TRAIL SIGNPOST (Left Clearing) */}
      <group position={signPostPos} rotation={[0, frame.yaw + 0.24, 0]}>
        <mesh position={[0, 1.15, 0]} castShadow>
          <boxGeometry args={[0.16, 2.4, 0.16]} />
          <meshStandardMaterial map={wood.map} color="#5e3e28" roughness={0.86} />
        </mesh>
        <mesh position={[0.14, 1.85, 0.08]} rotation={[0, 0, 0.05]} castShadow>
          <boxGeometry args={[1.55, 0.52, 0.08]} />
          <meshStandardMaterial color="#4e3220" roughness={0.85} />
        </mesh>
        <mesh position={[0.14, 1.85, 0.125]} rotation={[0, 0, 0.05]}>
          <planeGeometry args={[1.48, 0.46]} />
          <meshStandardMaterial map={mileSignTex} roughness={0.8} />
        </mesh>
        <mesh position={[0.14, 1.85, 0.035]} rotation={[0, Math.PI, -0.05]}>
          <planeGeometry args={[1.48, 0.46]} />
          <meshStandardMaterial map={mileSignTex} roughness={0.8} />
        </mesh>
        {/* Small snow cap */}
        <mesh position={[0.12, 2.13, 0.08]} rotation={[0, 0, 0.05]}>
          <boxGeometry args={[1.52, 0.06, 0.11]} />
          <meshStandardMaterial color="#edf4fc" roughness={0.92} />
        </mesh>
      </group>

      {/* ③ CASUAL LEFT SKI & SNOWBOARD RACK */}
      <WoodenSkiRack
        position={leftRackPos}
        rotationY={frame.yaw + 0.35}
        woodMap={wood.map}
        seedOffset={0}
      />

      {/* ④ WARM TIMBER PATH LANTERN POSTS */}
      {lanternPosts.map((lp, idx) => (
        <TimberLanternPost
          key={`flamp-${idx}`}
          position={lp.pos}
          rotationY={lp.rot}
          glowIntensity={glow}
        />
      ))}

      {/* ⑤ SINGLE RELAXED WARM FESTOON STRING LIGHT ACROSS THE CLEARING */}
      <group>
        {/* Support post near the tree clearing */}
        <mesh
          position={[festoon.postBase[0], festoon.postBase[1] + 2.25, festoon.postBase[2]]}
          castShadow
        >
          <cylinderGeometry args={[0.09, 0.12, 4.6, 8]} />
          <meshStandardMaterial map={wood.map} color="#533725" roughness={0.88} />
        </mesh>
        <mesh geometry={festoon.wireGeo}>
          <meshBasicMaterial color="#1f232c" />
        </mesh>
        {festoon.bulbPositions.map((bp, idx) => (
          <mesh key={`fb-${idx}`} position={bp}>
            <sphereGeometry args={[0.085, 7, 7]} />
            <meshBasicMaterial
              color={[2.5 * glow, 1.78 * glow, 0.76 * glow]}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
