import * as THREE from 'three';
import { createSeededRandom, smoothstep } from '../../utils/math';
import {
  fenceZ,
  frontFenceLeftX,
  frontFenceRightX,
  frontGateGround,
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

// The front entrance gets taller portal posts carrying an arched, lit header.
const portalPost = 0.28;
const archSpan = gatePostX + 0.34;
const archTop = (x: number) =>
  frontGateGround + 2.06 + 0.52 * Math.cos((Math.PI / 2) * (x / archSpan));

export interface GateLeaf {
  hingeX: number;
  leafWidth: number;
  wood: THREE.BufferGeometry;
  snow: THREE.BufferGeometry;
  iron?: THREE.BufferGeometry;
  hinges: number[];
  latchY: number;
  height: number;
  wreath?: XYZ;
}

// The perimeter meets the outer columns of the pergola.
const frontZ = pergolaCenter.z + postZ;
const backZ = pergolaCenter.z - postZ;

// Bow out beyond the chalets, then return to the two sides of the rear gate.
const runs: Corner[][] = [
  [
    [-gatePostX, fenceZ],
    [frontFenceLeftX, fenceZ],
    [-17.7, 4.3],
    [-19.25, -2.4],
    [-22.15, -9.15],
    [-23.95, -15.8],
    [-26.1, -22.35],
    [-26.65, -28.05],
    [-24.2, -32.65],
    [-17.25, -34.7],
    [-9.6, rearGateZ],
    [-gatePostX, rearGateZ],
  ],
  [
    [gatePostX, fenceZ],
    [frontFenceRightX, fenceZ],
    [rightFenceX, 4.75],
    [rightFenceX, frontZ],
  ],
  [
    [rightFenceX, backZ],
    [rightFenceX, -9.35],
    [22.85, -15.1],
    [23.4, -22.0],
    [24.45, -28.0],
    [21.3, -32.55],
    [14.75, -34.85],
    [8.9, rearGateZ],
    [gatePostX, rearGateZ],
  ],
];

// Closed courtyard perimeter polygon (bridging the three gate openings).
const courtyardPolygon: Corner[] = [
  ...runs[0],
  ...[...runs[2]].reverse(),
  ...[...runs[1]].reverse(),
];

// Signed distance from (x, z) to the courtyard fence perimeter: negative inside, positive outside.
export function courtyardFenceClearance(x: number, z: number): number {
  let minDist = Infinity;
  let inside = false;
  for (let i = 0, j = courtyardPolygon.length - 1; i < courtyardPolygon.length; j = i++) {
    const [ax, az] = courtyardPolygon[j];
    const [bx, bz] = courtyardPolygon[i];
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 0 ? THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / lenSq, 0, 1) : 0;
    const d = Math.hypot(x - (ax + t * dx), z - (az + t * dz));
    if (d < minDist) minDist = d;
    if ((bz > z) !== (az > z) && x < ((ax - bx) * (z - bz)) / (az - bz) + bx) {
      inside = !inside;
    }
  }
  return inside ? -minDist : minDist;
}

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
    // The entrance portal supplies the taller front gate posts.
    if (gate && z === fenceZ) return { x, z, railY: ground + 1.04, width: portalPost };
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

// Chain short boards along a curve given by its top edge, with a strip of snow on top.
function curvedBoard(
  timber: Timber, snow: THREE.BufferGeometry[], x0: number, x1: number, n: number,
  top: (x: number) => number, height: number, depth: number, z: number, snowHeight: number,
) {
  for (let i = 0; i < n; i++) {
    const xa = THREE.MathUtils.lerp(x0, x1, i / n), xb = THREE.MathUtils.lerp(x0, x1, (i + 1) / n);
    const ya = top(xa), yb = top(xb);
    const length = Math.hypot(xb - xa, yb - ya);
    const angle = Math.atan2(yb - ya, xb - xa);
    const xm = (xa + xb) / 2, ym = (ya + yb) / 2;
    const s = Math.sin(angle), c = Math.cos(angle);
    timber.board([length + 0.03, height, depth], [xm + s * height / 2, ym - c * height / 2, z], [0, 0, angle]);
  }

  // One continuous blanket, bent along the curve by arc length, so there are no seams.
  const samples = 240;
  const xs: number[] = [], acc: number[] = [0];
  for (let i = 0; i <= samples; i++) xs.push(THREE.MathUtils.lerp(x0, x1, i / samples));
  for (let i = 1; i <= samples; i++) acc.push(acc[i - 1] + Math.hypot(xs[i] - xs[i - 1], top(xs[i]) - top(xs[i - 1])));
  const total = acc[samples];
  const strip = railSnow(total + 0.02, snowHeight, x0 * 0.84, true);
  const position = strip.attributes.position;
  const lift = snowHeight / 2 - 0.015;
  let k = 0;
  for (let i = 0; i < position.count; i++) {
    const along = THREE.MathUtils.clamp(position.getX(i) + total / 2, 0, total);
    k = Math.min(Math.max(k, 0), samples - 1);
    while (k > 0 && acc[k] > along) k--;
    while (k < samples - 1 && acc[k + 1] < along) k++;
    const f = (along - acc[k]) / Math.max(1e-6, acc[k + 1] - acc[k]);
    const x = THREE.MathUtils.lerp(xs[k], xs[k + 1], f);
    const angle = Math.atan2(top(xs[k + 1]) - top(xs[k]), xs[k + 1] - xs[k]);
    const up = position.getY(i) + lift;
    // Let the rounded end caps run slightly past the last board.
    const overrun = position.getX(i) + total / 2 - along;
    position.setXYZ(
      i,
      x - Math.sin(angle) * up + Math.cos(angle) * overrun,
      top(x) + Math.cos(angle) * up + Math.sin(angle) * overrun,
      position.getZ(i) + z,
    );
  }
  strip.computeVertexNormals();
  snow.push(strip);
}

// Arched timber portal over the front entrance: posts, knee braces, a tie beam,
// sunburst spindles and a snow-laden arch strung with a drape of warm bulbs.
export function buildFrontPortal() {
  const G = frontGateGround;
  const wood = new Timber();
  const snow: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const x = s * gatePostX;
    const ground = getCourtyardHeight(x, fenceZ);
    const bottom = ground - 0.26, top = G + 1.92;
    wood.board([portalPost, top - bottom, portalPost], [x, (top + bottom) / 2, fenceZ]);
    wood.board([0.37, 0.09, 0.37], [x, G + 1.925, fenceZ], [0, 0, 0], 0.78);
    wood.board([0.35, 0.18, 0.35], [x, ground + 0.03, fenceZ], [0, 0, 0], 0.7);
    wood.brace([x - s * 0.14, G + 1.42, fenceZ], [x - s * 0.62, G + 1.8, fenceZ], 0.095, 0.9);
  }
  wood.board([2 * (gatePostX - 0.14) + 0.02, 0.14, 0.13], [0, G + 1.84, fenceZ], [0, 0, 0], 0.92);
  for (let x = -1.95; x <= 1.951; x += 0.325) {
    const y0 = G + 1.9, y1 = archTop(x) - 0.17;
    if (y1 - y0 > 0.08) wood.board([0.05, y1 - y0 + 0.03, 0.05], [x, (y0 + y1) / 2, fenceZ], [0, 0, 0], 0.86);
  }
  curvedBoard(wood, snow, -archSpan, archSpan, 16, archTop, 0.17, 0.2, fenceZ, 0.15);

  // Drape the light string between five nails on the outer face of the arch.
  const bulbs: XYZ[] = [];
  const wire: THREE.Vector3[] = [];
  const reach = gatePostX - 0.12, spans = 4, perSpan = 5;
  for (let i = 0; i <= spans * perSpan; i++) {
    const x = -reach + (2 * reach * i) / (spans * perSpan);
    const sag = 0.085 * Math.sin(Math.PI * ((i % perSpan) / perSpan));
    const y = archTop(x) - 0.19 - sag;
    wire.push(new THREE.Vector3(x, y + 0.03, fenceZ + 0.115));
    if (i % perSpan !== 0) bulbs.push([x, y, fenceZ + 0.12]);
  }
  const cable = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 120, 0.006, 4);
  const starY = archTop(0) + 0.33;
  return { wood: wood.finish(), snow: join(snow), bulbs, cable, star: [0, starY, fenceZ] as XYZ };
}

// Cedar double gate matching the fence: an arched crown rising to the centre, a planked
// lower panel, open pickets above, black strap hinges and a ring pull on each face.
export function buildFrontGateLeaf(hingeX: number): GateLeaf {
  const leafWidth = hingeX - 0.025;
  const W = leafWidth, mid = W / 2;
  const top = (x: number) => 1.1 + 0.32 * (1 - (1 - x / W) ** 2);
  const frame = new Timber();
  const snow: THREE.BufferGeometry[] = [];
  const iron: THREE.BufferGeometry[] = [];

  for (const x of [0.078, W - 0.078]) {
    const h = top(x) - 0.05 - 0.12;
    frame.board([0.15, h, 0.13], [x, 0.12 + h / 2, 0]);
  }
  frame.board([W, 0.14, 0.13], [mid, 0.24, 0]);
  frame.board([W, 0.11, 0.11], [mid, 0.62, 0], [0, 0, 0], 0.95);
  frame.board([W, 0.12, 0.12], [mid, 1.0, 0]);
  curvedBoard(frame, snow, 0, W, 9, top, 0.12, 0.13, 0, 0.13);

  const planks = Math.max(4, Math.round((W - 0.3) / 0.14));
  for (let i = 0; i < planks; i++) {
    const x = 0.15 + ((W - 0.3) * (i + 0.5)) / planks;
    frame.board([(W - 0.3) / planks - 0.012, 0.42, 0.05], [x, 0.41, 0], [0, 0, 0], 0.88);
  }
  const pickets = Math.round((W - 0.36) / 0.165);
  for (let i = 0; i <= pickets; i++) {
    const x = 0.18 + ((W - 0.36) * i) / pickets;
    const y1 = top(x) - 0.08;
    frame.board([0.065, y1 - 0.62, 0.05], [x, (0.62 + y1) / 2, 0], [0, 0, 0], 0.97);
  }
  snow.push(railSnow(W - 0.32, 0.08, 7, true).translate(mid, 1.0 + 0.06 + 0.025, 0));

  const hinges = [0.24, 1.0];
  for (const z of [-1, 1]) {
    const face = z * 0.074;
    for (const y of hinges) {
      iron.push(new THREE.BoxGeometry(0.8, 0.05, 0.014).translate(0.43, y, face));
      iron.push(new THREE.CylinderGeometry(0.042, 0.042, 0.014, 14).rotateX(Math.PI / 2).translate(0.83, y, face));
      for (const x of [0.2, 0.45, 0.7]) {
        iron.push(new THREE.SphereGeometry(0.012, 6, 4).translate(x, y, face + z * 0.008));
      }
    }
    iron.push(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 14).rotateX(Math.PI / 2).translate(W - 0.22, 0.86, face));
    iron.push(new THREE.TorusGeometry(0.055, 0.009, 8, 24).translate(W - 0.22, 0.81, face + z * 0.016));
  }
  return {
    hingeX, leafWidth, wood: frame.finish(), snow: join(snow), iron: join(iron),
    hinges, latchY: 0.8, height: top(W) + 0.05, wreath: [W - 0.48, 1.07, 0.14],
  };
}

// Local +X runs from the hinge to the latch. Leave a small gap at the centre.
export function buildGateLeaf(hingeX: number): GateLeaf {
  const leafWidth = hingeX - 0.025;
  const frame = new Timber();
  const mid = leafWidth / 2;
  for (const y of [0.22, 1.04]) frame.board([leafWidth, 0.14, 0.14], [mid, y, 0]);
  for (const x of [0.078, leafWidth - 0.078]) frame.board([0.15, 0.74, 0.13], [x, 0.63, 0]);
  for (const s of [-1, 1]) {
    frame.brace([0.11, 0.63 - s * 0.36, s * 0.045], [leafWidth - 0.11, 0.63 + s * 0.36, s * 0.045], 0.095);
  }
  const snow = railSnow(leafWidth, 0.18, 33, true).translate(mid, 1.18, 0);
  return { hingeX, leafWidth, wood: frame.finish(), snow, hinges: [0.22, 1.04], latchY: 0.78, height: 1.23 };
}
