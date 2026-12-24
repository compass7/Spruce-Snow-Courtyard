import type { SkiCharacterProfile } from '../../types';
import { armLength, Finish, Joint, legLength, Pattern, sides, Surface, type Ring, type XYZ } from './surface';

// The other skiers on the piste only need a palette, the playable cast has individual tailoring.
export interface Outfit {
  jacketColor: string;
  pantsColor: string;
  helmetColor: string;
  isSnowboard: boolean;
  backpack?: boolean;
  look?: SkiCharacterProfile['look'];
}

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
  const n = far ? 8 : o.look ? 36 : 16;
  const black = o.look === 'comet' || o.look === 'race';
  const hoodColor = black ? '#20202c' : o.jacketColor;
  // The volume wraps the collar at the sides and drapes down the back between the shoulders.
  const origin: XYZ = [0, 0.458, 0.067];
  const rotation: XYZ = [0.36, 0, 0];
  s.part(Joint.Jacket, hoodColor, Finish.Shell, origin, rotation);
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
  if (!o.look || far) return;
  // Folded hood lip, piping and a recessed center seam.
  s.part(Joint.Jacket, black ? '#3b3948' : o.look === 'pine' ? '#627362' : '#92b3d1', Finish.Fabric, origin, rotation);
  s.cord([[-0.151, 0.054, 0.05], [-0.108, 0.031, 0.123], [0, 0.016, 0.165],
    [0.108, 0.031, 0.121], [0.151, 0.054, 0.05]], 0.005);
  s.cord([[0, 0.014, 0.165], [0, -0.048, 0.156], [0, -0.087, 0.15], [0, -0.138, 0.145]], 0.0025);

  if (o.look === 'pine') {
    s.part(Joint.Jacket, '#f8e6ce', Finish.Knit);
    s.rings([[0.487, 0.133, 0.14, -0.034, 0.6], [0.508, 0.158, 0.16, -0.033],
      [0.525, 0.152, 0.152, -0.032], [0.558, 0.155, 0.151, -0.032],
      [0.57, 0.138, 0.14, -0.034, 0.75], [0.568, 0.1, 0.106, -0.034, 0.5]], 48,
      (p, a) => { p.y += 0.008 * Math.sin(a * 2); return 1; });
    s.part(Joint.Jacket, '#76866c', Finish.Shell).oval([0, 0.182, -0.148], [0.158, 0.085, 0.028], 28, 8, 0.42);
    s.part(Joint.Jacket, '#96a489').oval([0, 0.24, -0.159], [0.152, 0.023, 0.025], 24, 6, 0.33);
  }
  for (const k of sides) {
    const y = o.look === 'comet' ? 0.16 : 0.08;
    s.part(Joint.Jacket, black ? '#181725' : '#677889', Finish.Rubber);
    s.cord([[k * 0.184, y, -0.09], [k * 0.156, y + 0.065, -0.123],
      [k * 0.13, y + 0.108, -0.139]], 0.004);
    s.part(Joint.Jacket, '#a8a6ab', Finish.Metal).oval([k * 0.132, y + 0.097, -0.143], [0.006, 0.014, 0.005], 8, 5);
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

function tailoredParka(look: Outfit['look']): Ring[] {
  if (!look || look === 'cat') return parka;
  // Short elasticated blouson, straight anorak and broad dropped-shoulder racing shell.
  return parka.map(([y, w, d, z, ao]) => {
    const hem = Math.max(0, (0.42 - y) / 0.54);
    const waist = Math.exp(-(((y - 0.096) / 0.058) ** 2));
    if (look === 'comet') {
      const elastic = Math.max(0, (-y - 0.023) * 10);
      return [y + hem * 0.176, w * (1 - elastic * 0.18) + waist * 0.026, d + waist * 0.018, z, y < -0.07 ? 0.68 : 1];
    }
    const race = look === 'race';
    return [y + hem * (race ? -0.021 : 0.043), w * (race ? 1.11 : 1) + waist * 0.028,
      d + waist * 0.02 + (race ? 0.015 : 0), z, y < -0.09 ? 0.65 : y > 0.36 ? ao : 1];
  });
}

function pockets(s: Surface, look: Outfit['look'], thigh: Joint, arm: Joint, k: number, ski: boolean) {
  const cat = look === 'cat', comet = look === 'comet', pine = look === 'pine';
  const panel = cat ? '#9cbbda' : pine ? '#dbcdb9' : comet ? '#332d46' : '#30323b';
  const trim = cat ? '#bfdcf0' : pine ? '#ac9274' : comet ? '#aa7df2' : '#de352a';
  const outer = comet ? 0.136 : pine ? 0.11 : 0.123;
  const origin: XYZ = ski ? [k * outer, -0.208, 0] : [0, -0.205, -k * outer];
  const angle: XYZ = [0, ski ? -Math.PI * 0.5 : 0, k * 0.055];
  const size = comet ? 0.095 : pine ? 0.058 : 0.078;
  s.part(thigh, panel, Finish.Shell, origin, angle).oval([0, 0, 0], [size, size, 0.017], 20, 8, 0.37);
  s.part(thigh, cat ? trim : panel, Finish.Fabric, origin, angle)
    .oval([0, size * 0.73, -k * 0.012], [size * 1.04, 0.023, 0.012], 16, 6, 0.26);
  s.part(thigh, trim, Finish.Fabric, origin, angle)
    .oval([size * 0.68, size * 0.51, -k * 0.026], [0.01, 0.016, 0.003], 8, 4, 0.34);
  if (k > 0 && !cat) return;
  // Welded lift-pass pocket on the upper arm.
  const x = k * (look === 'race' ? 0.095 : 0.085);
  s.part(arm, panel).oval([x, -0.164, 0.013], [0.013, 0.053, 0.052], 16, 7, 0.5);
  s.part(arm, trim).oval([x + k * 0.013, -0.149, 0.014], [0.004, 0.005, 0.04], 12, 5, 0.34);
}

function mittens(s: Surface, look: Outfit['look'], hand: Joint, k: number, n: number, far: boolean) {
  const cat = look === 'cat', pine = look === 'pine', comet = look === 'comet';
  const glove = cat ? '#ffa9c2' : pine ? '#bd793f' : '#232332';
  const cuff = cat ? '#de809e' : pine ? '#74442c' : comet ? '#7239ad' : look === 'race' ? '#cf3029' : '#121520';
  s.part(hand, glove).rings([
    [-0.168, 0.018, 0.027], [-0.157, 0.04, 0.049], [-0.128, 0.047, 0.057],
    [-0.077, 0.047, 0.057], [-0.036, 0.041, 0.05], [-0.012, 0.044, 0.054], [0.036, 0.053, 0.058],
  ], n);
  if (far) return;
  s.part(hand, cat ? '#553c49' : pine ? '#8e542e' : '#141a23', Finish.Rubber)
    .oval([-k * 0.033, -0.104, 0], [0.019, 0.058, 0.049]);
  s.part(hand, glove).oval([-k * 0.024, -0.073, -0.051], [0.025, 0.051, 0.022]);
  s.part(hand, cuff).rings([[-0.036, 0.045, 0.053], [-0.03, 0.05, 0.059], [-0.006, 0.051, 0.06]], 16);
  s.part(hand, '#282631', Finish.Rubber).oval([0, -0.022, 0.057], [0.016, 0.014, 0.005], 8, 4, 0.4);
  if (comet || look === 'race') {
    s.part(hand, comet ? '#ceb0fc' : '#343540', Finish.Rubber);
    for (let j = -1; j <= 1; j++) s.oval([k * 0.011, -0.141, j * 0.032], [0.034, 0.034, 0.019], 10, 6, 0.7);
  }
}

export function clothing(s: Surface, o: Outfit, far: boolean) {
  const look = o.look;
  const n = far ? 8 : look ? 32 : 14;
  const detailed = !far && look;
  const comet = look === 'comet', race = look === 'race', pine = look === 'pine';
  function shell(profile: Ring[], phase: number, depth: number, width = n, fit = 1) {
    const rows = far ? profile.filter((_, i) => i % 4 === 0 || i === profile.length - 1) : profile;
    const wrinkle = folds(phase, depth);
    s.rings(rows, width, far ? undefined : (p, a, i) => {
      p.x *= fit;
      p.z *= fit;
      return wrinkle(p, a, i);
    }, 0.92);
  }
  s.part(Joint.Jacket, o.pantsColor, Finish.Shell).oval([0, -0.022, 0],
    [race ? 0.226 : 0.207, 0.148, 0.151], n, far ? 5 : 12);
  if (comet) {
    s.part(Joint.Jacket, '#252035', Finish.Fabric).rings([
      [-0.014, 0.202, 0.15], [0.04, 0.196, 0.145], [0.108, 0.172, 0.125],
    ], n);
  }
  const outer = o.backpack ? Finish.Print : Finish.Shell;
  s.part(Joint.Jacket, o.jacketColor, outer).pattern(comet ? Pattern.Comet : race ? Pattern.Race :
    pine ? Pattern.Pine : look === 'cat' ? Pattern.Ice : Pattern.None);
  shell(tailoredParka(look), 1, pine ? 0.06 : 0.105, n + 4);
  hood(s, o, far);
  if (look === 'cat') belt(s);
  if (o.backpack && !far) pack(s);

  for (const k of sides) {
    const thigh = k < 0 ? Joint.RearThigh : Joint.FrontThigh;
    const arm = k < 0 ? Joint.RearArm : Joint.FrontArm;
    const hand = k < 0 ? Joint.RearHand : Joint.FrontHand;
    s.part(thigh, o.pantsColor, Finish.Shell, undefined, undefined, legLength)
      .pattern(comet ? Pattern.CometPants : Pattern.None);
    shell(trousers, k * 1.73, pine ? 0.095 : 0.146, n, comet ? 1.13 : race ? 1.06 : pine ? 0.93 : 1);
    s.part(arm, o.jacketColor, outer, undefined, undefined, armLength)
      .pattern(k > 0 && race ? Pattern.RaceSleeve : k > 0 && comet ? Pattern.CometSleeve : Pattern.None);
    shell(sleeve, k * 0.91, pine ? 0.085 : 0.13, n, race ? 1.12 : comet ? 1.06 : 1);
    if (detailed) {
      pockets(s, look, thigh, arm, k, !o.isSnowboard);
      const cuff = race ? '#22232a' : comet ? '#39224d' : pine ? '#64715b' : '#84a5c6';
      s.part(k < 0 ? Joint.RearSleeve : Joint.FrontSleeve, cuff, Finish.Rubber).rings([
        [-0.586, 0.063, 0.062], [-0.578, 0.07, 0.066], [-0.566, 0.071, 0.068],
      ], 20);
    }
    mittens(s, look, hand, k, n, far);
  }
}
