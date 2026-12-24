import { Finish, Joint, Pattern, Surface, footX, footZ, sides, type Ring, type XYZ } from './surface';
import type { Outfit } from './clothing';

const decks = {
  cat: { color: '#fff0d4', pattern: Pattern.Cream, binding: '#e6d3bf' },
  comet: { color: '#362053', pattern: Pattern.Stardust, binding: '#c194f1' },
  pine: { color: '#17483f', pattern: Pattern.Pinstripe, binding: '#45464a' },
  race: { color: '#22232d', pattern: Pattern.Carbon, binding: '#32323c' },
};

function plank(s: Surface, x: number, o: Outfit, far: boolean) {
  const ski = !o.isSnowboard;
  const deck = o.look && decks[o.look];
  const print = o.look === 'pine' && !ski ? Pattern.GoldRails : deck?.pattern;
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
    s.part(Joint.Board, color, finish, [x, 0, 0])
      .pattern(finish === Finish.Deck && print ? print : Pattern.None);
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
  sheet(deck ? deck.color : ski ? '#f2ede4' : '#474554', Finish.Deck, 0.018, 0.006);
}

export function equipment(s: Surface, o: Outfit, far: boolean) {
  const ski = !o.isSnowboard;
  const binding = o.look ? decks[o.look].binding : '#3a3842';
  if (!ski) plank(s, 0, o, far);
  for (const k of sides) {
    if (ski) plank(s, k * footX, o, far);
    const origin: XYZ = ski ? [k * footX, 0, 0] : [0.033, 0, -k * footZ];
    const yaw: XYZ = [0, ski ? 0 : Math.PI / 2 - k * 0.26, 0];
    // Boots, straps and highbacks share the board joint and cannot slide during flexion.
    s.part(Joint.Board, '#141723', Finish.Rubber, origin, yaw);
    s.oval([0, 0.085, -0.038], [0.066, 0.057, 0.149], far ? 8 : 16, 6, 0.48);
    s.oval([0, 0.156, 0.012], [0.067, 0.111, 0.077], far ? 8 : 12, 6, 0.58);
    if (!far) {
      s.part(Joint.Board, binding, Finish.Rubber, origin, yaw);
      s.oval([0, 0.052, -0.039], [0.071, 0.028, 0.155], 16, 6, 0.43);
      s.oval([0, 0.133, 0.09], [0.075, 0.102, 0.019], 12, 6, 0.56);
      if (o.look) {
        s.part(Joint.Board, ski ? '#c39f67' : binding, Finish.Metal, origin, yaw);
        for (const sign of sides) {
          s.cord([[sign * 0.073, 0.056, -0.121], [sign * 0.073, 0.079, 0.041],
            [sign * 0.061, 0.128, 0.111], [sign * 0.04, 0.199, 0.108]], 0.011, 0.006);
        }
        s.oval([0, 0.122, 0.118], [0.042, 0.008, 0.004], 12, 4, 0.5);
        if (ski) {
          s.part(Joint.Board, '#252a2e', Finish.Rubber, origin, yaw);
          s.oval([0, 0.058, 0.153], [0.045, 0.036, 0.059], 12, 6, 0.45);
          s.oval([0, 0.055, -0.201], [0.049, 0.029, 0.051], 12, 6, 0.48);
        }
      }
      // Tapered heel cup with inset padding and small metal ratchets.
      s.part(Joint.Board, '#262330', Finish.Rubber, origin, yaw);
      s.oval([0, 0.149, 0.103], [0.06, 0.071, 0.014], 12, 6, 0.66);
      s.part(Joint.Board, '#87756c', Finish.Metal, origin, yaw);
      for (const side of sides) s.oval([side * 0.055, 0.089, 0.105], [0.009, 0.009, 0.007], 8, 4);
      s.part(Joint.Board, binding, Finish.Rubber, origin, yaw);
      s.oval([0, 0.073, 0.106], [0.062, 0.009, 0.006], 12, 4, 0.5);
      s.part(Joint.Board, '#0e111a', Finish.Rubber, origin, yaw);
      s.oval([0, 0.044, -0.035], [0.075, 0.021, 0.162], 16, 6, 0.44);
      for (const z of [-0.133, -0.051]) {
        const y = z < -0.1 ? 0.13 : 0.182;
        s.part(Joint.Board, binding, Finish.Rubber, origin, yaw);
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
      s.oval([k * 0.164, -0.76, 0.79], [0.052, 0.011, 0.052], 10, 4);
      if (o.look) {
        s.part(hand, '#292423', Finish.Rubber);
        s.cord([[-k * 0.006, 0.033, -0.031], [k * 0.035, -0.164, 0.18]], 0.02, 0.014);
        s.part(hand, o.look === 'pine' ? '#dab37a' : o.jacketColor, Finish.Metal);
        s.cord([[k * 0.033, -0.152, 0.168], [k * 0.045, -0.205, 0.223]], 0.014, 0.011);
        s.cord([[k * 0.15, -0.7, 0.728], [k * 0.161, -0.749, 0.778]], 0.009, 0.008);
      }
    }
  }
}
