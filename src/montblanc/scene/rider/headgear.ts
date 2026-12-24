import { Finish, Joint, Surface, sides, type XYZ } from './surface';
import type { Outfit } from './clothing';

function looseHair(s: Surface) {
  // Back layer rests on the collar. Three independently driven fans split over the hood.
  s.part(Joint.Head, '#27191c', Finish.Hair).oval([0, -0.078, 0.061], [0.137, 0.093, 0.091], 22, 12);
  const colors = ['#28191c', '#42282a', '#1d151a', '#52302b', '#342226', '#693e30'];
  for (let i = 0; i < 54; i++) {
    const q = Math.sin(17.13 * i),
      v = Math.cos(4.96 * i);
    const left = i % 3 === 0;
    const bone = left ? Joint.HairLeft : i % 3 === 1 ? Joint.HairCenter : Joint.HairRight;
    const gap = 0.014 * Math.sin(i * 3.71) + (bone === Joint.HairCenter ? -0.007 : 0.012);
    const path: XYZ[] = left
      ? [
          [-0.063 + 0.024 * q, 0.005, 0.005],
          [-0.118 + 0.01 * v, 0.002 + 0.018 * q, 0.078],
          [-0.193 + 0.012 * q, -0.027 + 0.021 * v, 0.146 + 0.023 * q],
          [-0.27 + 0.035 * v, -0.027 + 0.033 * q, 0.196 + 0.023 * v],
          [-0.36 + 0.055 * v, -0.078 + 0.031 * v + 0.035 * q, 0.249 + 0.064 * q],
        ]
      : [
          [0.027 + 0.034 * q, 0.002, 0.017],
          [0.121 + 0.014 * q, -0.025, 0.064 + 0.013 * v],
          [0.194 + 0.023 * q + gap * 0.4, -0.083 + 0.019 * v, 0.095 + 0.014 * v],
          [0.241 + 0.029 * v + gap, -0.147 + 0.03 * q, 0.126 + 0.019 * q],
          [0.283 + 0.022 * q + gap, -0.239 + 0.03 * v, 0.143 + 0.021 * v],
          [0.32 + 0.039 * v + gap, -0.352 + 0.057 * q + 0.042 * v, 0.087 + 0.045 * q],
        ];
    s.part(bone, colors[i % 6], Finish.Hair).cord(path, i < 30 ? 0.026 : 0.009, i < 23 ? 0.003 : 0.0008, 6, 0.76);
  }
}

// A three-strand plait with a narrow violet cord woven through each crossing.
// The roots follow the skull, the lower half bends across the second hair joint.
function braid(s: Surface) {
  s.part(Joint.Head, '#211622', Finish.Hair).oval([0, -0.068, 0.061], [0.126, 0.077, 0.091], 24, 12);
  for (const k of sides) {
    s.part(Joint.Head, '#35202a', Finish.Hair);
    s.cord([[k * 0.107, -0.046, 0.028], [k * 0.087, -0.084, 0.12], [0, -0.075, 0.156]], 0.027);
    s.cord([[k * 0.1, -0.044, -0.046], [k * 0.103, -0.113, -0.069],
      [k * 0.114, -0.162, -0.012], [k * 0.132, -0.184, 0.058]], 0.011, 0.0008);
  }
  for (let strand = 0; strand < 3; strand++) {
    const path: XYZ[] = [], ribbon: XYZ[] = [];
    for (let j = 0; j <= 54; j++) {
      const t = j / 54;
      const a = Math.PI * (t * 5.5 + strand * 2 / 3);
      const w = 1 - 0.45 * t;
      const x = Math.sin(a) * 0.028 * w, z = Math.sin(2 * a) * 0.016 * w;
      path.push([x, -t * 0.475, z]);
      ribbon.push([x * 1.55, -t * 0.475, z * 1.96]);
    }
    s.part(Joint.HairLeft, ['#291724', '#402831', '#221822'][strand], Finish.Hair, undefined, undefined, 0.232)
      .cord(path, 0.024, 0.013, 8);
    s.part(Joint.HairLeft, strand === 1 ? '#d3a2ff' : '#962ddd', Finish.Fabric, undefined, undefined, 0.232)
      .cord(ribbon, 0.0048, 0.003, 5);
  }
  s.part(Joint.HairRight, '#a451ef').oval([0, 0, 0], [0.028, 0.015, 0.024], 16, 6, 0.65);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    s.part(Joint.HairRight, i < 2 ? '#a859eb' : '#392330', i < 2 ? Finish.Fabric : Finish.Hair);
    s.cord([[0, 0, 0], [0.018 * Math.sin(a), -0.054, 0.013 * Math.cos(a)],
      [0.045 * Math.sin(a), -0.13 + 0.035 * Math.cos(a), 0.036 * Math.cos(a)]], i < 2 ? 0.006 : 0.011, 0.001);
  }
}

function face(s: Surface, look: Outfit['look']) {
  const soft = look === 'cat' || look === 'comet';
  const tone = soft ? '#efb196' : look === 'pine' ? '#e2a886' : '#ce8968';
  s.part(Joint.Head, tone, Finish.Fabric);
  s.rings([
    [-0.166, 0.036, 0.043, -0.062, 0.69], [-0.153, soft ? 0.063 : 0.079, 0.074, -0.049],
    [-0.122, soft ? 0.085 : 0.096, 0.098, -0.029], [-0.079, 0.106, 0.119, -0.024],
    [-0.048, 0.112, 0.119, -0.022, 0.7], [0.012, 0.115, 0.119],
  ], 32);
  s.oval([0, -0.084, -0.14], [0.016, 0.02, 0.017], 12, 8);
  for (const k of sides) s.oval([k * 0.108, -0.079, 0], [0.013, 0.028, 0.021]);
  s.part(Joint.Head, soft ? '#9d4f50' : '#804543');
  s.cord([[-0.029, -0.112, -0.126], [0, -0.117, -0.131], [0.029, -0.112, -0.126]], 0.0036, 0.0026);
  if (!soft) {
    s.part(Joint.Head, '#231a1c', Finish.Hair);
    s.oval([0, -0.062, 0.066], [0.11, 0.061, 0.081], 24, 10);
    for (let i = -8; i <= 8; i++) {
      const a = i * 0.156;
      s.cord([[0.119 * Math.sin(a), -0.046, 0.143 * Math.cos(a)],
        [0.121 * Math.sin(a), -0.086, 0.139 * Math.cos(a)],
        [0.117 * Math.sin(a + 0.11), -0.119 + 0.014 * Math.sin(4 * i), 0.13 * Math.cos(a)]], 0.012, 0.002);
    }
  }
}

function catEars(s: Surface, color: string) {
  for (const k of sides) {
    const rotation: XYZ = [0.06, 0, -k * 0.39];
    s.part(Joint.Head, color, Finish.Fleece, [k * 0.091, 0.106, 0.003], rotation);
    s.rings([[-0.046, 0.066, 0.043, 0, 0.72], [-0.01, 0.067, 0.047], [0.024, 0.055, 0.042],
      [0.057, 0.039, 0.032], [0.076, 0.023, 0.021], [0.081, 0.009, 0.011]], 24);
    s.part(Joint.Head, '#f3c5bc', Finish.Fleece, [k * 0.091, 0.106, -0.035], [0.24, 0, -k * 0.39]);
    s.oval([0, 0.021, 0], [0.036, 0.042, 0.008], 16, 8);
  }
}

function helmetDetails(s: Surface, color: string) {
  s.part(Joint.Head, '#1b1b29', Finish.Rubber);
  s.rings([[-0.06, 0.143, 0.155], [-0.054, 0.149, 0.161], [-0.046, 0.15, 0.162]], 36);
  for (const k of sides) {
    s.part(Joint.Head, '#171625', Finish.Rubber).oval([k * 0.12, -0.071, 0.013], [0.027, 0.055, 0.051], 16, 8, 0.67);
    s.cord([[k * 0.126, -0.056, -0.045], [k * 0.092, -0.126, -0.055],
      [k * 0.047, -0.166, -0.05], [0, -0.174, -0.052]], 0.009);
    s.part(Joint.Head, color, Finish.Metal).oval([k * 0.145, -0.071, 0.014], [0.004, 0.014, 0.014]);
    for (const x of [0.032, 0.079]) {
      // Recessed vent slots on each side of the crown.
      s.part(Joint.Head, '#13131f', Finish.Rubber, [k * x, x < 0.05 ? 0.14 : 0.12, 0.041],
        [0.32, 0, -k * x * 7.2]).oval([0, 0, 0], [0.008, 0.0047, 0.034], 16, 6, 0.66);
    }
  }
}

function goggles(s: Surface, look: Outfit['look'], n: number) {
  const strap = look === 'cat' ? '#fc93af' : look === 'pine' ? '#c9a67b' : look === 'race' ? '#ed3129' : '#252334';
  const rim = look === 'cat' ? '#ffdedb' : look === 'pine' ? '#73543b' : '#181826';
  const glass = look === 'cat' ? '#6a4352' : look === 'pine' ? '#b16e3d' : look === 'comet' ? '#ab42ec' : '#ff6e17';
  s.part(Joint.Head, strap);
  s.rings([[-0.034, 0.151, 0.166, 0, 0.46], [-0.029, 0.155, 0.169],
    [0.013, 0.155, 0.169], [0.017, 0.15, 0.165, 0, 0.7]], n);
  if (look) {
    for (const x of [-0.068, 0.046]) {
      s.part(Joint.Head, rim, Finish.Metal, [x, -0.008, 0.173 - x * x * 3.7], [0, x * 7.5, 0]);
      for (const k of sides) {
        s.cord([[k * 0.014, -0.025, 0], [k * 0.014, 0.025, 0]], 0.0034);
        s.cord([[-0.014, k * 0.025, 0], [0.014, k * 0.025, 0]], 0.0034);
      }
    }
  }
  // A wraparound shield with a raised nose bridge and an inset optical surface.
  for (const lens of [false, true]) {
    s.part(Joint.Head, lens ? glass : rim, lens ? Finish.Lens : Finish.Rubber);
    const size = lens ? 0.91 : 1;
    s.rings([[-0.087, 0.105, 0.018], [-0.078, 0.134, 0.029], [-0.059, 0.144, 0.035],
      [-0.01, 0.148, 0.036], [0.022, 0.138, 0.03], [0.028, 0.121, 0.023]], n, (p) => {
      p.y = (p.y + 0.03) * size - 0.03 + Math.max(0, -p.y - 0.032) * 0.55 * Math.exp(-1250 * p.x * p.x);
      p.x *= lens ? 0.955 : 1;
      p.z += (lens ? -0.156 : -0.148) + p.x * p.x * 4.35;
      return 1;
    }, 0.52);
  }
}

export function headgear(s: Surface, o: Outfit, far: boolean) {
  const look = o.look, n = far ? 10 : look ? 40 : 18;
  const knit = look === 'pine', cat = look === 'cat';
  if (look && !far) {
    face(s, look);
    if (cat) looseHair(s);
    if (look === 'comet') braid(s);
    s.part(Joint.Jacket, look === 'pine' ? '#e6cfad' : '#242330', Finish.Fabric)
      .oval([0, 0.503, -0.024], [0.103, 0.087, 0.106], 24, 10);
  } else {
    s.part(Joint.Head, '#202130').oval([0, -0.06, -0.017], [0.112, 0.132, 0.122], n, 9);
  }
  const cover = cat ? Finish.Fleece : knit ? Finish.Knit : look === 'comet' ? Finish.Pearl : Finish.Rubber;
  s.part(Joint.Head, o.helmetColor, cover);
  s.rings([
    [-0.065, 0.129, 0.143, 0, 0.64], [-0.053, 0.146, 0.159], [-0.034, 0.15, 0.161],
    [0.016, 0.149, 0.166], [0.065, 0.139, 0.153], [0.105, 0.113, 0.126],
    [0.132, 0.08, 0.086], [0.147, 0.043, 0.049], [0.151, 0.006, 0.008],
  ], n, knit ? (p, a) => {
    p.y *= 1.18;
    p.z += Math.max(0, p.y) ** 2 * 1.13;
    p.y += 0.005 * Math.cos(8 * a);
    return 1;
  } : undefined);
  if (cat) catEars(s, o.helmetColor);
  if (knit || cat) {
    s.part(Joint.Head, o.helmetColor, cover).rings([
      [-0.061, 0.14, 0.154, 0, 0.65], [-0.052, 0.155, 0.165], [-0.024, 0.152, 0.163],
      [0.029, 0.153, 0.167], [0.036, 0.146, 0.163, 0, 0.65],
    ], n);
  }
  if (far) return;
  if (look === 'comet' || look === 'race') helmetDetails(s, o.helmetColor);
  goggles(s, look, n);
}
