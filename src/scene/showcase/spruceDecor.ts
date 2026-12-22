import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getCourtyardHeight } from './courtyardHeight';

export function makeGifts(x: number, y: number, z: number) {
  const parts: THREE.BufferGeometry[] = [];
  const cream = '#fff1d4',
    red = '#ab1423',
    gold = '#edb451';
  function gift(
    dx: number,
    dz: number,
    w: number,
    h: number,
    angle: number,
    paper: string,
    ribbon: string,
  ) {
    const ground = getCourtyardHeight(x + dx, z + dz) - y - 0.055;
    function add(g: THREE.BufferGeometry, color: string) {
      const geo = g.index ? g.toNonIndexed() : g;
      const tint = new THREE.Color(color);
      const c = new Float32Array(geo.getAttribute('position').count * 3);
      for (let i = 0; i < c.length; i += 3) tint.toArray(c, i);
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      geo.rotateY(angle).translate(dx, ground, dz);
      parts.push(geo);
    }
    add(new RoundedBoxGeometry(w, h, w * 0.86, 1, 0.015).translate(0, h / 2, 0), paper);
    add(new RoundedBoxGeometry(w * 1.04, 0.072, w * 0.9, 1, 0.012).translate(0, h - 0.035, 0), paper);
    for (const cross of [true, false]) {
      add(
        new THREE.BoxGeometry(
          cross ? w * 1.05 : w * 0.16,
          h + 0.014,
          cross ? w * 0.16 : w * 0.91,
        ).translate(0, h / 2, 0),
        ribbon,
      );
    }
    for (const sign of [-1, 1]) {
      add(
        new THREE.TorusGeometry(w * 0.15, 0.016, 5, 16)
          .scale(1, 0.47, 1)
          .rotateZ(sign * 0.59)
          .translate(sign * w * 0.126, h + 0.057, 0),
        ribbon,
      );
      add(
        new THREE.SphereGeometry(1, 10, 6)
          .scale(w * 0.23, 0.025, w * 0.15)
          .translate(sign * w * 0.24, h, sign * w * 0.22),
        '#f1f6ff',
      );
    }
  }
  gift(-1.35, 1.93, 0.51, 0.4, 0.34, cream, red);
  gift(-0.89, 2.06, 0.38, 0.28, -0.17, red, gold);
  gift(0.1, 2.21, 0.46, 0.32, 0.26, '#ae2526', cream);
  gift(0.64, 2.06, 0.55, 0.48, -0.25, cream, red);
  gift(1.16, 1.82, 0.36, 0.29, 0.52, '#b68753', red);
  gift(1.46, 1.45, 0.49, 0.42, -0.3, red, gold);
  const result = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return result;
}

export function makeStar() {
  const shape: THREE.Vector3[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      r = i % 2 ? 0.115 : 0.277;
    shape.push(new THREE.Vector3(Math.sin(a) * r, Math.cos(a) * r, 0));
  }
  const vertex: number[] = [],
    color: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = shape[i],
      b = shape[(i + 1) % 10];
    vertex.push(0, 0, 0.095, ...a.toArray(), ...b.toArray());
    const shade = i % 2 ? 0.33 : 1.17;
    color.push(2.05, 1.13, 0.24, shade, shade * 0.48, 0.048, shade, shade * 0.61, 0.12);
  }
  const facets = new THREE.BufferGeometry();
  facets.setAttribute('position', new THREE.Float32BufferAttribute(vertex, 3));
  facets.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  const path = new THREE.CurvePath<THREE.Vector3>();
  shape.forEach((a, i) => path.add(new THREE.LineCurve3(a, shape[(i + 1) % 10])));
  const rim = new THREE.TubeGeometry(path, 50, 0.012, 5, true);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const radial = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  radial.addColorStop(0, 'rgba(255,200,97,.67)');
  radial.addColorStop(0.41, 'rgba(255,166,48,.19)');
  radial.addColorStop(1, 'rgba(255,150,38,0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, 128, 128);
  return { facets, rim, halo: new THREE.CanvasTexture(c) };
}
