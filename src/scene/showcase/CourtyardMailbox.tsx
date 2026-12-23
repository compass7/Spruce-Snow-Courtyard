import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { transitionRuntime } from '../../store/useAppModeStore';
import { requestShadowUpdate } from '../../store/useWorldStore';
import { soundManager } from '../../audio/SoundManager';
import { fenceZ, getCourtyardHeight } from './courtyardHeight';
import { Timber } from './gazeboGeometry';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roundedSnow, snowNoise } from './snowGeometry';

function mergeParts(parts: THREE.BufferGeometry[]) {
  const normalized = parts.map((g) => {
    if (!g.index) return g;
    const nonIdx = g.toNonIndexed();
    g.dispose();
    return nonIdx;
  });
  const merged = mergeGeometries(normalized);
  for (const g of normalized) g.dispose();
  return merged;
}

const MAILBOX_X = 4.25;
const MAILBOX_Z = fenceZ + 0.62;
const MAILBOX_YAW = -0.34;
const HALF_W = 0.175;
const WALL_H = 0.24;
const DEPTH = 0.52;
const BASE_Y = 0.94;

function archProfile(halfW: number, wallH: number) {
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(halfW, 0);
  shape.lineTo(halfW, wallH);
  shape.absarc(0, wallH, halfW, 0, Math.PI, false);
  shape.closePath();
  return shape;
}

function archRing(outerW: number, wallH: number, thickness: number, depth: number) {
  const outer = archProfile(outerW, wallH);
  const inner = archProfile(outerW - thickness, wallH - thickness * 0.15);
  outer.holes.push(inner);
  return new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 28,
  });
}

function starBadge(outerR: number, innerR: number, depth: number) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? innerR : outerR;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.002,
    bevelSegments: 1,
  });
}

function buildMailboxGeometry() {
  // Sculpted cedar post with stepped base plinth, top collar, and mounting shelf.
  const post = new Timber();
  post.board([0.145, 1.18, 0.145], [0, 0.34, 0]);
  post.board([0.23, 0.12, 0.23], [0, 0.03, 0], [0, 0, 0], 0.74);
  post.board([0.19, 0.06, 0.19], [0, 0.115, 0], [0, 0, 0], 0.86);
  post.board([0.21, 0.055, 0.21], [0, BASE_Y - 0.085, 0], [0, 0, 0], 0.85);
  post.board([0.32, 0.052, 0.52], [0, BASE_Y - 0.026, 0], [0, 0, 0], 0.94);

  // Curved wrought-iron scroll brackets under the front and back of the shelf.
  const ironParts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, BASE_Y - 0.34, s * 0.072),
      new THREE.Vector3(0, BASE_Y - 0.21, s * 0.14),
      new THREE.Vector3(0, BASE_Y - 0.11, s * 0.165),
      new THREE.Vector3(0, BASE_Y - 0.05, s * 0.22),
    ]);
    ironParts.push(new THREE.TubeGeometry(curve, 18, 0.013, 8, false));
    const curl = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, BASE_Y - 0.23, s * 0.125),
      new THREE.Vector3(0, BASE_Y - 0.17, s * 0.195),
      new THREE.Vector3(0, BASE_Y - 0.12, s * 0.175),
      new THREE.Vector3(0, BASE_Y - 0.145, s * 0.125),
    ]);
    ironParts.push(new THREE.TubeGeometry(curl, 14, 0.009, 6, false));
  }

  // Classic arched-top Nordic festive red mailbox body.
  const body = new THREE.ExtrudeGeometry(archProfile(HALF_W, WALL_H), {
    depth: DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.009,
    bevelSegments: 3,
    curveSegments: 28,
  });
  body.translate(0, BASE_Y, -DEPTH / 2);

  // Decorative brass trim ribs framing the front and back arch rims + side molding.
  const brassParts: THREE.BufferGeometry[] = [
    archRing(HALF_W + 0.012, WALL_H, 0.018, 0.016).translate(0, BASE_Y, -DEPTH / 2 - 0.012),
    archRing(HALF_W + 0.012, WALL_H, 0.018, 0.016).translate(0, BASE_Y, DEPTH / 2 - 0.004),
  ];
  for (const s of [-1, 1]) {
    brassParts.push(new THREE.BoxGeometry(0.014, 0.018, DEPTH + 0.01).translate(s * (HALF_W + 0.008), BASE_Y + 0.032, 0));
    brassParts.push(new THREE.BoxGeometry(0.012, 0.014, DEPTH + 0.01).translate(s * (HALF_W + 0.008), BASE_Y + WALL_H, 0));
  }

  // Front hinged door (pivot sits at local y = 0 so it tilts forward cleanly).
  const door = new THREE.ExtrudeGeometry(archProfile(HALF_W + 0.006, WALL_H), {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 28,
  });

  // Brass accents mounted on the door: inner arch trim, mail slot bar, handle, and star badge.
  const doorBrass = mergeParts([
    archRing(HALF_W - 0.012, WALL_H - 0.006, 0.012, 0.008).translate(0, 0.012, 0.024),
    new THREE.BoxGeometry(0.16, 0.032, 0.01).translate(0, WALL_H + 0.008, 0.028),
    new THREE.CylinderGeometry(0.013, 0.015, 0.022, 12).rotateX(Math.PI / 2).translate(0, WALL_H + 0.088, 0.034),
    new THREE.TorusGeometry(0.022, 0.006, 8, 18).translate(0, WALL_H + 0.068, 0.044),
    starBadge(0.038, 0.016, 0.008).translate(0, 0.115, 0.026),
  ]);

  // Mini festive holly leaves & red berries tucked on the upper-left corner of the door.
  const hollyLeaves = mergeParts([
    new THREE.SphereGeometry(1, 10, 8).scale(0.042, 0.018, 0.01).rotateZ(0.55).translate(-0.085, WALL_H + 0.082, 0.034),
    new THREE.SphereGeometry(1, 10, 8).scale(0.042, 0.018, 0.01).rotateZ(-0.35).translate(-0.042, WALL_H + 0.108, 0.034),
    new THREE.SphereGeometry(1, 10, 8).scale(0.038, 0.017, 0.01).rotateZ(1.15).translate(-0.105, WALL_H + 0.045, 0.034),
  ]);
  const hollyBerries = mergeParts([
    new THREE.SphereGeometry(0.013, 10, 8).translate(-0.072, WALL_H + 0.078, 0.043),
    new THREE.SphereGeometry(0.012, 10, 8).translate(-0.055, WALL_H + 0.086, 0.043),
    new THREE.SphereGeometry(0.012, 10, 8).translate(-0.066, WALL_H + 0.063, 0.043),
  ]);

  // Recessed dark opening revealed when the door tilts open.
  const recess = new THREE.ExtrudeGeometry(archProfile(HALF_W - 0.022, WALL_H - 0.018), {
    depth: 0.045,
    bevelEnabled: false,
    curveSegments: 22,
  });
  recess.translate(0, BASE_Y + 0.014, DEPTH / 2 - 0.028);

  // Soft, plush snow blanket draped over the curved roof of the mailbox.
  const snowH = 0.105;
  const half = new THREE.Vector3(HALF_W + 0.038, snowH / 2, DEPTH / 2 + 0.04);
  const snow = roundedSnow(half, [18, 6, 22], snowH * 0.43, (p) => {
    const u = THREE.MathUtils.clamp(p.x / (HALF_W + 0.025), -1, 1);
    const v = p.z / half.z;
    const t = p.y / snowH + 0.5;
    const archY = Math.sqrt(Math.max(0, 1 - u * u)) * HALF_W;
    const puff = snowNoise(p.x * 4.8 + 12.4, p.z * 4.2 - 3.1);
    const fine = snowNoise(p.x * 12.0 - 2.2, p.z * 10.5 + 7.4);
    const edge = u * u;
    p.y = BASE_Y + WALL_H + archY + (p.y + snowH * 0.36) * (0.96 - 0.24 * edge)
      + snowH * (0.14 * puff + 0.045 * fine) * t;
    p.x *= 1 + 0.04 * puff;
    p.z *= 1 + 0.03 * puff - 0.05 * v * v * t;
  });

  return {
    post: post.finish(),
    iron: mergeParts(ironParts),
    body,
    brass: mergeParts(brassParts),
    door,
    doorBrass,
    hollyLeaves,
    hollyBerries,
    recess,
    snow,
  };
}

interface CourtyardMailboxProps {
  cedar: THREE.Material;
  snow: THREE.Material;
  metal: THREE.Material;
}

export function CourtyardMailbox({ cedar, snow, metal }: CourtyardMailboxProps) {
  const [open, setOpen] = useState(false);
  const doorRef = useRef<THREE.Group>(null);
  const flagRef = useRef<THREE.Group>(null);
  const anim = useRef(0);

  const geo = useMemo(buildMailboxGeometry, []);
  const position = useMemo<[number, number, number]>(
    () => [MAILBOX_X, getCourtyardHeight(MAILBOX_X, MAILBOX_Z), MAILBOX_Z],
    [],
  );

  const redPaint = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#d9232e',
        roughness: 0.3,
        metalness: 0.2,
        emissive: '#580c10',
        emissiveIntensity: 0.48,
      }),
    [],
  );

  const brassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#f2c86b',
        roughness: 0.24,
        metalness: 0.82,
        emissive: '#7a5112',
        emissiveIntensity: 0.26,
      }),
    [],
  );

  const hollyMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1b6b3a',
        roughness: 0.65,
        emissive: '#082412',
        emissiveIntensity: 0.25,
      }),
    [],
  );

  const berryMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ff2438',
        roughness: 0.25,
        emissive: '#6e0812',
        emissiveIntensity: 0.45,
      }),
    [],
  );

  useFrame((_, dt) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    const target = open ? 1 : 0;
    const diff = target - anim.current;
    if (Math.abs(diff) > 0.0005) {
      anim.current += THREE.MathUtils.clamp(diff, -dt * 3.5, dt * 3.5);
      requestShadowUpdate(2);
    } else {
      anim.current = target;
    }
    const s = THREE.MathUtils.smoothstep(anim.current, 0, 1);
    if (doorRef.current) doorRef.current.rotation.x = s * 0.95;
    if (flagRef.current) flagRef.current.rotation.x = (1 - s) * -Math.PI * 0.46;
  });

  return (
    <group
      position={position}
      rotation-y={MAILBOX_YAW}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 5) return;
        setOpen((v) => !v);
        soundManager.playClick();
      }}
      onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = 'auto'; }}
    >
      <mesh geometry={geo.post} material={cedar} castShadow receiveShadow />
      <mesh geometry={geo.iron} material={metal} castShadow />
      <mesh geometry={geo.body} material={redPaint} castShadow receiveShadow />
      <mesh geometry={geo.brass} material={brassMat} castShadow />
      <mesh geometry={geo.recess} material={metal} />
      <mesh geometry={geo.snow} material={snow} castShadow receiveShadow />

      {/* Festive cream letter with a red wax seal tucked inside */}
      <group position={[0, BASE_Y + 0.095, DEPTH / 2 - 0.04]} rotation={[0.14, 0.08, 0.06]}>
        <mesh>
          <boxGeometry args={[0.2, 0.13, 0.015]} />
          <meshStandardMaterial color="#fff6e3" roughness={0.82} emissive="#4a3c24" emissiveIntensity={0.18} />
        </mesh>
        <mesh position={[0, 0, 0.01]}>
          <cylinderGeometry args={[0.022, 0.022, 0.007, 14]} />
          <meshStandardMaterial color="#d9232e" roughness={0.3} />
        </mesh>
      </group>

      {/* Hinged front flap with brass trim, star badge, pull ring & holly sprig */}
      <group ref={doorRef} position={[0, BASE_Y, DEPTH / 2 + 0.005]}>
        <mesh geometry={geo.door} material={redPaint} castShadow receiveShadow />
        <mesh geometry={geo.doorBrass} material={brassMat} castShadow />
        <mesh geometry={geo.hollyLeaves} material={hollyMat} castShadow />
        <mesh geometry={geo.hollyBerries} material={berryMat} />
      </group>

      {/* Side mail flag on the path-facing side (-X) */}
      <group ref={flagRef} position={[-(HALF_W + 0.016), BASE_Y + 0.16, 0.08]}>
        <mesh rotation={[0, 0, Math.PI / 2]} material={brassMat}>
          <cylinderGeometry args={[0.018, 0.018, 0.018, 12]} />
        </mesh>
        <mesh position={[-0.009, 0.105, 0]} material={brassMat} castShadow>
          <boxGeometry args={[0.011, 0.21, 0.022]} />
        </mesh>
        <mesh position={[-0.009, 0.185, -0.048]} material={redPaint} castShadow>
          <boxGeometry args={[0.013, 0.064, 0.088]} />
        </mesh>
        <mesh position={[-0.009, 0.218, 0]} material={brassMat}>
          <sphereGeometry args={[0.015, 10, 8]} />
        </mesh>
      </group>
    </group>
  );
}
