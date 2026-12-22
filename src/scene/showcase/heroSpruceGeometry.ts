import * as THREE from 'three';
import { createSeededRandom } from '../../utils/math';

const V = THREE.Vector3;
const tau = 2 * Math.PI;
type Point = THREE.Vector3;
type Path = (t: number) => Point;

/** Indexed sweeps share normals around the circumference, including the underside of a snow lip. */
class SweepBatch {
  positions: number[] = [];
  indices: number[] = [];
  shade: number[] = [];

  add(path: Path, radius: number, segments: number, sides: number, seed: number, snow = false) {
    const start = this.positions.length / 3;
    const across = new V();
    const up = new V();
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const c = path(t);
      const tangent = path(Math.min(t + 0.01, 1))
        .sub(path(Math.max(t - 0.01, 0)))
        .normalize();
      across.set(tangent.z, 0, -tangent.x).normalize();
      up.crossVectors(tangent, across);
      const envelope = snow ? Math.pow(Math.max(0.0001, Math.sin(Math.PI * t)), 0.42) : 1 - 0.79 * t;
      const r = radius * envelope;
      for (let j = 0; j < sides; j++) {
        const a = (tau * j) / sides;
        const x = Math.cos(a),
          y = Math.sin(a);
        const swell = snow
          ? 1 + 0.12 * Math.sin(seed + 12 * t + 2 * x) + 0.07 * Math.sin(seed * 3 + 18 * t - 2 * x)
          : 1;
        const p = c
          .clone()
          .addScaledVector(across, x * r * swell)
          .addScaledVector(up, snow ? (0.63 * y - 0.22 * x * x) * r * swell : y * r);
        if (snow) p.y += radius * (0.54 + 0.12 * Math.sin(seed + t * 7));
        this.positions.push(p.x, p.y, p.z);
        this.shade.push(snow ? 0.78 + 0.22 * y : 1);
        const k = start + i * sides + j;
        const next = start + i * sides + ((j + 1) % sides);
        if (i) this.indices.push(k - sides, next - sides, k, k, next - sides, next);
      }
    }
  }

  finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('shade', new THREE.Float32BufferAttribute(this.shade, 1));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    return g;
  }
}

// A small spray with a woody rachis, pairs of lateral shoots and individual tapered needles.
export function needleMap() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(460);
  function stroke(x: number, y: number, u: number, v: number, w: number, tone: number) {
    ctx.strokeStyle = 'rgb(' + tone + ',' + tone + ',' + tone + ')';
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
  }
  function shoot(x: number, y: number, dx: number, dy: number, n: number) {
    stroke(x, y, x + dx, y + dy, 4, 90);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const a = Math.atan2(dy, dx) + (i % 2 ? 1 : -1) * (0.45 + rand() * 0.88) * (1 - 0.52 * t);
      const l = (16 + rand() * 24) * (1 - 0.36 * t);
      const u = x + dx * t,
        v = y + dy * t;
      stroke(
        u,
        v,
        u + Math.cos(a) * l,
        v + Math.sin(a) * l,
        1.6 + rand() * 2.8,
        100 + Math.round(rand() * 155),
      );
    }
  }
  for (let i = 0; i < 20; i++) {
    const t = i / 20;
    shoot(
      128,
      475 - 392 * t,
      (i % 2 ? 1 : -1) * (65 + rand() * 37) * (1 - 0.6 * t),
      -52 - rand() * 55,
      50,
    );
  }
  shoot(128, 512, 0, -480, 220);
  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 4;
  return map;
}

export function buildSpruce(low: boolean, style: 'christmas' | 'natural' = 'christmas') {
  const natural = style === 'natural';
  const rng = createSeededRandom(natural ? 5152026 : 251226);
  const tiers = natural ? 20 : 16;
  const wood = new SweepBatch(),
    snow = new SweepBatch();
  const sprays: { matrix: THREE.Matrix4; tone: number; center: Point }[] = [];
  const balls: { pos: Point; size: number; gold: boolean }[] = [];
  const lamps: Point[] = [],
    wire: number[] = [],
    looseSnow: Point[] = [];
  const spareHooks: Point[] = [];
  const axis = new V(0, 1, 0);
  function spray(origin: Point, tip: Point, width: number, tone: number) {
    const d = tip.clone().sub(origin);
    const length = d.length();
    const rotation = new THREE.Quaternion().setFromUnitVectors(axis, d.normalize());
    rotation.multiply(new THREE.Quaternion().setFromAxisAngle(axis, rng() * tau));
    sprays.push({
      matrix: new THREE.Matrix4().compose(origin, rotation, new V(width, length, width)),
      center: origin.clone().lerp(tip, 0.68),
      tone: tone * (0.74 + 0.43 * rng()),
    });
  }

  // The same paths drive the branches, powder ridges, light anchors and ornament hangers.
  for (let level = 0; level < tiers; level++) {
    const h = level / (tiers - 1);
    const base = natural ? 2.14 + 7.08 * h : 1.53 + 6.23 * h;
    // A wild spruce carries its widest boughs above the skirt, with a narrower upright leader.
    const radius = natural
      ? 0.14 + 1.82 * (1 - h ** 1.85) * (0.86 + 0.14 * Math.sin((Math.min(1, h * 4) * Math.PI) / 2))
      : 2.68 * (1 - h) + 0.16;
    const count = Math.round(natural ? 11 - h * 5 : 13 - h * 7);
    const angle = level * 2.4;
    const anchors: Point[] = [];
    for (let b = 0; b < count; b++) {
      const yaw = angle + ((b + 0.32 * (rng() - 0.5)) * tau) / count;
      const out = new V(Math.sin(yaw), 0, Math.cos(yaw));
      const side = new V(out.z, 0, -out.x);
      const length = radius * (natural ? 0.71 + 0.46 * rng() : 0.81 + 0.34 * rng());
      const y = base + (rng() - 0.5) * (natural ? 0.43 : 0.32);
      const load = 0.5 + rng() * 0.5;
      const drop = natural
        ? (0.33 + 0.32 * load) * (1 - h) ** 2 - 0.32 * h + (rng() - 0.5) * 0.35
        : (1 - h) * (0.42 + 0.38 * load) - 0.16 * h + (rng() - 0.5) * 0.27;
      const curve = (rng() - 0.5) * 0.2 * length;
      const branch = (t: number) =>
        out
          .clone()
          .multiplyScalar(length * t)
          .addScaledVector(side, curve * t * t)
          .setY(
            y - drop * t - length * 0.051 * Math.sin(t * Math.PI) + (natural ? 0.19 : 0.085) * t ** 6,
          );
      wood.add(branch, 0.016 + 0.027 * (1 - h), 6, 5, 0);
      const snowWidth =
        (natural ? 0.129 + 0.14 * (1 - h) : 0.112 + 0.181 * (1 - h)) * (0.29 + 0.72 * load);
      const snowy = rng() < (natural ? 0.88 - 0.09 * h : 0.91 - 0.105 * h);
      if (snowy) {
        const start = 0.18 + 0.36 * rng();
        const end = 0.93 + 0.097 * rng();
        snow.add(
          (t) => branch(start + t * (end - start)),
          snowWidth,
          low ? 9 : 16,
          low ? 6 : 10,
          yaw,
          true,
        );
        if (!natural)
          looseSnow.push(
            branch(end).addScaledVector(axis, snowWidth * (0.54 + 0.12 * Math.sin(yaw + 7))),
          );
      }

      const rows = Math.round((natural ? 6 : 5) + length * 3.2);
      for (let i = 0; i < rows; i++) {
        const t = 0.12 + (0.86 * i) / rows;
        const root = branch(t);
        const size =
          (natural ? 0.218 + 0.49 * (1 - h) : 0.22 + 0.59 * (1 - h)) *
          (1 - 0.55 * t) *
          (0.8 + 0.35 * rng());
        const tone = 0.38 + 0.66 * t;
        for (const sign of [-1, 1]) {
          const reach = size * (0.8 + 0.38 * rng());
          const down =
            reach * (natural ? 0.21 + 0.81 * rng() - 0.66 * h : 0.23 + 0.67 * rng() - 0.48 * h);
          const along = reach * (0.42 + 0.32 * rng());
          const twig = (u: number) =>
            root
              .clone()
              .addScaledVector(out, along * u)
              .addScaledVector(side, sign * reach * 0.75 * u)
              .setY(root.y - down * u ** 1.6 + 0.048 * Math.sin(Math.PI * u));
          const tip = twig(1);
          spray(root, tip, reach * 0.64 + 0.07, tone);
          if (t > 0.25) {
            const end = tip
              .clone()
              .addScaledVector(out, 0.08)
              .addScaledVector(side, sign * 0.06)
              .addScaledVector(axis, -0.11 * (1 - h) + 0.055 * h);
            spray(twig(0.5), end, reach * 0.46 + 0.055, tone);
          }
          if (snowy && t > 0.35 && rng() < 0.51 * load + 0.22) {
            const span = 0.74 + 0.31 * rng();
            const width = Math.min(snowWidth * 0.69, reach * 0.445);
            snow.add((u) => twig(u * span), width, low ? 5 : 8, low ? 5 : 8, yaw + i + sign, true);
            if (!natural && t > 0.7)
              looseSnow.push(
                twig(span).addScaledVector(axis, width * (0.54 + 0.12 * Math.sin(yaw + i + sign + 7))),
              );
          }
        }
        const crown = branch(t + 0.12);
        crown.y += natural ? 0.04 + 0.1 * rng() : (0.043 + 0.097 * rng()) * (0.88 - 0.42 * h);
        spray(root, crown, size * 0.48 + 0.065, tone);
      }
      spray(branch(0.81), branch(1.045), 0.13 + 0.1 * (1 - h), 1);
      if (!natural) {
        const hook = branch(0.93 + 0.075 * rng());
        if (level < 14 && (b + level) % 3 === 0) {
          balls.push({ pos: hook, size: (0.113 + 0.035 * rng()) * (1 - 0.34 * h), gold: rng() < 0.36 });
        } else if (level >= 2 && level < 13) spareHooks.push(hook);
        const anchor = branch(0.85 + 0.165 * rng());
        anchor.y -= 0.1;
        anchors.push(anchor);
      }

      // Shorter shoots fill the inner crown without obscuring the silhouette.
      for (let j = 0; j < 5; j++) {
        const start = branch(0.12 + j * 0.11);
        const end = start
          .clone()
          .addScaledVector(out, 0.11 + 0.4 * (1 - h))
          .addScaledVector(side, (rng() - 0.5) * 0.5)
          .addScaledVector(axis, -0.22 - rng() * 0.29);
        spray(start, end, 0.16 + 0.27 * (1 - h), 0.58);
      }
    }

    anchors.forEach((from, k) => {
      const to = anchors[(k + 1) % count];
      const sag = (0.115 + 0.24 * rng()) * (1 - 0.74 * h);
      const steps = Math.max(3, Math.round(from.distanceTo(to) / 0.143));
      let prev = from;
      for (let j = 1; j <= steps; j++) {
        const u = j / steps;
        const p = from.clone().lerp(to, u);
        p.y -= 4 * u * (1 - u) * sag;
        wire.push(...prev.toArray(), ...p.toArray());
        lamps.push(p);
        prev = p;
      }
    });
  }
  for (let i = 0; i < 14; i++) {
    const u = i / 14,
      a = i * 2.4,
      r = 0.255 * (1 - u) + 0.043;
    const start = new V(0, natural ? 9.13 + u * 0.57 : 7.65 + u * 0.53, 0);
    spray(start, start.clone().add(new V(Math.sin(a) * r, 0.145, Math.cos(a) * r)), 0.068, 1);
  }

  // Keep the lower skirt clear of the presents and leave space for pendulum motion.
  const occupied: Point[] = [];
  for (const ball of balls) {
    const free = (p: Point) => p.y > 1.17 && occupied.every((q) => q.distanceToSquared(p) > 0.45 ** 2);
    if (!free(ball.pos)) {
      const options = spareHooks.filter(free);
      options.sort((a, b) => a.distanceToSquared(ball.pos) - b.distanceToSquared(ball.pos));
      if (options.length) ball.pos = options[0];
    }
    occupied.push(ball.pos);
  }

  // Bake short-range light falloff once. No per-bulb Three.js lights or shadow passes.
  const bins = new Map<number, Point[]>();
  const cell = (p: Point) => Math.floor(p.x * 2) + 32 * Math.floor(p.z * 2) + 1024 * Math.floor(p.y * 2);
  for (const p of lamps) {
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++) {
          const key = cell(p) + dx + 32 * dz + 1024 * dy;
          if (!bins.has(key)) bins.set(key, []);
          bins.get(key)!.push(p);
        }
  }
  const lightAt = (p: Point) => {
    let sum = 0;
    const nearby = bins.get(cell(p));
    if (nearby)
      for (const lamp of nearby) {
        const d = p.distanceToSquared(lamp);
        if (d < 0.25) sum += Math.exp(-d * 39);
      }
    return 1 - Math.exp(-sum * 0.65);
  };
  const powder = snow.finish();
  const positions = powder.getAttribute('position');
  const p = new V();
  const glow = new Float32Array(positions.count);
  if (!natural)
    for (let i = 0; i < glow.length; i++) glow[i] = lightAt(p.fromBufferAttribute(positions, i));
  powder.setAttribute('glow', new THREE.BufferAttribute(glow, 1));

  const needles = new THREE.InstancedBufferGeometry();
  // Crossed sprays keep volume when viewed edge-on.
  needles.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0, 0, 0, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5],
      3,
    ),
  );
  needles.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2),
  );
  needles.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  needles.setAttribute(
    'sprayMatrix',
    new THREE.InstancedBufferAttribute(new Float32Array(sprays.flatMap((s) => s.matrix.elements)), 16),
  );
  needles.setAttribute(
    'light',
    new THREE.InstancedBufferAttribute(
      new Float32Array(sprays.flatMap((s) => [s.tone, natural ? 0 : lightAt(s.center)])),
      2,
    ),
  );
  needles.instanceCount = sprays.length;
  needles.boundingSphere = new THREE.Sphere(new V(0, natural ? 5 : 4, 0), 5.3);
  const cord = new THREE.BufferGeometry();
  cord.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  const bulbs = new THREE.BufferGeometry().setFromPoints(lamps);
  bulbs.setAttribute(
    'phase',
    new THREE.Float32BufferAttribute(
      lamps.map(() => rng() * tau),
      1,
    ),
  );
  return { wood: wood.finish(), powder, needles, cord, bulbs, balls, looseSnow };
}
