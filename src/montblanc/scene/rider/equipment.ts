import { Finish, Joint, Surface, footX, footZ, sides, type Ring, type XYZ } from './surface';
import type { Outfit } from './clothing';

function hair(s: Surface) {
  // Back layer rests on the collar. Three independently driven fans split over the hood.
  s.part(Joint.Head, '#27191c', Finish.Hair).oval([0, -0.078, 0.061], [0.137, 0.093, 0.091], 22, 12);
  const colors = ['#28191c', '#42282a', '#1d151a', '#52302b', '#342226', '#693e30'];
  for (let i = 0; i < 44; i++) {
    const q = Math.sin(17.13 * i),
      v = Math.cos(4.96 * i);
    const left = i % 3 === 0;
    const bone = left ? Joint.HairLeft : i % 3 === 1 ? Joint.HairCenter : Joint.HairRight;
    const gap = bone === Joint.HairCenter ? -0.046 : 0.016;
    const path: XYZ[] = left
      ? [
          [-0.063 + 0.024 * q, 0.005, 0.005],
          [-0.118 + 0.01 * v, 0.002 + 0.018 * q, 0.078],
          [-0.172 + 0.012 * q, 0.012 + 0.021 * v, 0.158 + 0.023 * q],
          [-0.241 + 0.044 * v, -0.048 + 0.032 * q, 0.243 + 0.023 * v],
          [-0.286 + 0.055 * v, -0.105 + 0.031 * v + 0.041 * q, 0.331 + 0.064 * q],
        ]
      : [
          [0.027 + 0.034 * q, 0.002, 0.017],
          [0.072 + 0.022 * q, -0.018, 0.103 + 0.013 * v],
          [0.128 + 0.023 * q + gap * 0.4, -0.066 + 0.019 * v, 0.178 + 0.014 * v],
          [0.15 + 0.034 * v + gap, -0.147 + 0.03 * q, 0.222 + 0.019 * q],
          [0.15 + 0.022 * q + gap, -0.239 + 0.03 * v, 0.235 + 0.021 * v],
          [0.118 + 0.045 * v + gap, -0.331 + 0.057 * q + 0.042 * v, 0.273 + 0.054 * q],
        ];
    s.part(bone, colors[i % 6], Finish.Hair).cord(path, i < 21 ? 0.021 : 0.009, 0.0006, 7, 0.49);
  }
}

export function headgear(s: Surface, o: Outfit, far: boolean) {
  const n = o.hero ? 36 : o.highDetail ? 28 : far ? 10 : 18;
  s.part(Joint.Head, '#202130', Finish.Fabric).oval([0, -0.06, -0.017], [0.112, 0.132, 0.122], n, 9);
  if (o.hero) hair(s);
  const cover = o.hero ? Finish.Fleece : Finish.Rubber;
  s.part(Joint.Head, o.helmetColor, cover);
  s.rings(
    [
      [-0.065, 0.129, 0.143, 0, 0.64],
      [-0.053, 0.146, 0.159],
      [-0.034, 0.15, 0.161],
      [0.016, 0.149, 0.166],
      [0.065, 0.139, 0.153],
      [0.105, 0.113, 0.126],
      [0.132, 0.08, 0.086],
      [0.147, 0.043, 0.049],
      [0.151, 0.006, 0.008],
    ],
    n,
  );
  if (o.hero) {
    for (const k of sides) {
      s.part(Joint.Head, o.helmetColor, cover, [k * 0.091, 0.106, 0.003], [0.06, 0, -k * 0.39]);
      s.rings(
        [
          [-0.046, 0.066, 0.043, 0, 0.72],
          [-0.01, 0.067, 0.047],
          [0.024, 0.055, 0.042],
          [0.057, 0.039, 0.032],
          [0.076, 0.023, 0.021],
          [0.081, 0.009, 0.011],
        ],
        20,
      );
      s.part(Joint.Head, '#f4c4b7', cover, [k * 0.091, 0.106, -0.035], [0.24, 0, -k * 0.39]);
      s.oval([0, 0.021, 0], [0.036, 0.042, 0.008], 12, 8);
    }
  }
  s.part(Joint.Head, o.hero ? '#f890aa' : '#24212b');
  s.rings(
    [
      [-0.034, 0.151, 0.166, 0, 0.46],
      [-0.029, 0.155, 0.169],
      [0.013, 0.155, 0.169],
      [0.017, 0.15, 0.165, 0, 0.7],
    ],
    n,
  );
  if (far) return;
  if (o.hero) {
    for (const x of [-0.066, 0.037]) {
      s.part(Joint.Head, '#dfb1b2', Finish.Metal, [x, -0.008, 0.173 - x * x * 3.7], [0, x * 7.5, 0]);
      s.cord(
        [
          [-0.014, -0.025, 0],
          [-0.014, 0.025, 0],
        ],
        0.0034,
      );
      s.cord(
        [
          [0.014, -0.025, 0],
          [0.014, 0.025, 0],
        ],
        0.0034,
      );
      for (const k of sides)
        s.cord(
          [
            [-0.014, k * 0.025, 0],
            [0.014, k * 0.025, 0],
          ],
          0.0034,
        );
    }
  }
  s.part(Joint.Head, '#282432', Finish.Rubber).oval([0, -0.021, -0.115], [0.148, 0.074, 0.064], 24, 10, 0.72);
  s.part(Joint.Head, o.hero ? '#753849' : '#2b486a', Finish.Lens);
  s.oval([0, -0.018, -0.128], [0.143, 0.059, 0.063], 28, 12, 0.76);
}

function plank(s: Surface, x: number, ski: boolean, hero: boolean, far: boolean) {
  const width = ski ? 0.053 : 0.157;
  const length = ski ? 0.918 : 0.828;
  // Sweep a thin rounded cross section down the board. Each slice follows
  // the tip rocker, including the interior of the deck and the underside.
  const cuts = far ? 10 : 36;
  function sheet(color: string, finish: Finish, center: number, thickness: number) {
    const profile: Ring[] = [];
    for (let i = 0; i <= cuts; i++) {
      const z = Math.sin(Math.PI * (i / cuts - 0.5)) * length;
      const end = Math.max(0, (Math.abs(z) - length + width) / width);
      const half = width * (0.864 + 0.155 * (z / length) ** 2) * Math.sqrt(Math.max(0.002, 1 - end * end));
      profile.push([z, half, thickness]);
    }
    s.part(Joint.Board, color, finish, [x, 0, 0]);
    s.rings(
      profile,
      far ? 6 : 12,
      (p) => {
        const rocker = 0.078 * Math.max(0, (Math.abs(p.y) / length - 0.68) / 0.32) ** 2;
        p.set(p.x, center - p.z + rocker, p.y);
        return 1;
      },
      0.26,
    );
  }
  sheet('#504857', Finish.Metal, 0.007, 0.007);
  sheet(hero ? '#e6d7c0' : ski ? '#f2ede4' : '#474554', Finish.Deck, 0.018, 0.006);
}

export function equipment(s: Surface, o: Outfit, far: boolean) {
  const ski = !o.isSnowboard;
  if (!ski) plank(s, 0, false, !!o.hero, far);
  for (const k of sides) {
    if (ski) plank(s, k * footX, true, false, far);
    const origin: XYZ = ski ? [k * footX, 0, 0] : [0.033, 0, -k * footZ];
    const yaw: XYZ = [0, ski ? 0 : Math.PI / 2 - k * 0.26, 0];
    // Boots, straps and highbacks share the board joint and cannot slide during flexion.
    s.part(Joint.Board, '#141723', Finish.Rubber, origin, yaw);
    s.oval([0, 0.085, -0.038], [0.066, 0.057, 0.149], far ? 8 : 16, 6, 0.48);
    s.oval([0, 0.156, 0.012], [0.067, 0.111, 0.077], far ? 8 : 12, 6, 0.58);
    if (!far) {
      s.part(Joint.Board, '#3a3842', Finish.Rubber, origin, yaw);
      s.oval([0, 0.052, -0.039], [0.071, 0.028, 0.155], 16, 6, 0.43);
      s.oval([0, 0.133, 0.09], [0.075, 0.102, 0.019], 12, 6, 0.56);
      // Tapered heel cup with inset padding and small metal ratchets.
      s.part(Joint.Board, '#262330', Finish.Rubber, origin, yaw);
      s.oval([0, 0.149, 0.103], [0.06, 0.071, 0.014], 12, 6, 0.66);
      s.part(Joint.Board, '#87756c', Finish.Metal, origin, yaw);
      for (const side of sides) s.oval([side * 0.055, 0.089, 0.105], [0.009, 0.009, 0.007], 8, 4);
      s.part(Joint.Board, '#6b6267', Finish.Rubber, origin, yaw);
      s.oval([0, 0.073, 0.106], [0.062, 0.009, 0.006], 12, 4, 0.5);
      s.part(Joint.Board, '#0e111a', Finish.Rubber, origin, yaw);
      s.oval([0, 0.044, -0.035], [0.075, 0.021, 0.162], 16, 6, 0.44);
      for (const z of [-0.133, -0.051]) {
        const y = z < -0.1 ? 0.13 : 0.182;
        s.part(Joint.Board, '#514d52', Finish.Rubber, origin, yaw);
        s.cord(
          [
            [-0.074, 0.063, z],
            [-0.06, y - 0.016, z],
            [0, y, z],
            [0.06, y - 0.016, z],
            [0.074, 0.063, z],
          ],
          0.018,
          0.018,
          8,
          0.56,
        );
        s.part(Joint.Board, '#ac9d91', Finish.Metal, origin, yaw);
        s.oval([-k * 0.063, y - 0.026, z], [0.014, 0.014, 0.021], 8, 5, 0.4);
      }
    }
    if (ski) {
      const hand = k < 0 ? Joint.RearHand : Joint.FrontHand;
      s.part(hand, '#303140', Finish.Metal);
      s.cord(
        [
          [0, 0.014, 0],
          [k * 0.18, -0.84, 0.87],
        ],
        0.012,
        0.006,
        6,
      );
      s.oval([k * 0.164, -0.76, 0.79], [0.052, 0.011, 0.052], 8, 4);
    }
  }
}
