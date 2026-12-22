import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createSeededRandom } from '../../utils/math';
import { roofSnow } from './snowGeometry';
import { postX, postZ, roofHalfDepth, roofHalfWidth } from './courtyardHeight';

export type XYZ = [number, number, number];
const pitch = 0.604;
const rise = Math.tan(pitch);
const ridge = 4.055;
export const deckY = 0.235;
const V = THREE.Vector3;
const sides = [-1, 1];

export function join(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

// Keep grain along the local long axis. Sample a different strip of cedar per board.
export class Timber {
  private parts: THREE.BufferGeometry[] = [];
  private rand = createSeededRandom(22612);

  board(size: XYZ, pos: XYZ, tilt: XYZ = [0, 0, 0], tone = 1) {
    const g = new RoundedBoxGeometry(...size, 1, Math.min(0.018, Math.min(...size) * 0.18));
    const { position, normal, uv } = g.attributes;
    const axis = size.indexOf(Math.max(...size));
    const colors = new Float32Array(position.count * 3);
    const section = new Float32Array(position.count * 3);
    const offset = (Math.floor(this.rand() * 10) + 0.16) / 10;
    const v = this.rand();
    const tint = tone * (0.79 + this.rand() * 0.31);
    const p = new V(),
      n = new V();
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i);
      const end = Math.abs(n.getComponent(axis)) > 0.92;
      const a = (axis + 1) % 3,
        b = (axis + 2) % 3;
      const crossAxis = Math.abs(n.getComponent(a)) < Math.abs(n.getComponent(b)) ? a : b;
      const across = p.getComponent(crossAxis) / size[crossAxis];
      uv.setXY(
        i,
        (offset + (0.5 + across) * 0.067) / 0.35,
        v + p.getComponent(axis) * 0.405 + across * 0.012,
      );
      section.set([p.getComponent(a) / size[a], p.getComponent(b) / size[b], end ? 1 : 0], i * 3);
      const c = tint * (end ? 0.72 : 1);
      colors.set([c * 1.14, c * 1.12, c * 1.02], i * 3);
    }
    g.setAttribute('section', new THREE.BufferAttribute(section, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.rotateX(tilt[0])
      .rotateY(tilt[1])
      .rotateZ(tilt[2])
      .translate(...pos);
    this.parts.push(g);
  }

  // A peeled log tapers gently. Keep grain continuous around it, with rings on cut ends.
  log(x: number, z: number, bottom: number, top: number, radius: number) {
    const g = new THREE.CylinderGeometry(radius, radius * 1.12, top - bottom, 20, 6);
    const { position, normal, uv } = g.attributes;
    const section = new Float32Array(position.count * 3);
    const colors = new Float32Array(position.count * 3);
    const offset = this.rand();
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i),
        cap = Math.abs(normal.getY(i)) > 0.9;
      const relief = cap
        ? 1
        : 1 + 0.018 * Math.cos(10 * Math.PI * u + offset) + 0.009 * Math.sin(18 * Math.PI * u + v * 3);
      const px = position.getX(i) * relief,
        pz = position.getZ(i) * relief;
      position.setXYZ(i, px, position.getY(i), pz);
      uv.setXY(i, offset + u * 0.84, v * (top - bottom) * 0.39 + offset);
      section.set([px / (2 * radius), pz / (2 * radius), cap ? 1 : 0], i * 3);
      const tone = cap ? 0.73 : 1.05 + 0.085 * Math.cos(u * Math.PI * 8 + v * 2);
      colors.set([tone * 1.08, tone, tone * 0.91], i * 3);
    }
    g.setAttribute('section', new THREE.BufferAttribute(section, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g.translate(x, (top + bottom) / 2, z).toNonIndexed());
    g.dispose();
  }

  brace(a: XYZ, b: XYZ, width: number, tone = 1) {
    const start = new V(...a),
      end = new V(...b);
    const d = end.clone().sub(start);
    const mid = start.lerp(end, 0.5).toArray();
    const length = d.length();
    if (Math.abs(d.x) > 0.001)
      this.board([length, width, width], mid, [0, 0, Math.atan2(d.y, d.x)], tone);
    else this.board([width, width, length], mid, [-Math.atan2(d.y, d.z), 0, 0], tone);
  }
  finish() {
    return join(this.parts);
  }
}

export function gazeboFrame() {
  const wood = new Timber();
  const hardware: THREE.BufferGeometry[] = [];
  const bolt = (x: number, y: number, z: number, side: boolean) => {
    const g = new THREE.CylinderGeometry(0.024, 0.026, 0.021, 8);
    if (side) g.rotateZ(Math.PI / 2);
    else g.rotateX(Math.PI / 2);
    hardware.push(g.translate(x, y, z));
  };
  wood.board([4.26, 0.23, 3.5], [0, 0.023, 0], [0, 0, 0], 0.49);
  for (let i = -9; i <= 9; i++)
    wood.board([4.29, 0.1, 0.18], [0, deckY - 0.05, i * 0.186], [0, 0, 0], 0.81);
  for (const sx of sides) {
    const x = postX * sx;
    wood.board([0.21, 0.21, 3.46], [x, 2.67, 0]);
    wood.board([0.17, 1.31, 0.17], [x, 3.325, 0]);
    for (const sz of sides) {
      const z = postZ * sz;
      wood.board([0.247, 2.67, 0.247], [x, 1.46, z]);
      wood.board([0.292, 0.112, 0.292], [x, 2.54, z], [0, 0, 0], 0.79);
      wood.board([0.286, 0.19, 0.286], [x, deckY + 0.098, z], [0, 0, 0], 0.7);
      wood.brace([x, 1.94, z], [x - sx * 0.72, 2.62, z], 0.142);
      wood.brace([x, 1.94, z], [x, 2.62, z - sz * 0.72], 0.142);
      wood.brace([x, 2.72, z * 0.77], [x, 3.48, 0], 0.105, 0.82);
      wood.brace([x, 2.71, sz * 1.79], [x, 3.95, 0], 0.165, 0.84);
      for (const h of [2.06, 2.35, 2.68]) {
        bolt(x, h, z + sz * 0.126, false);
        bolt(x + sx * 0.126, h, z, true);
      }
      // Recessed boards close the gable behind the exposed king post and collar ties.
      for (let i = 0; i < 6; i++) {
        const width = 1.53 - i * 0.24;
        wood.board(
          [0.058, 0.166, width],
          [x - sx * 0.13, 2.83 + i * 0.171, sz * width * 0.5],
          [0, 0, 0],
          0.64,
        );
      }
    }
  }
  wood.board([4.62, 0.205, 0.17], [0, ridge - 0.2, 0], [0, 0, 0], 0.89);
  for (const sign of sides) {
    wood.board([4.48, 0.218, 0.222], [0, 2.69, sign * postZ]);
    const roofRun = 1.98;
    const slant = roofRun / Math.cos(pitch);
    const rot: XYZ = [pitch * sign, 0, 0];
    for (let i = 0; i < 12; i++) {
      const z = ((i + 0.5) * roofRun) / 12;
      wood.board([4.61, 0.097, slant / 12 - 0.003], [0, ridge - rise * z, sign * z], rot, 0.78);
    }
    for (const x of [-2.19, -1.59, -0.81, 0, 0.81, 1.59, 2.19]) {
      wood.board(
        [0.13, 0.145, slant],
        [x, ridge - rise * roofRun * 0.5 - 0.143, sign * roofRun * 0.5],
        rot,
        0.91,
      );
    }
    wood.board([4.68, 0.166, 0.115], [0, ridge - rise * roofRun - 0.055, sign * roofRun], rot, 0.74);
    for (const sx of sides)
      wood.board(
        [0.13, 0.202, slant + 0.06],
        [sx * 2.305, ridge - rise * roofRun * 0.5 - 0.046, sign * roofRun * 0.5],
        rot,
        1.09,
      );
  }
  return { wood: wood.finish(), iron: join(hardware) };
}

export function gazeboSnow() {
  return roofSnow(roofHalfWidth, roofHalfDepth, 0.46, [86, 10, 58], 13, pitch)
    .translate(0, ridge + 0.034, 0);
}
