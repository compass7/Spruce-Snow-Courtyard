import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { snowNoise } from './snowGeometry';

const V = THREE.Vector3;
const radius = 0.19;

// Shared by every wreath on the front gate.
let parts: ReturnType<typeof build> | null = null;

function merge(list: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(list);
  for (const g of list) g.dispose();
  return merged;
}

function build() {
  // A bushy fir ring: push the surface in and out, and mottle the needles.
  const ring = new THREE.TorusGeometry(radius, 0.068, 18, 72);
  const { position, normal } = ring.attributes;
  const colors = new Float32Array(position.count * 3);
  const p = new V(), n = new V();
  const dark = new THREE.Color('#0f3a22'), light = new THREE.Color('#2f7040'), c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    n.fromBufferAttribute(normal, i);
    const a = Math.atan2(p.y, p.x);
    const ca = Math.cos(a), sa = Math.sin(a);
    const tuft = snowNoise(ca * 2.6 + n.z * 1.3, sa * 2.6 + n.z * 0.7);
    const needles = snowNoise(ca * 11 + n.z * 3.1, sa * 11 - n.z * 2.3);
    p.addScaledVector(n, 0.019 * tuft + 0.011 * needles);
    position.setXYZ(i, p.x, p.y, p.z);
    c.copy(dark).lerp(light, THREE.MathUtils.clamp(0.5 + 0.45 * needles + 0.25 * tuft, 0, 1));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  ring.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  ring.computeVertexNormals();

  // Clusters of holly berries around the ring.
  const berries: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) {
    const a = Math.PI * 0.5 + (k / 7) * Math.PI * 2 + 0.35;
    for (let j = 0; j < 3; j++) {
      const b = a + (j - 1) * 0.11;
      const r = radius + (j === 1 ? 0.035 : -0.02);
      berries.push(new THREE.SphereGeometry(0.021, 10, 8).translate(Math.cos(b) * r, Math.sin(b) * r, 0.058));
    }
  }

  // Ribbon bow at the bottom of the wreath.
  const bow: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    bow.push(new THREE.SphereGeometry(1, 14, 10).scale(0.075, 0.045, 0.024).rotateZ(s * 0.38)
      .translate(s * 0.065, -radius + 0.012, 0.078));
    bow.push(new THREE.BoxGeometry(0.038, 0.15, 0.01).rotateZ(s * 0.22)
      .translate(s * 0.036, -radius - 0.085, 0.074));
  }
  bow.push(new THREE.SphereGeometry(0.032, 12, 10).scale(1, 1, 0.8).translate(0, -radius + 0.01, 0.086));

  // A cap of fresh snow resting on the upper arc.
  const arc = Math.PI * 0.72;
  const cap = new THREE.TorusGeometry(radius, 0.04, 8, 40, arc)
    .rotateZ(Math.PI / 2 - arc / 2)
    .scale(1, 1, 1.15)
    .translate(0, 0.036, 0.008);

  return {
    ring,
    berries: merge(berries),
    bow: merge(bow),
    cap,
    fir: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }),
    berry: new THREE.MeshStandardMaterial({ color: '#c8102e', roughness: 0.32 }),
    ribbon: new THREE.MeshStandardMaterial({ color: '#b3122a', roughness: 0.48, emissive: '#3a0508' }),
    snow: new THREE.MeshStandardMaterial({ color: '#f3f7ff', roughness: 0.92 }),
  };
}

export function GateWreath(props: { position: [number, number, number]; rotationY?: number }) {
  parts ??= build();
  const { ring, berries, bow, cap, fir, berry, ribbon, snow } = parts;
  return (
    <group position={props.position} rotation-y={props.rotationY ?? 0}>
      <mesh geometry={ring} material={fir} castShadow receiveShadow />
      <mesh geometry={berries} material={berry} />
      <mesh geometry={bow} material={ribbon} castShadow />
      <mesh geometry={cap} material={snow} receiveShadow />
    </group>
  );
}
