import * as THREE from 'three';

export type XYZ = [number, number, number];
export type Ring = [y: number, width: number, depth: number, back?: number, shade?: number];
export const enum Finish {
  Fabric,
  Fleece,
  Rubber,
  Metal,
  Lens,
  Hair,
  Deck,
  Shell,
  Print,
  Knit,
  Pearl,
}
// Printed into the material in bind space, so a panel follows the skinned cloth exactly.
export const enum Pattern {
  None,
  Ice,
  Comet,
  CometSleeve,
  CometPants,
  Pine,
  Race,
  RaceSleeve,
  Stardust,
  Pinstripe,
  GoldRails,
  Carbon,
  Cream,
}
export const enum Joint {
  Board,
  Jacket,
  Head,
  RearThigh,
  RearShin,
  RearArm,
  RearSleeve,
  RearHand,
  FrontThigh,
  FrontShin,
  FrontArm,
  FrontSleeve,
  FrontHand,
  HairLeft,
  HairCenter,
  HairRight,
  Tail,
}

export const sides = [-1, 1] as const;
export const legLength = 0.406;
export const armLength = 0.305;
export const footZ = 0.285;
export const footX = 0.148;

type Stitch = (vertex: THREE.Vector3, angle: number, row: number) => number;
const tau = Math.PI * 2;

// Build a single indexed skin. The bind pose has both limbs pointing down. Clothing rings
// spanning a joint blend between the two bones on either side of its pivot.
export class Surface {
  private positions: number[] = [];
  private indices: number[] = [];
  private colors: number[] = [];
  private bones: number[] = [];
  private weights: number[] = [];
  private finishes: number[] = [];
  private patterns: number[] = [];
  private transform = new THREE.Matrix4();
  private tint = new THREE.Color();
  private joint = Joint.Board;
  private finish = Finish.Fabric;
  private print = Pattern.None;
  private blendAt = 0;

  part(bone: Joint, color: string, finish = Finish.Fabric, origin?: XYZ, rotation?: XYZ, blendAt = 0) {
    this.joint = bone;
    this.tint.set(color);
    this.finish = finish;
    this.print = Pattern.None;
    this.blendAt = blendAt;
    this.transform.identity();
    if (rotation) this.transform.makeRotationFromEuler(new THREE.Euler(...rotation, 'YXZ'));
    if (origin) this.transform.setPosition(...origin);
    return this;
  }

  pattern(print: Pattern) {
    this.print = print;
    return this;
  }

  private vertex(p: THREE.Vector3, value: number) {
    p.applyMatrix4(this.transform);
    const mix = this.blendAt ? THREE.MathUtils.smoothstep(-p.y, this.blendAt - 0.09, this.blendAt + 0.09) : 0;
    this.positions.push(p.x, p.y, p.z);
    this.colors.push(this.tint.r * value, this.tint.g * value, this.tint.b * value);
    this.bones.push(this.joint, mix ? this.joint + 1 : 0, 0, 0);
    this.weights.push(1 - mix, mix, 0, 0);
    this.finishes.push(this.finish);
    this.patterns.push(this.print);
  }

  // Ring order bottom to top. Positive angles run from +X to +Z.
  rings(profile: Ring[], steps: number, stitch?: Stitch, exponent = 1) {
    const base = this.positions.length / 3;
    const p = new THREE.Vector3();
    const edge = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), exponent);
    profile.forEach(([y, w, d, back = 0, shade = 1], i) => {
      for (let j = 0; j < steps; j++) {
        const a = (j / steps) * tau;
        p.set(w * edge(Math.cos(a)), y, back + d * edge(Math.sin(a)));
        const ao = stitch ? stitch(p, a, i) : 1;
        this.vertex(p, shade * ao);
        if (!i) continue;
        const lower = base + (i - 1) * steps;
        const l = lower + j,
          r = lower + ((j + 1) % steps);
        this.indices.push(l, l + steps, r, r, l + steps, r + steps);
      }
    });
    const last = base + (profile.length - 1) * steps;
    for (let j = 1; j < steps - 1; j++) {
      this.indices.push(base, base + j, base + j + 1, last, last + j + 1, last + j);
    }
  }

  oval(center: XYZ, radius: XYZ, steps = 12, rows = 8, exponent = 1) {
    const profile: Ring[] = [];
    for (let i = 0; i <= rows; i++) {
      const a = (i / rows - 0.5) * Math.PI;
      const r = Math.max(0.001, Math.cos(a)) ** exponent;
      profile.push([
        center[1] + radius[1] * Math.sign(a) * Math.abs(Math.sin(a)) ** exponent,
        radius[0] * r,
        radius[2] * r,
        center[2],
      ]);
    }
    this.rings(
      profile,
      steps,
      (p) => {
        p.x += center[0];
        return 1;
      },
      exponent,
    );
  }

  // Tapered cord following a curved seam, hair lock, pole or strap.
  cord(points: XYZ[], radius: number, end = radius, steps = 6, flat = 1) {
    const curve = new THREE.CatmullRomCurve3(points.map((v) => new THREE.Vector3(...v)));
    const rows = (points.length - 1) * 3;
    const frames = curve.computeFrenetFrames(rows, false);
    const profile: Ring[] = [];
    const centers = curve.getSpacedPoints(rows);
    for (let i = 0; i <= rows; i++) {
      const r = THREE.MathUtils.lerp(radius, end, i / rows);
      profile.push([0, r, r * flat]);
    }
    this.rings(profile, steps, (p, _, i) => {
      const x = p.x,
        z = p.z;
      p.copy(centers[i]).addScaledVector(frames.normals[i], x).addScaledVector(frames.binormals[i], -z);
      return 1;
    });
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    const attr = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    geometry.setIndex(this.indices);
    geometry.setAttribute('position', attr(this.positions, 3));
    geometry.setAttribute('color', attr(this.colors, 3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bones, 4));
    geometry.setAttribute('skinWeight', attr(this.weights, 4));
    geometry.setAttribute('finish', attr(this.finishes, 1));
    geometry.setAttribute('pattern', new THREE.Uint8BufferAttribute(this.patterns, 1));
    geometry.computeVertexNormals();
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.82, 0), 1.65);
    return geometry;
  }
}
