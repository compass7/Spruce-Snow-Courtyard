import { armLength, Finish, Joint, legLength, sides, Surface, type Ring } from './surface';

export interface Outfit {
  jacketColor: string;
  pantsColor: string;
  helmetColor: string;
  isSnowboard: boolean;
  backpack?: boolean;
  hero?: boolean;
  highDetail?: boolean;
}

export const iceBlue: Outfit = {
  hero: true,
  highDetail: true,
  jacketColor: '#accde5',
  pantsColor: '#9ebed9',
  helmetColor: '#fff1df',
  isSnowboard: true,
};

// Controlled diagonal folds across the elbows, knees and cinched waist. The AO is
// baked in bind space so it stays in the fabric troughs when a limb rotates.
function folds(phase: number, depth: number) {
  return (p: { x: number; y: number; z: number }, a: number, i: number) => {
    const wave = Math.sin(i * 1.42 + phase + 1.4 * Math.cos(a + i * 0.27));
    const crease = (0.5 - 0.5 * wave) ** 3;
    const tension = 0.55 + 0.45 * Math.sin(a * 2 + i * 0.53 + phase);
    const scale = 1 + depth * ((0.32 - crease) * tension + 0.16 * Math.sin(5 * a + i * 0.56));
    p.x *= scale;
    p.z *= scale;
    p.y += 0.008 * Math.sin(a * 2.0 + i * 0.49 + phase);
    const seam = Math.cos(a) < 0.042 && Math.cos(a) > -0.042 && p.z > 0 ? 0.72 : 1;
    return (1 - depth * 1.8 * crease * tension) * seam;
  };
}

const parka: Ring[] = [
  [-0.12, 0.18, 0.125, 0.012, 0.48],
  [-0.105, 0.215, 0.151, 0.014, 0.75],
  [-0.086, 0.224, 0.16, 0.014],
  [-0.044, 0.229, 0.164, 0.012],
  [-0.016, 0.221, 0.16, 0.011],
  [0.018, 0.222, 0.161, 0.01],
  [0.052, 0.214, 0.155, 0.01],
  [0.082, 0.198, 0.14, 0.01, 0.7],
  [0.108, 0.193, 0.136, 0.01, 0.58],
  [0.135, 0.205, 0.146, 0.008, 0.84],
  [0.165, 0.212, 0.15, 0.008],
  [0.21, 0.212, 0.158, 0.004],
  [0.265, 0.222, 0.166],
  [0.31, 0.23, 0.165],
  [0.365, 0.235, 0.158, 0, 0.94],
  [0.42, 0.237, 0.15, 0, 0.83],
  [0.466, 0.22, 0.138, 0, 0.72],
  [0.502, 0.178, 0.13, 0, 0.63],
  [0.53, 0.105, 0.114],
];
const trousers: Ring[] = [
  [-0.797, 0.094, 0.091, 0, 0.62],
  [-0.773, 0.113, 0.111],
  [-0.743, 0.122, 0.117],
  [-0.714, 0.103, 0.098],
  [-0.681, 0.117, 0.116],
  [-0.654, 0.098, 0.1],
  [-0.601, 0.1, 0.098],
  [-0.54, 0.096, 0.098],
  [-0.485, 0.096, 0.104],
  [-0.454, 0.104, 0.106],
  [-0.429, 0.112, 0.114],
  [-0.401, 0.113, 0.116],
  [-0.377, 0.106, 0.111],
  [-0.354, 0.111, 0.112],
  [-0.305, 0.112, 0.12],
  [-0.245, 0.116, 0.122],
  [-0.18, 0.118, 0.13],
  [-0.116, 0.124, 0.13, 0, 0.78],
  [-0.057, 0.124, 0.13, 0, 0.7],
  [0.027, 0.082, 0.091, 0, 0.54],
];
const sleeve: Ring[] = [
  [-0.59, 0.053, 0.052, 0, 0.58],
  [-0.573, 0.062, 0.06],
  [-0.554, 0.071, 0.066],
  [-0.53, 0.076, 0.075],
  [-0.504, 0.071, 0.073],
  [-0.474, 0.077, 0.078],
  [-0.441, 0.074, 0.079],
  [-0.39, 0.079, 0.081],
  [-0.35, 0.08, 0.084],
  [-0.318, 0.084, 0.088],
  [-0.29, 0.085, 0.087],
  [-0.26, 0.081, 0.083],
  [-0.208, 0.084, 0.087],
  [-0.155, 0.086, 0.095],
  [-0.097, 0.091, 0.097],
  [-0.04, 0.101, 0.107],
  [0.005, 0.1, 0.104],
  [0.044, 0.087, 0.092],
  [0.077, 0.055, 0.068],
  [0.091, 0.019, 0.034],
];

function hood(s: Surface, o: Outfit, far: boolean) {
  const n = far ? 8 : o.hero ? 36 : o.highDetail ? 28 : 16;
  // The volume wraps the collar at the sides and drapes down the back between the shoulders.
  s.part(Joint.Jacket, o.jacketColor, Finish.Fabric, [0, 0.458, 0.067], [0.36, 0, 0]);
  s.rings(
    [
      [-0.122, 0.062, 0.054, 0.07, 0.53],
      [-0.098, 0.114, 0.088, 0.06, 0.72],
      [-0.07, 0.137, 0.113, 0.043],
      [-0.046, 0.15, 0.116, 0.038, 0.83],
      [-0.028, 0.152, 0.136, 0.03],
      [0.003, 0.158, 0.149, 0.014],
      [0.026, 0.155, 0.145, 0.012, 0.72],
      [0.05, 0.163, 0.157, 0.004],
      [0.069, 0.152, 0.142],
      [0.058, 0.127, 0.118, 0, 0.6],
      [0.009, 0.084, 0.084, 0, 0.28],
    ],
    n,
    (p, a, i) => {
      p.y -= (0.035 + 0.009 * Math.cos(i)) * Math.sin(a);
      p.z += 0.008 * Math.sin(3 * a + 0.3 * i);
      return 1;
    },
  );
  if (o.hero) {
    s.part(Joint.Jacket, '#7594b6');
    s.cord(
      [
        [0, -0.097, -0.143],
        [0, 0.09, -0.13],
        [0, 0.28, -0.169],
        [0, 0.48, -0.135],
      ],
      0.005,
    );
  }
}

function belt(s: Surface) {
  const band: Ring[] = [
    [0.065, 0.205, 0.147, 0.01, 0.52],
    [0.071, 0.21, 0.151, 0.01],
    [0.108, 0.207, 0.149, 0.01],
    [0.114, 0.2, 0.14, 0.01, 0.62],
  ];
  s.part(Joint.Jacket, '#b69e98', Finish.Fabric, undefined, [0, 0, -0.055]).rings(band, 40, undefined, 0.89);
  s.part(Joint.Jacket, '#544d51', Finish.Metal, [0.105, 0.084, 0.144], [0, 0.38, -0.055]).oval(
    [0, 0, 0],
    [0.033, 0.027, 0.008],
    12,
    6,
    0.26,
  );
  s.part(Joint.Jacket, '#dfc8bd', Finish.Metal, [0.105, 0.084, 0.144], [0, 0.38, -0.055]).oval(
    [0, 0, 0.008],
    [0.023, 0.016, 0.004],
    12,
    4,
    0.25,
  );
  s.part(Joint.Jacket, '#736369', Finish.Rubber);
  for (const k of sides) s.oval([k * 0.163, 0.093 - k * 0.009, 0.118], [0.009, 0.027, 0.011], 10, 4, 0.36);
  s.part(Joint.Tail, '#b39991').rings(
    [
      [-0.228, 0.012, 0.003, 0.028, 0.55],
      [-0.219, 0.012, 0.004, 0.028],
      [-0.16, 0.012, 0.003, 0.02],
      [-0.09, 0.012, 0.003, 0.014],
      [0, 0.012, 0.003],
    ],
    8,
    undefined,
    0.4,
  );
}

function pack(s: Surface) {
  s.part(Joint.Jacket, '#222b3c', Finish.Fabric).oval([0, 0.244, 0.187], [0.153, 0.212, 0.087], 16, 10, 0.5);
  s.part(Joint.Jacket, '#3a465b').oval([0, 0.194, 0.263], [0.124, 0.115, 0.036], 12, 8, 0.55);
  s.part(Joint.Jacket, '#151d2d', Finish.Rubber);
  for (const k of sides) {
    s.cord(
      [
        [k * 0.116, 0.37, 0.223],
        [k * 0.16, 0.498, 0.048],
        [k * 0.172, 0.418, -0.11],
        [k * 0.17, 0.21, -0.123],
        [k * 0.139, 0.088, 0.153],
      ],
      0.017,
    );
    s.oval([k * 0.09, 0.17, 0.298], [0.014, 0.117, 0.007], 8, 4, 0.32);
  }
  s.part(Joint.Jacket, '#e59b58', Finish.Metal).oval([0, 0.205, 0.302], [0.025, 0.019, 0.006], 8, 4, 0.34);
}

export function clothing(s: Surface, o: Outfit, far: boolean) {
  const n = o.hero || o.highDetail ? 28 : far ? 8 : 14;
  const detailed = !far && o.hero;
  function shell(profile: Ring[], phase: number, depth: number, width = n) {
    const rows = far ? profile.filter((_, i) => i % 4 === 0 || i === profile.length - 1) : profile;
    s.rings(rows, width, far ? undefined : folds(phase, depth), 0.92);
  }
  s.part(Joint.Jacket, o.pantsColor).oval([0, -0.033, 0], [0.203, 0.139, 0.145], n, far ? 5 : 10);
  const outer = o.backpack ? Finish.Print : Finish.Shell;
  s.part(Joint.Jacket, o.jacketColor, outer);
  shell(parka, 1, 0.12, n + 4);
  hood(s, o, far);
  if (o.hero) belt(s);
  if (o.backpack && !far) pack(s);

  for (const k of sides) {
    const thigh = k < 0 ? Joint.RearThigh : Joint.FrontThigh;
    const arm = k < 0 ? Joint.RearArm : Joint.FrontArm;
    const hand = k < 0 ? Joint.RearHand : Joint.FrontHand;
    s.part(thigh, o.pantsColor, Finish.Shell, undefined, undefined, legLength);
    shell(trousers, k * 1.73, 0.165);
    s.part(arm, o.jacketColor, outer, undefined, undefined, armLength);
    shell(sleeve, k * 0.91, 0.165);
    if (detailed) {
      // Bellows pocket on the outer thigh and a raised storm flap.
      s.part(thigh, '#94b4d1', Finish.Fabric, [0, -0.225, -k * 0.117], [0, 0, k * 0.035]);
      s.oval([0, 0, 0], [0.079, 0.085, 0.013], 16, 8, 0.35);
      s.part(thigh, '#b4d0e4', Finish.Fabric, [0, -0.166, -k * 0.129], [0, 0, k * 0.035]);
      s.oval([0, 0, 0], [0.088, 0.026, 0.013], 16, 6, 0.26);
      s.part(arm, '#90abc9').oval([k * 0.08, -0.166, 0.015], [0.012, 0.055, 0.048], 12, 6, 0.48);
    }
    const glove = o.hero ? '#f99cb5' : '#252734';
    s.part(hand, glove).rings(
      [
        [-0.168, 0.018, 0.027],
        [-0.157, 0.04, 0.049],
        [-0.128, 0.047, 0.057],
        [-0.077, 0.047, 0.057],
        [-0.036, 0.041, 0.05],
        [-0.012, 0.044, 0.054],
        [0.036, 0.053, 0.058],
      ],
      n,
    );
    if (!far) {
      s.part(hand, o.hero ? '#553c49' : '#141a23', Finish.Rubber).oval(
        [-k * 0.033, -0.104, 0],
        [0.019, 0.058, 0.049],
      );
      s.part(hand, glove).oval([-k * 0.024, -0.073, -0.051], [0.025, 0.051, 0.022]);
      s.part(hand, o.hero ? '#c5768f' : '#10121c').rings(
        [
          [-0.032, 0.045, 0.053],
          [-0.012, 0.047, 0.056],
        ],
        12,
      );
      s.part(hand, '#282631', Finish.Rubber).oval([0, -0.022, 0.054], [0.016, 0.014, 0.005], 8, 4, 0.4);
    }
  }
}
