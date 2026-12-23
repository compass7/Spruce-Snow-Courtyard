import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTerrainHeight } from '../../terrain';
import { liveSkier, useMontBlancStore } from '../../store';
import { transitionRuntime } from '../../../store/useAppModeStore';
import { PlazaFrame, plazaToWorld } from './finishLayout';

interface VisitorAppearance {
  jacket: string;
  pants: string;
  hat: string;
  scarf?: string;
  prop?: 'mug' | 'skis' | 'board';
  scale?: number;
}

interface StrollerSpec {
  id: string;
  appearance: VisitorAppearance;
  /** Closed walking loop in plaza-local (lx, lz) coordinates */
  waypoints: [number, number][];
  speed: number; // m/s (relaxed ~0.85..1.15 m/s)
  phase: number; // 0..1 initial progress along loop
}

interface RestingSpec {
  id: string;
  appearance: VisitorAppearance;
  lx: number;
  lz: number;
  facingOffset: number; // radians relative to frame.yaw
  seated?: boolean;
  phase: number;
}

const STROLLERS: StrollerSpec[] = [
  // Pair of friends strolling casually between the Christmas tree clearing and cabin
  {
    id: 'stroll-pair-a',
    appearance: { jacket: '#c87f52', pants: '#353a47', hat: '#b83c38', scarf: '#f2e6d0' },
    waypoints: [
      [-6.8, -8.5],
      [-1.5, -10.2],
      [3.2, -8.6],
      [1.8, -4.6],
      [-4.2, -5.2],
    ],
    speed: 0.92,
    phase: 0.08,
  },
  {
    id: 'stroll-pair-b',
    appearance: { jacket: '#3d6e8c', pants: '#2c3240', hat: '#e5cfab', scarf: '#a63834' },
    waypoints: [
      [-7.6, -7.8],
      [-2.1, -9.4],
      [2.5, -7.9],
      [1.1, -3.9],
      [-4.9, -4.5],
    ],
    speed: 0.92,
    phase: 0.06,
  },
  // Skier carrying skis walking leisurely from the left ski rack across the snow
  {
    id: 'stroll-skis',
    appearance: { jacket: '#2f827c', pants: '#27303e', hat: '#d99a44', prop: 'skis' },
    waypoints: [
      [-9.8, 0.8],
      [-6.5, -2.8],
      [-5.4, -7.8],
      [-9.6, -6.2],
    ],
    speed: 0.88,
    phase: 0.35,
  },
  // Relaxed visitor strolling through the back clearing near the string lights
  {
    id: 'stroll-back',
    appearance: { jacket: '#8f475e', pants: '#2f3545', hat: '#ece3d5', prop: 'board' },
    waypoints: [
      [-4.5, -19.2],
      [2.2, -18.6],
      [5.4, -14.8],
      [-1.2, -15.4],
    ],
    speed: 0.84,
    phase: 0.62,
  },
  // Skier drifting from the cabin porch toward the tree bench
  {
    id: 'stroll-cabin',
    appearance: { jacket: '#d89b3c', pants: '#2c3446', hat: '#2c3b57', scarf: '#f4ebe0' },
    waypoints: [
      [5.6, -9.2],
      [2.6, -12.8],
      [-2.2, -13.4],
      [1.8, -8.8],
    ],
    speed: 0.86,
    phase: 0.81,
  },
];

const RESTING_VISITORS: RestingSpec[] = [
  // Two skiers warming up with hot drinks by the stone fire pit
  {
    id: 'fire-1',
    appearance: { jacket: '#b8423a', pants: '#2c303c', hat: '#f2e4ce', prop: 'mug' },
    lx: 8.1,
    lz: -3.2,
    facingOffset: 1.35,
    phase: 0.4,
  },
  {
    id: 'fire-2',
    appearance: { jacket: '#4d826e', pants: '#343948', hat: '#d87a4a', scarf: '#f4e8d2', prop: 'mug' },
    lx: 10.1,
    lz: -2.6,
    facingOffset: 2.55,
    phase: 2.1,
  },
  // Skier visiting the hot-drink supply counter
  {
    id: 'supply-guest',
    appearance: { jacket: '#4b6c9e', pants: '#2b303e', hat: '#e3b04b', prop: 'mug' },
    lx: 11.4,
    lz: -7.9,
    facingOffset: 2.75,
    phase: 1.2,
  },
  // Skier resting on the wooden bench beside the Christmas tree
  {
    id: 'bench-sitter',
    appearance: { jacket: '#55758a', pants: '#29303d', hat: '#c2413b', scarf: '#efe4d4' },
    lx: -5.8,
    lz: -14.1,
    facingOffset: 0.36,
    seated: true,
    phase: 3.0,
  },
  // Skier pausing casually near the left ski rack
  {
    id: 'rack-browser',
    appearance: { jacket: '#c48350', pants: '#2f3644', hat: '#324861', prop: 'skis' },
    lx: -9.5,
    lz: 1.6,
    facingOffset: -0.95,
    phase: 4.2,
  },
];

interface ArticulatedHandles {
  root: THREE.Group | null;
  torso: THREE.Group | null;
  head: THREE.Group | null;
  leftLeg: THREE.Group | null;
  rightLeg: THREE.Group | null;
  leftArm: THREE.Group | null;
  rightArm: THREE.Group | null;
}

/** Lightweight articulated stylized alpine skier/visitor figure (~1.72m tall). */
function StylizedVisitor({
  appearance,
  seated = false,
  initialPosition,
  initialRotationY = 0,
  register,
}: {
  appearance: VisitorAppearance;
  seated?: boolean;
  initialPosition: [number, number, number];
  initialRotationY?: number;
  register: (h: ArticulatedHandles) => void;
}) {
  const handles = useRef<ArticulatedHandles>({
    root: null,
    torso: null,
    head: null,
    leftLeg: null,
    rightLeg: null,
    leftArm: null,
    rightArm: null,
  });

  const bind = <K extends keyof ArticulatedHandles>(key: K) => (el: THREE.Group | null) => {
    handles.current[key] = el;
    register(handles.current);
  };

  const s = appearance.scale ?? 1.0;

  return (
    <group
      ref={bind('root')}
      position={initialPosition}
      rotation={[0, initialRotationY, 0]}
      scale={s}
    >
      {/* Legs */}
      <group
        ref={bind('leftLeg')}
        position={[-0.11, seated ? 0.56 : 0.78, seated ? 0.08 : 0]}
        rotation={[seated ? -1.35 : 0, 0, 0]}
      >
        <mesh position={[0, -0.34, 0]} castShadow>
          <capsuleGeometry args={[0.085, 0.52, 4, 7]} />
          <meshStandardMaterial color={appearance.pants} roughness={0.86} />
        </mesh>
        <mesh position={[0, -0.71, 0.04]} castShadow>
          <boxGeometry args={[0.14, 0.14, 0.24]} />
          <meshStandardMaterial color="#252830" roughness={0.78} />
        </mesh>
      </group>
      <group
        ref={bind('rightLeg')}
        position={[0.11, seated ? 0.56 : 0.78, seated ? 0.08 : 0]}
        rotation={[seated ? -1.35 : 0, 0, 0]}
      >
        <mesh position={[0, -0.34, 0]} castShadow>
          <capsuleGeometry args={[0.085, 0.52, 4, 7]} />
          <meshStandardMaterial color={appearance.pants} roughness={0.86} />
        </mesh>
        <mesh position={[0, -0.71, 0.04]} castShadow>
          <boxGeometry args={[0.14, 0.14, 0.24]} />
          <meshStandardMaterial color="#252830" roughness={0.78} />
        </mesh>
      </group>

      {/* Upper Body / Winter Parka */}
      <group ref={bind('torso')} position={[0, seated ? 0.6 : 0.82, 0]}>
        <mesh position={[0, 0.3, 0]} castShadow>
          <capsuleGeometry args={[0.21, 0.34, 5, 9]} />
          <meshStandardMaterial color={appearance.jacket} roughness={0.82} />
        </mesh>

        {/* Optional Scarf */}
        {appearance.scarf && (
          <mesh position={[0, 0.58, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.14, 0.048, 6, 12]} />
            <meshStandardMaterial color={appearance.scarf} roughness={0.9} />
          </mesh>
        )}

        {/* Head + Knit Beanie / Pom-Pom */}
        <group ref={bind('head')} position={[0, 0.72, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.145, 9, 8]} />
            <meshStandardMaterial color="#f2cfb4" roughness={0.76} />
          </mesh>
          {/* Warm Knit Beanie */}
          <mesh position={[0, 0.06, -0.01]} castShadow>
            <sphereGeometry args={[0.155, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
            <meshStandardMaterial color={appearance.hat} roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.22, -0.02]}>
            <sphereGeometry args={[0.045, 6, 6]} />
            <meshStandardMaterial color={appearance.scarf ?? '#f5eee2'} roughness={0.95} />
          </mesh>
        </group>

        {/* Left Arm */}
        <group ref={bind('leftArm')} position={[-0.26, 0.5, 0]}>
          <mesh position={[0, -0.24, 0]} castShadow>
            <capsuleGeometry args={[0.065, 0.38, 4, 7]} />
            <meshStandardMaterial color={appearance.jacket} roughness={0.84} />
          </mesh>
          <mesh position={[0, -0.49, 0]}>
            <sphereGeometry args={[0.06, 6, 6]} />
            <meshStandardMaterial color="#2a2d36" roughness={0.8} />
          </mesh>
        </group>

        {/* Right Arm + Optional Prop (Mug / Skis / Snowboard) */}
        <group
          ref={bind('rightArm')}
          position={[0.26, 0.5, 0]}
          rotation={[
            appearance.prop === 'mug' ? -0.95 : appearance.prop === 'skis' ? -0.55 : 0,
            0,
            appearance.prop === 'board' ? -0.18 : 0,
          ]}
        >
          <mesh position={[0, -0.24, 0]} castShadow>
            <capsuleGeometry args={[0.065, 0.38, 4, 7]} />
            <meshStandardMaterial color={appearance.jacket} roughness={0.84} />
          </mesh>
          <mesh position={[0, -0.49, 0]}>
            <sphereGeometry args={[0.06, 6, 6]} />
            <meshStandardMaterial color="#2a2d36" roughness={0.8} />
          </mesh>

          {appearance.prop === 'mug' && (
            <mesh position={[-0.02, -0.52, 0.08]} rotation={[0.95, 0, 0]}>
              <cylinderGeometry args={[0.055, 0.046, 0.12, 8]} />
              <meshStandardMaterial color="#f5ebd8" roughness={0.45} />
            </mesh>
          )}
          {appearance.prop === 'skis' && (
            <group position={[0.02, -0.05, 0.05]} rotation={[0.92, 0.15, 0.25]}>
              <mesh position={[-0.04, 0, 0]} castShadow>
                <boxGeometry args={[0.075, 1.52, 0.028]} />
                <meshStandardMaterial color="#d85c48" roughness={0.42} />
              </mesh>
              <mesh position={[0.04, 0, 0]} castShadow>
                <boxGeometry args={[0.075, 1.52, 0.028]} />
                <meshStandardMaterial color="#d85c48" roughness={0.42} />
              </mesh>
            </group>
          )}
          {appearance.prop === 'board' && (
            <mesh position={[0.06, -0.28, 0.04]} rotation={[0.22, 0.1, 0.1]} castShadow>
              <boxGeometry args={[0.26, 1.42, 0.032]} />
              <meshStandardMaterial color="#4c8cb8" roughness={0.4} />
            </mesh>
          )}
        </group>
      </group>
    </group>
  );
}

/**
 * Natural, unhurried alpine visitors strolling casually around the finish clearing,
 * warming up near the stone fire pit, visiting the hot-drink supply counter, and resting
 * on the Christmas tree bench. Updates are gated strictly to proximity (< 260m).
 */
export function FinishStrollingCrowd({ frame }: { frame: PlazaFrame }) {
  const strollerHandles = useRef<(ArticulatedHandles | null)[]>([]);
  const restingHandles = useRef<(ArticulatedHandles | null)[]>([]);

  // Precompute smooth closed CatmullRom walking paths in world XZ
  const strollerCurves = useMemo(() => {
    return STROLLERS.map((spec) => {
      const pts = spec.waypoints.map(([lx, lz]) => {
        const [wx, wy, wz] = plazaToWorld(frame, lx, lz);
        return new THREE.Vector3(wx, wy, wz);
      });
      const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
      const length = curve.getLength();
      return { spec, curve, length };
    });
  }, [frame]);

  const restingPositions = useMemo(() => {
    return RESTING_VISITORS.map((r) => ({
      spec: r,
      pos: plazaToWorld(frame, r.lx, r.lz, r.seated ? -0.02 : 0),
    }));
  }, [frame]);

  const posTmp = useMemo(() => new THREE.Vector3(), []);
  const tanTmp = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    if (transitionRuntime.activeScene !== 'ski') return;
    const store = useMontBlancStore.getState();
    const isAerialNear = store.phase === 'aerial' && store.aerialFocusZ < -2200;
    if (!isAerialNear && liveSkier.z > -2260) return;

    const t = clock.elapsedTime;

    // 1. Update strolling skiers walking along natural curved loops
    strollerCurves.forEach(({ spec, curve, length }, idx) => {
      const h = strollerHandles.current[idx];
      if (!h || !h.root) return;

      const u = (spec.phase + (t * spec.speed) / Math.max(1, length)) % 1;
      curve.getPointAt(u, posTmp);
      curve.getTangentAt(u, tanTmp);

      const groundY = getTerrainHeight(posTmp.x, posTmp.z);
      const stride = t * spec.speed * 4.8 + idx * 1.9;
      const bob = Math.abs(Math.sin(stride)) * 0.038;

      h.root.position.set(posTmp.x, groundY + bob, posTmp.z);
      h.root.rotation.y = Math.atan2(tanTmp.x, tanTmp.z);

      const legSwing = Math.sin(stride) * 0.34;
      if (h.leftLeg) h.leftLeg.rotation.x = legSwing;
      if (h.rightLeg) h.rightLeg.rotation.x = -legSwing;
      if (h.leftArm) h.leftArm.rotation.x = -legSwing * 0.65;
      if (h.rightArm && !spec.appearance.prop) {
        h.rightArm.rotation.x = legSwing * 0.65;
      }
      if (h.head) {
        h.head.rotation.y = Math.sin(t * 0.6 + idx * 1.3) * 0.22;
      }
    });

    // 2. Subtle relaxed idle animations for resting / chatting skiers
    restingPositions.forEach(({ spec, pos }, idx) => {
      const h = restingHandles.current[idx];
      if (!h || !h.root) return;

      h.root.position.set(pos[0], pos[1], pos[2]);
      h.root.rotation.y = frame.yaw + spec.facingOffset;

      const ph = t * 1.15 + spec.phase;
      if (h.torso) {
        h.torso.rotation.z = Math.sin(ph * 0.7) * 0.025;
      }
      if (h.head) {
        h.head.rotation.y = Math.sin(ph * 0.55) * 0.26;
        h.head.rotation.x = Math.sin(ph * 0.85) * 0.06;
      }
      if (h.rightArm && spec.appearance.prop === 'mug') {
        h.rightArm.rotation.x = -0.95 + Math.sin(ph * 0.9) * 0.1;
      }
    });
  });

  return (
    <group>
      {strollerCurves.map(({ spec, curve }, idx) => {
        const p = curve.getPointAt(spec.phase);
        const initialPos: [number, number, number] = [p.x, getTerrainHeight(p.x, p.z), p.z];
        return (
          <StylizedVisitor
            key={spec.id}
            appearance={spec.appearance}
            initialPosition={initialPos}
            register={(h) => {
              strollerHandles.current[idx] = h;
            }}
          />
        );
      })}
      {restingPositions.map(({ spec, pos }, idx) => (
        <StylizedVisitor
          key={spec.id}
          appearance={spec.appearance}
          seated={spec.seated}
          initialPosition={pos}
          initialRotationY={frame.yaw + spec.facingOffset}
          register={(h) => {
            restingHandles.current[idx] = h;
          }}
        />
      ))}
    </group>
  );
}
