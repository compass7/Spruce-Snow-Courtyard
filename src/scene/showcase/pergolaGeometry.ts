import * as THREE from 'three';
import {
  pergolaCenter,
  getCourtyardHeight,
  postX as span,
  postZ as depth,
  roofHalfWidth,
  roofHalfDepth,
  benchOffset,
  benchLength,
} from './courtyardHeight';
import { roofSnow, roundedSnow, snowNoise } from './snowGeometry';
import { join, Timber, type XYZ } from './gazeboGeometry';

const sides = [-1, 1];

export function buildPergola() {
  const wood = new Timber();
  const metal: THREE.BufferGeometry[] = [];
  const snow: THREE.BufferGeometry[] = [];
  const ground = (x: number, z: number) =>
    getCourtyardHeight(pergolaCenter.x + x, pergolaCenter.z + z) - pergolaCenter.y;

  // Each sheltered rail and bench catches less powder than the exposed roof.
  function cap([w, h, d]: XYZ, [x, base, z]: XYZ) {
    const half = new THREE.Vector3(w / 2, h / 2, d / 2);
    const segments: XYZ = [w > 1 ? 38 : 8, 5, d > 0.5 ? 12 : 7];
    const g = roundedSnow(half, segments, Math.min(w, h, d) * 0.425, (p) => {
      const u = p.x / half.x, v = p.z / half.z, t = p.y / h + 0.5;
      const pile = snowNoise(1.14 * (x + p.x), 1.82 * (z + p.z));
      const crust = snowNoise(6.4 * (x + p.x), 5.1 * (z + p.z));
      const lip = Math.pow(Math.max(Math.abs(u), Math.abs(v)), 4);
      p.y += h * ((0.18 * (1 - u * u) * (1 - v * v) + 0.12 * pile) * t
        - lip * (0.095 + 0.056 * crust));
      p.z += v * h * (0.061 * pile + 0.034 * crust * lip);
    });
    snow.push(g.translate(x, base + half.y - 0.013, z));
  }
  function pin(x: number, y: number, z: number, side = false) {
    const head = new THREE.CylinderGeometry(0.033, 0.033, 0.026, 6);
    if (side) head.rotateZ(Math.PI / 2);
    else head.rotateX(Math.PI / 2);
    metal.push(head.translate(x, y, z));
  }

  // The two headers straddle the top of each round log, supporting the exposed joists.
  for (const sz of sides) {
    const z = sz * depth;
    for (const side of sides) {
      wood.board([2 * roofHalfWidth, 0.235, 0.132], [0, 3.29, z + side * 0.174], [0, 0, 0], 0.87);
    }
    for (const sx of sides) {
      const x = sx * span;
      wood.log(x, z, ground(x, z) - 0.17, 3.42, 0.155);
      wood.board([0.31, 0.214, 0.224], [x - 0.69 * sx, 3.29, z]);
      wood.brace([x, 2.54, z], [x - 0.72 * sx, 3.28, z], 0.163, 0.94);
      wood.brace([x, 2.65, z], [x, 3.42, z - 0.66 * sz], 0.154, 0.85);
      for (const y of [0.18, 3.075]) {
        const r = y < 1 ? 0.18 : 0.163;
        metal.push(new THREE.CylinderGeometry(r, r, 0.071, 20).translate(x, y, z));
      }
      for (const y of [3.245, 3.34]) pin(x, y, z + sz * 0.245);
      pin(x + sx * 0.161, 2.69, z, true);
      pin(x, 2.64, z + sz * 0.162);
    }
  }
  // Carry the wider eaves one joist past each row of posts.
  for (let i = -6; i <= 6; i++) {
    const x = (i * span) / 5;
    wood.board([Math.abs(i) === 5 ? 0.218 : 0.146, 0.199, 2 * roofHalfDepth - 0.04], [x, 3.505, 0], [0, 0, 0], 1.07);
  }
  snow.push(roofSnow(roofHalfWidth + 0.025, roofHalfDepth + 0.054, 0.35, [80, 9, 44], 47, 0, span / 5)
    .translate(0, 3.59, 0));

  // Offset the diagonals half a board in depth so the cross laps meet cleanly.
  function panel(x: number, z: number) {
    const at = (u: number, y: number, v = 0): XYZ => [x + u, y, z + v];
    wood.board([span, 0.114, 0.149], at(0, 1.045), [0, 0, 0], 1.15);
    wood.board([span, 0.091, 0.098], at(0, 0.251));
    const run = span / 2 - 0.124;
    for (const s of sides) {
      wood.brace(
        at(-run, 0.64 + s * 0.343, 0.047 * s),
        at(run, 0.64 - s * 0.343, 0.047 * s),
        0.092,
        1.19,
      );
    }
    pin(...at(0, 0.64, 0.103));
    cap([span - 0.087, 0.171, 0.214], at(0, 1.1));
  }
  // Leave the front-left bay open for access from the courtyard.
  for (const z of [-depth, depth]) {
    wood.board([0.166, 1.32, 0.166], [0, 0.528, z]);
    cap([0.247, 0.146, 0.246], [0, 1.175, z]);
    panel(span / 2, z);
  }
  panel(-span / 2, -depth);

  // Freestanding slatted cedar bench.
  const supportX = benchLength / 2 - 0.13;
  const bx = benchOffset.x,
    bz = benchOffset.y,
    by = ground(bx, bz);
  const seat = (x: number, y: number, z: number): XYZ => [bx + x, by + y, bz + z];
  for (const s of sides) {
    const x = s * supportX;
    for (const dz of [-0.22, 0.22]) {
      const floor = ground(bx + x, bz + dz) - by - 0.14;
      wood.board([0.115, 0.726 - floor, 0.115], seat(x, (0.726 + floor) * 0.5, dz));
    }
    wood.board([0.154, 0.091, 0.715], seat(x, 0.742, 0.012));
    wood.board([0.126, 0.094, 0.63], seat(x, 0.411, 0));
    wood.brace(seat(x, 0.412, -0.22), seat(x, 1.17, -0.343), 0.111);
    cap([0.174, 0.088, 0.71], seat(x, 0.783, 0.014));
    pin(...seat(x, 0.416, 0.322));
    pin(...seat(x, 0.971, -0.237));
  }
  wood.board([2 * supportX, 0.115, 0.11], seat(0, 0.235, 0));
  for (const i of [-1, 0, 1])
    wood.board([benchLength, 0.082, 0.178], seat(0, 0.496, i * 0.19), [0, 0, 0], 1.19);
  for (const y of [0.766, 0.945]) {
    wood.board([2 * supportX - 0.1, 0.161, 0.068], seat(0, y, -0.251 - (y - 0.7) * 0.16), [-0.16, 0, 0], 1.18);
  }
  wood.board([benchLength + 0.03, 0.116, 0.148], seat(0, 1.12, -0.333), [0, 0, 0], 1.18);
  cap([benchLength + 0.13, 0.174, 0.25], seat(0, 1.167, -0.323));
  cap([0.37, 0.075, 0.083], seat(-0.49, 0.835, -0.201));
  cap([0.21, 0.068, 0.086], seat(0.53, 0.834, -0.203));
  cap([2 * supportX - 0.1, 0.121, 0.586], seat(0, 0.532, 0.024));
  return { wood: wood.finish(), metal: join(metal), snow: join(snow) };
}
