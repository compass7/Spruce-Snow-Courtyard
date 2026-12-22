import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createNoise2D } from 'simplex-noise';
import { createSeededRandom, smoothstep } from '../../utils/math';

export const snowNoise = createNoise2D(createSeededRandom(81347));

// Weld the six box faces before shaping so the snow has smooth normals across the ridge and eaves.
export function roundedSnow(
  half: THREE.Vector3,
  segments: [number, number, number],
  radius: number,
  shape: (p: THREE.Vector3) => void,
) {
  const box = new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2, ...segments);
  box.deleteAttribute('normal');
  box.deleteAttribute('uv');
  const g = mergeVertices(box);
  box.dispose();
  const positions = g.getAttribute('position');
  const uv = new THREE.BufferAttribute(new Float32Array(positions.count * 2), 2);
  const p = new THREE.Vector3(),
    core = new THREE.Vector3(),
    interior = half.clone().subScalar(radius),
    lower = interior.clone().negate();
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i);
    core.copy(p).clamp(lower, interior);
    p.sub(core).setLength(radius).add(core);
    // Store depth above the wood before bending the blanket around its support.
    uv.setXY(i, 0.5 + p.y / (2 * half.y), 0);
    shape(p);
    positions.setXYZ(i, p.x, p.y, p.z);
  }
  g.setAttribute('uv', uv);
  g.computeVertexNormals();
  return g;
}

// The ridge runs along X. A continuous skin across both slopes avoids
// exposed corners where separate snow slabs would meet. All dimensions in m.
export function roofSnow(
  halfWidth: number, halfDepth: number, thickness: number, segments: [number, number, number],
  seed: number, pitch = 0, joistSpacing = 0,
) {
  const half = new THREE.Vector3(halfWidth, thickness / 2, halfDepth);
  const rise = Math.tan(pitch);
  return roundedSnow(half, segments, thickness * 0.415, (p) => {
    const { x, y, z } = p;
    const top = y / thickness + 0.5;
    const side = smoothstep(0.39, 0, halfWidth - Math.abs(x));
    const eave = smoothstep(0.44, 0, halfDepth - Math.abs(z));
    const rim = Math.max(side, eave);
    const broad = snowNoise(x * 0.34 + seed, z * 0.27);
    const across = x - 0.46 * z + 0.12 * broad;
    const wind = snowNoise(across * 1.12, z * 0.41 - seed);
    const lumps = snowNoise(x * 3.7 + seed, z * 2.56);
    const frost = snowNoise(x * 7.8 + y, z * 6.36 + seed);
    const crest = 0.105 * (1 - (x / halfWidth) ** 2) * (1 - (z / halfDepth) ** 2);
    const drift = crest + 0.089 * broad + 0.028 * wind;

    // A few heavier tongues of snow curl down beyond the timber, while the
    // underside stays seated on the roof. On slats, sag between supports.
    const overhang = smoothstep(-0.36, 0.85, wind * 0.58 + broad * 0.36 + lumps * 0.21);
    const fringe = rim * (0.45 + 0.68 * overhang) * (1 - 0.46 * top * top);
    const sag = joistSpacing ? 0.5 - 0.5 * Math.cos(x * Math.PI * 2 / joistSpacing) : 0;
    const lip = (0.103 + 0.126 * overhang + 0.043 * broad) * rim;
    const edgeRoughness = fringe * (0.028 * lumps + 0.018 * frost);
    p.x += Math.sign(x) * side * (0.036 * broad + 0.016 * wind + edgeRoughness);
    p.z += Math.sign(z) * eave * (0.031 * wind + 0.038 * overhang + edgeRoughness);
    p.y = y + half.y - rise * Math.hypot(z, 0.066 + 0.175 * top)
      + thickness * (drift * top - lip * (1.12 - 0.67 * top) - sag * (0.119 - 0.097 * top))
      + fringe * (0.016 * frost + 0.024 * lumps);
  });
}

// A small windward crown with a broader, nearly flat contact patch at its base.
export function postSnow(width: number, height: number, seed: number, near: boolean) {
  const r = width * 0.72;
  const half = new THREE.Vector3(r, 0.5 * height, r);
  return roundedSnow(half, near ? [16, 10, 16] : [7, 5, 7], height * 0.43, (p) => {
    const u = p.x / r, v = p.z / r, t = p.y / height + 0.5;
    const radius = u * u + v * v;
    const mound = snowNoise(seed + u * 0.91, v * 0.76 + 0.23 * t);
    const crust = snowNoise(seed - v * 2.42, u * 2.59 + t);
    const pinch = 1 - 0.22 * t * t + 0.038 * mound + 0.014 * crust;
    p.x = p.x * pinch + r * (0.062 * mound + 0.075 * Math.sin(seed)) * t;
    p.z = p.z * pinch + r * 0.072 * t;
    p.y += height * (0.40 + t * (0.20 - 0.34 * radius) + 0.048 * mound + 0.022 * crust * (1 - 0.74 * t));
  });
}
