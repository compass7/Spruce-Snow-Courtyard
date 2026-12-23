import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createCourtyardSnowMaterial, updateSnowLight } from '../../shaders/courtyardSnowShader';
import { transitionRuntime } from '../../store/useAppModeStore';
import { envRuntime, useWorldStore } from '../../store/useWorldStore';
import { soundManager } from '../../audio/SoundManager';
import { bottomBall, getCourtyardHeight, snowmanBase, snowmanScale } from './courtyardHeight';
import { getWoolTexture } from './courtyardTextures';
import { CourtyardLantern } from './CourtyardLantern';
import { join, type XYZ } from './gazeboGeometry';
import { roundedSnow, snowNoise } from './snowGeometry';

const V = THREE.Vector3;
const red = '#ed1731', pine = '#078252', cream = '#fff5dc', coal = '#211b22';
const lantern: XYZ = [1.24, 0.97, 0.35];
const facing = 0.47;

function oval(x: number, y = x, z = x) {
  return new THREE.SphereGeometry(1, 20, 14).scale(x, y, z);
}

// Break up the silhouette of hand-packed snow and the fluffy edges of the hat.
function soften(g: THREE.BufferGeometry, amount: number, frequency: number) {
  const { position, normal } = g.attributes;
  const p = new V(), n = new V();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    n.fromBufferAttribute(normal, i);
    const { x, y, z } = p;
    const grain = snowNoise((x + z * 0.7) * frequency, (y - z * 0.4) * frequency)
      + 0.36 * snowNoise(z * frequency * 3, (x + y) * frequency * 3);
    p.addScaledVector(n, amount * grain);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}

function snowball(radius: number, height: number, face = false) {
  const g = soften(new THREE.SphereGeometry(1, 64, 48).scale(radius, height, radius), 0.011, 4);
  // The powder shader uses U for snow depth. Keep the underside of each ball shaded.
  const { uv, position } = g.attributes;
  const colors = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < uv.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    uv.setX(i, 0.68 + 0.65 * y / height);
    const contact = THREE.MathUtils.smoothstep(Math.abs(y / height), 0.46, 0.78);
    const light = (face ? 1.6 : 1.34) * (1 - 0.38 * contact);
    const blush = face && z > 0 ? Math.exp(-((Math.abs(x) - 0.29) ** 2 + (y + 0.065) ** 2) / 0.006) : 0;
    colors.setXYZ(i, light * (1.12 + 2 * blush), light * (1 - 0.48 * blush), light * (0.94 - 0.46 * blush));
  }
  g.setAttribute('color', colors);
  return g;
}

function seatedSnowball() {
  const { radius, height, centerY } = bottomBall;
  const g = snowball(radius, height).translate(0, centerY, 0);
  const { position, normal, color } = g.attributes;
  const toWorld = new THREE.Matrix4().makeRotationY(facing).scale(new V().setScalar(snowmanScale))
    .setPosition(snowmanBase);
  const p = new V(), n = new V();
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) >= centerY) continue;
    const squash = 1 + 0.052 * (1 - THREE.MathUtils.smoothstep(position.getY(i), 0.07, centerY));
    position.setX(i, position.getX(i) * squash);
    position.setZ(i, position.getZ(i) * squash);
  }
  g.computeVertexNormals();
  // Soften the crease as the packed snow meets the loose powder around its base.
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) >= centerY) continue;
    p.fromBufferAttribute(position, i).applyMatrix4(toWorld);
    const gap = (p.y - getCourtyardHeight(p.x, p.z)) / snowmanScale;
    n.fromBufferAttribute(normal, i);
    n.y += 0.34 * (1 - THREE.MathUtils.smoothstep(gap, -0.02, 0.125));
    n.normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
    const shade = 0.67 + 0.33 * THREE.MathUtils.smoothstep(gap, 0, 0.17);
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
  }
  return g;
}

function santaHat() {
  // Bend the taper around the fold, keeping each ring normal to the centre line.
  const path = new THREE.CatmullRomCurve3([
    new V(0, 0.225, 0), new V(0.024, 0.45, 0), new V(0.18, 0.64, 0),
    new V(0.4, 0.684, 0), new V(0.58, 0.56, 0), new V(0.62, 0.37, 0),
  ]);
  const g = new THREE.CylinderGeometry(0.026, 0.459, 1, 40, 32, true);
  const { position: pos, uv } = g.attributes;
  for (let row = 0; row <= 32; row++) {
    const t = 1 - row / 32;
    const center = path.getPointAt(t), tangent = path.getTangentAt(t);
    for (let j = 0; j <= 40; j++) {
      const i = row * 41 + j;
      uv.setXY(i, j * 12 / 40, 6 * t);
      const fold = 1 + 0.04 * Math.sin(j * Math.PI / 4 + 5 * t) * Math.sin(Math.PI * t);
      const x = pos.getX(i) * fold;
      pos.setXYZ(i, center.x + tangent.y * x, center.y - tangent.x * x, pos.getZ(i) * fold);
    }
  }
  g.computeVertexNormals();
  return { cap: g, tip: path.getPoint(1) };
}

function makeSnowman() {
  // Bake the small parts into one mesh per fabric or finish.
  const parts = new Map<string, THREE.BufferGeometry[]>();
  function add(color: string, geo: THREE.BufferGeometry) {
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color)!.push(geo);
  }
  const head = (g: THREE.BufferGeometry) => g.rotateX(-0.21).rotateZ(-0.09).translate(0, 2, 0.015);
  const snow = join([
    seatedSnowball(),
    snowball(0.565, 0.535).translate(0, 1.265, 0),
    head(snowball(0.485, 0.456, true)),
  ]);

  // Place the smile along the curved face, with the carrot pointing slightly up.
  const faceZ = (x: number, y: number) => 0.485 * Math.sqrt(1 - (x / 0.485) ** 2 - (y / 0.456) ** 2);
  for (const side of [-1, 1]) {
    const x = side * 0.168;
    add(coal, head(oval(0.056, 0.066, 0.049).translate(x, 0.042, faceZ(x, 0.042))));
    add(cream, head(oval(0.015).translate(x - 0.012, 0.065, 0.496)));
  }
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.072, y = -0.203 + 0.009 * i * i;
    add(coal, head(oval(0.026).translate(x, y, faceZ(x, y))));
  }
  const carrot = new THREE.LatheGeometry([
    [0, 0], [0.077, 0], [0.088, 0.042], [0.081, 0.075], [0.075, 0.08], [0.078, 0.086],
    [0.062, 0.165], [0.054, 0.172], [0.058, 0.179], [0.024, 0.303], [0.012, 0.334], [0, 0.34],
  ].map(([r, h]) => new THREE.Vector2(r, h)), 24);
  add('#ff7514', head(carrot.rotateX(1.48).rotateY(0.15).translate(0, -0.052, 0.449)));
  for (const [y, z] of [[1.38, 0.55], [1.15, 0.55], [0.88, 0.58]]) {
    add(coal, oval(0.065, 0.064, 0.049).translate(0, y, z));
  }

  const { cap, tip } = santaHat();
  add(red, head(cap));
  add(cream, head(soften(new THREE.TorusGeometry(0.41, 0.098, 16, 64).rotateX(Math.PI / 2),
    0.012, 16).translate(0, 0.236, 0)));
  add(cream, head(soften(oval(0.142), 0.016, 15).translate(tip.x, tip.y, tip.z)));
  for (const side of [-1, 1]) {
    add(pine, head(oval(0.054, 0.117, 0.033).rotateZ(-side * 0.81)
      .translate(-0.225 + side * 0.069, 0.292, 0.456 + side * 0.026)));
  }
  for (const [x, y] of [[-0.255, 0.218], [-0.184, 0.213], [-0.22, 0.273]]) {
    add(red, head(oval(0.045).translate(x, y, 0.47)));
  }

  // Two striped scarf ends follow the bulge of the chest and lower snowball.
  for (const [end, offset] of [[0.84, -0.18], [1.065, -0.414]]) {
    function drape(p: THREE.Vector3) {
      const angle = (p.x + offset + (p.y - 1.35) * 0.13) / 0.55;
      const radius = p.z + 0.592 + 0.56 * Math.max(0, 1.06 - p.y) - 0.55 * Math.max(0, p.y - 1.37);
      p.set(radius * Math.sin(angle), p.y, radius * Math.cos(angle));
    }
    const bands: [number, number, string][] = [
      [end, 0.082, pine], [end + 0.08, 0.04, cream], [end + 0.118, 0.073, red],
      [end + 0.19, 0.04, cream], [end + 0.228, 1.45 - end, pine],
    ];
    for (const [bottom, length, color] of bands) {
      const piece = roundedSnow(new V(0.102, length / 2, 0.037), [6, 12, 4], 0.015, (p) => {
        p.y += bottom + length / 2;
        drape(p);
      });
      const { position, uv } = piece.attributes;
      for (let i = 0; i < position.count; i++) {
        uv.setXY(i, Math.atan2(position.getX(i), position.getZ(i)) * 2.7, position.getY(i) * 5);
      }
      add(color, piece);
    }
    for (let i = -3; i <= 3; i++) {
      const p = new V(i * 0.029, end - 0.031, 0);
      drape(p);
      add(pine, new THREE.CapsuleGeometry(0.013, 0.058, 3, 6)
        .rotateX(end < 1 ? -0.38 : 0).translate(p.x, p.y, p.z));
    }
  }
  const collar = new THREE.TorusGeometry(0.395, 0.132, 18, 52);
  const { uv } = collar.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 15, uv.getY(i) * 4);
  add(pine, collar.rotateX(Math.PI / 2).rotateZ(0.068).translate(0, 1.665, 0));
  add(cream, new THREE.TorusGeometry(0.517, 0.014, 8, 52).rotateX(Math.PI / 2)
    .rotateZ(0.068).translate(0, 1.699, 0));

  function twig(points: XYZ[], radius: number) {
    const path = new THREE.CatmullRomCurve3(points.map((p) => new V(...p)));
    add('#613622', new THREE.TubeGeometry(path, 12, radius, 8));
    if (points.length === 2) add('#613622', oval(radius).translate(...points[1]));
  }
  twig([[-0.44, 1.33, 0], [-0.78, 1.51, 0.09], [-1.03, 1.91, 0.17]], 0.046);
  twig([[-0.815, 1.55, 0.1], [-1.01, 1.635, 0.045]], 0.023);
  twig([[0.44, 1.34, 0], [0.82, 1.51, 0.12], [1.195, 1.62, 0.35]], 0.047);
  twig([[0.81, 1.51, 0.12], [0.91, 1.694, 0.115]], 0.024);
  for (const [x, y, z, angle] of [[-1.02, 1.89, 0.17, 0.45], [1.1, 1.6, 0.33, -1.35]]) {
    const wrist = (g: THREE.BufferGeometry) => g.rotateZ(angle).translate(x, y, z);
    const glove = oval(0.145, 0.21, 0.11).translate(0, 0.164, 0);
    const uv = glove.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 3);
    add(red, wrist(glove));
    add(red, wrist(oval(0.074, 0.118, 0.072).rotateZ(-0.58).translate(0.125, 0.12, 0.031)));
    add(cream, wrist(soften(oval(0.155, 0.069, 0.132), 0.008, 16)));
    for (let i = 0; i < 3; i++) {
      add(cream, wrist(oval(0.009, 0.076, 0.008).rotateZ(i * Math.PI / 3).translate(0, 0.164, 0.108)));
    }
  }

  const details = Array.from(parts, ([color, pieces]) => ({
    color,
    geometry: join(pieces),
    wool: color === red || color === pine ? getWoolTexture() : null,
  }));
  return { snow, details };
}

export function ChristmasSnowman() {
  const model = useMemo(makeSnowman, []);
  const lit = useWorldStore((s) => s.cabinLit);
  const lanternLit = useWorldStore((s) => s.snowmanLanternLit);
  const toggleLantern = useWorldStore((s) => s.toggleSnowmanLantern);
  const snow = useMemo(() => {
    const packed = createCourtyardSnowMaterial('roof');
    packed.material.vertexColors = true;
    return packed;
  }, []);
  const flame = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(4.4, 3.0, 1.2),
        toneMapped: false,
      }),
    [],
  );
  useFrame(({ clock }) => {
    if (transitionRuntime.activeScene !== 'showcase') return;
    const t = clock.elapsedTime;
    const night = envRuntime.dayNight.nightFactor;
    updateSnowLight(snow.uniforms, t, lit);
    snow.material.emissive.setRGB(0.026, 0.028, 0.035).multiplyScalar(night);
    if (lanternLit) {
      const flicker = 0.96 + 0.04 * Math.sin(t * 4.7) * Math.cos(t * 2.9);
      const glow = (0.42 + night * 0.88) * flicker;
      flame.color.setRGB(4.4 * glow, 3.0 * glow, 1.2 * glow);
    } else {
      flame.color.setRGB(0.05, 0.04, 0.04);
    }
  });
  return (
    <group
      position={snowmanBase}
      rotation-y={facing}
      scale={snowmanScale}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 5) return;
        toggleLantern();
        soundManager.playClick();
      }}
      onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = 'auto'; }}
    >
      <mesh geometry={model.snow} material={snow.material} castShadow receiveShadow />
      {model.details.map(({ color, geometry, wool }) => (
        <mesh key={color} geometry={geometry} castShadow receiveShadow>
          <meshStandardMaterial
            color={color} emissive={color} emissiveIntensity={wool ? 0.38 : 0.34}
            map={wool} emissiveMap={wool} bumpMap={wool} bumpScale={0.003} roughness={0.87}
          />
        </mesh>
      ))}
      <group position={lantern}>
        <CourtyardLantern flame={flame} />
        <pointLight color="#ffbd6d" intensity={lanternLit ? 1.95 * snowmanScale ** 2 : 0}
          position={[0, 0.21, 0]} distance={3.8 * snowmanScale} />
      </group>
    </group>
  );
}
