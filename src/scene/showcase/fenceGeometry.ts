import * as THREE from 'three';
import { createSeededRandom, smoothstep } from '../../utils/math';
import {
  fenceZ,
  gatePostX,
  getCourtyardHeight,
  gazeboCenter,
  pergolaCenter,
  postX,
  postZ,
  rightFenceX,
  rearGateZ,
} from './courtyardHeight';
import { postSnow, roundedSnow, snowNoise } from './snowGeometry';
import { deckY, join, Timber, type XYZ } from './gazeboGeometry';

type Corner = [x: number, z: number];
type Post = { x: number; z: number; railY: number; width: number };

// The perimeter meets the outer columns of the pergola.
const frontZ = pergolaCenter.z + postZ;
const backZ = pergolaCenter.z - postZ;

// Bow out beyond the chalets, then return to the two sides of the rear gate.
const runs: Corner[][] = [
  [
    [-gatePostX, fenceZ],
    [-16.75, fenceZ],
    [-17.7, 4.3],
    [-19.25, -2.4],
    [-22.15, -9.15],
    [-23.95, -15.15],
    [-26.1, -20.35],
    [-26.65, -25.45],
    [-24.2, -29.65],
    [-17.25, -31.7],
    [-9.6, rearGateZ],
    [-gatePostX, rearGateZ],
  ],
  [
    [gatePostX, fenceZ],
    [19.1, fenceZ],
    [rightFenceX, 4.75],
    [rightFenceX, frontZ],
  ],
  [
    [rightFenceX, backZ],
    [rightFenceX, -9.35],
    [22.85, -15.1],
    [23.4, -21.0],
    [24.45, -25.35],
    [21.3, -29.55],
    [14.75, -31.85],
    [8.9, rearGateZ],
    [gatePostX, rearGateZ],
  ],
];

// Reserve room for the lowest boughs and the offset between intermediate posts.
export function forestXOutsideFence(x: number, z: number, radius: number) {
  const side = Math.sign(x);
  const clearance = 2 * radius + 1.1;
  let distance = Math.abs(x);
  for (const run of runs) {
    if (Math.sign(run[0][0]) !== side) continue;
    for (let i = 1; i < run.length; i++) {
      const [ax, az] = run[i - 1];
      const [bx, bz] = run[i];
      if (z < Math.min(az, bz) - clearance || z > Math.max(az, bz) + clearance) continue;
      distance = Math.max(distance, Math.max(Math.abs(ax), Math.abs(bx)) + clearance);
    }
  }
  return side * distance;
}

// Each rail collects a continuous drift. Vary the crown and the hanging
// fringe independently and compress the snow under each lantern foot.
function railSnow(length: number, h: number, seed: number, near: boolean, lampX?: number) {
  const half = new THREE.Vector3(length / 2, h / 2, Math.max(0.11, h * 0.645));
  const n = Math.ceil(length * (near ? 37 : 8));
  return roundedSnow(half, [n, near ? 7 : 4, near ? 12 : 6], h * 0.41, (p) => {
    const x = p.x, t = p.y / h + 0.5, v = p.z / half.z;
    const lobe = snowNoise(x * 0.84 + seed, 0.16 * v);
    const puff = snowNoise(3.37 * x, seed + 0.32 * v);
    const chip = snowNoise(10.8 * x + seed, v * 1.22 + t * 0.65);
    const edge = v * v;
    const flat = lampX === undefined ? 0 : smoothstep(0.23, 0.081, Math.abs(x - lampX));
    const loose = smoothstep(-0.63, 0.54, lobe + 0.19 * puff);
    const crown = 0.108 + 0.19 * lobe + (0.038 + 0.084 * loose) * puff - 0.21 * edge;
    const fringe = (0.095 + loose * (0.086 * puff + 0.054 * chip)) * edge;
    p.y += h * ((crown * t - fringe) * (1 - flat) - flat * (0.12 + edge * 0.135) * t);
    p.z *= 1 + 0.11 * lobe + 0.061 * puff + 0.04 * chip * loose - 0.12 * t * t;
  });
}

export function buildFence() {
  const wood: THREE.BufferGeometry[] = [];
  const snow: THREE.BufferGeometry[] = [];
  const posts = new Timber();
  const lamps: XYZ[] = [];
  const rearLamps: XYZ[] = [];
  const random = createSeededRandom(241226);

  function post(x: number, z: number, gate: boolean): Post {
    if (x === rightFenceX && (z === frontZ || z === backZ)) {
      return { x, z, railY: pergolaCenter.y + 1.045, width: 0.33 };
    }
    const ground = getCourtyardHeight(x, z);
    const width = gate ? 0.24 : 0.19;
    const railY = ground + (gate ? 1.04 : 0.91 + random() * 0.08);
    const top = railY + (gate ? 0.34 : 0.19 + random() * 0.1);
    const bottom = ground - 0.26;
    posts.board([width, top - bottom, width], [x, (top + bottom) * 0.5, z]);
    if (gate && z === rearGateZ) {
      rearLamps.push([x, top, z]);
      return { x, z, railY, width };
    }
    const cap = postSnow(width, width * (gate ? 0.71 : 0.78), x + z, z > 6);
    snow.push(cap.translate(x, top, z));
    return { x, z, railY, width };
  }

  function span(a: Post, b: Post, lampDistance?: number) {
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const run = Math.hypot(dx, dz);
    const yaw = -Math.atan2(dz, dx);
    const slope = (b.railY - a.railY) / run;
    const y = (u: number) => a.railY + u * slope;
    const start = a.width * 0.4,
      end = run - b.width * 0.4;
    const angle = Math.atan(slope);
    const length = (end - start) / Math.cos(angle);
    const mid = (start + end) * 0.5;
    const section = new Timber();
    const rise = 0.83;
    section.board([length, 0.14, 0.15], [mid, y(mid), 0], [0, 0, angle], 1.06);
    section.board([length, 0.12, 0.13], [mid, y(mid) - rise, 0], [0, 0, angle], 0.87);
    const n = Math.max(2, Math.round((end - start) / 0.61));
    const lean = Math.min(0.54, (end - start) * 0.32);
    for (let i = 0; i < n; i++) {
      const u = start + 0.11 + ((end - start - 0.22 - lean) * i) / (n - 1);
      const h = rise - lean * slope;
      section.board(
        [0.155, Math.hypot(lean, h), 0.073],
        [u + lean * 0.5, y(u) - h * 0.5, 0],
        [0, 0, Math.atan2(lean, h)],
      );
    }
    wood.push(section.finish().rotateY(yaw).translate(a.x, 0, a.z));

    const lampX = lampDistance === undefined ? undefined : (lampDistance - mid) / Math.cos(angle);
    const near = Math.min(a.z, b.z) > 6 && Math.abs(a.x) < 12;
    const thickness = near ? 0.146 : 0.19;
    const bed = 0.055;
    const cap = railSnow(length, thickness, a.x + a.z, near, lampX);
    snow.push(
      cap
        .rotateZ(angle)
        .translate(mid, y(mid) + bed + thickness * 0.5, 0)
        .rotateY(yaw)
        .translate(a.x, 0, a.z),
    );
    if (lampDistance !== undefined) {
      lamps.push([
        a.x + (dx * lampDistance) / run,
        y(lampDistance) + bed + thickness * 0.84,
        a.z + (dz * lampDistance) / run,
      ]);
    }
  }

  function runFence(corners: Corner[]) {
    const [x, z] = corners[0];
    let last = post(x, z, Math.abs(x) === gatePostX);
    for (const [toX, toZ] of corners.slice(1)) {
      const from = last;
      const length = Math.hypot(toX - from.x, toZ - from.z);
      const count = Math.max(1, Math.round(length / 3.2));
      const front = from.z === fenceZ && toZ === fenceZ;
      const alongsidePergola = from.x === rightFenceX && toX === rightFenceX;
      for (let i = 1; i <= count; i++) {
        // Only stagger intermediate posts. The gate, corners and pergola joints stay fixed.
        const t = i === count ? 1 : i / count + (random() - 0.5) * 0.48 / length;
        const drift = i === count ? 0 : (random() - 0.5) * (front ? 0.24 : 0.52);
        const next = post(
          alongsidePergola ? rightFenceX : THREE.MathUtils.lerp(from.x, toX, t) + (front ? 0 : drift),
          THREE.MathUtils.lerp(from.z, toZ, t) + (front ? drift : 0),
          i === count && toZ === rearGateZ && Math.abs(toX) === gatePostX,
        );
        const lamp =
          front && i === 1 ? (x < 0 ? 0.56 : 0.8) : front && x > 0 && i === 2 ? 1.86 : undefined;
        span(last, next, lamp);
        last = next;
      }
    }
  }

  runs.forEach(runFence);

  // Bridge the gap directly between the existing columns, leaving the pergola entry open.
  for (const side of [-1, 1]) {
    span(
      {
        x: gazeboCenter.x + postX,
        z: gazeboCenter.z + side * postZ,
        railY: gazeboCenter.y + deckY + 0.99,
        width: 0.247,
      },
      {
        x: pergolaCenter.x - postX,
        z: pergolaCenter.z + side * postZ,
        railY: pergolaCenter.y + 1.045,
        width: 0.33,
      },
    );
  }

  wood.push(posts.finish());
  return { wood: join(wood), snow: join(snow), lamps: [...lamps, ...rearLamps] };
}

// Local +X runs from the hinge to the latch. Leave a small gap at the centre.
export function buildGateLeaf(hingeX: number) {
  const leafWidth = hingeX - 0.025;
  const frame = new Timber();
  const mid = leafWidth / 2;
  for (const y of [0.22, 1.04]) frame.board([leafWidth, 0.14, 0.14], [mid, y, 0]);
  for (const x of [0.078, leafWidth - 0.078]) frame.board([0.15, 0.74, 0.13], [x, 0.63, 0]);
  for (const s of [-1, 1]) {
    frame.brace([0.11, 0.63 - s * 0.36, s * 0.045], [leafWidth - 0.11, 0.63 + s * 0.36, s * 0.045], 0.095);
  }
  const snow = railSnow(leafWidth, 0.18, 33, true).translate(mid, 1.18, 0);
  return { hingeX, leafWidth, wood: frame.finish(), snow };
}
