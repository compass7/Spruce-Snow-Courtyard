import * as THREE from 'three';
import { createSeededRandom } from '../../utils/math';
import { getCourtyardHeight } from './courtyardHeight';

export const MAX_BURSTS = 3;
// Allocate the same height gradient to clumps, chips and dust at both quality levels.
const LEVELS = 6;
export const CLUMPS = (LEVELS * (LEVELS + 1)) / 2;
const HIGH = { chips: 9, dust: 20 };
const LOW = { chips: 4, dust: 10 };
export const MAX_FLAKES = MAX_BURSTS * CLUMPS * (HIGH.chips + HIGH.dust);

export function groupSnowTips(sources: THREE.Vector3[]) {
  if (!sources.length) return [];
  const heights = sources.map((p) => p.y);
  const bottom = Math.min(...heights);
  const span = Math.max(0.001, Math.max(...heights) - bottom);
  const bands = Array.from({ length: LEVELS }, () => [] as THREE.Vector3[]);
  for (const p of sources) {
    const level = Math.min(LEVELS - 1, Math.floor((LEVELS * (p.y - bottom)) / span));
    bands[level].push(p);
  }
  // Spread the release points around each tier, including the far side when the camera orbits.
  for (const band of bands) {
    band.sort((a, b) => Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z));
  }
  return bands;
}

export function releaseSnow(bands: THREE.Vector3[][], seed: number, low: boolean) {
  const rand = createSeededRandom(seed);
  const density = low ? LOW : HIGH;
  const particles = bands.flatMap((tips, level) => {
    if (!tips.length) return [];
    // A 1:2:3:4:5:6 split prevents the wider, denser bottom branches from dominating.
    const clumps = level + 1;
    const chips = clumps * density.chips;
    const dust = clumps * density.dust;
    const height = level / (LEVELS - 1);
    const offset = rand();
    return Array.from({ length: clumps + chips + dust }, (_, i) => {
      const clump = i < clumps,
        powder = i >= clumps + chips;
      const count = clump ? clumps : powder ? dust : chips;
      const index = clump ? i : powder ? i - clumps - chips : i - clumps;
      const fraction = (offset + (index + rand() * 0.65) / count) % 1;
      const origin = tips[Math.floor(fraction * tips.length)];
      const delay = 0.16 * (1 - height) + rand() * 0.065;
      const heading = Math.atan2(origin.x, origin.z) + (rand() - 0.5) * (powder ? 2.8 : 1.95);
      const speed = (0.52 + rand() * (clump ? 0.86 : 1.63)) * (0.84 + 0.45 * height);
      const size = clump
        ? 0.072 + 0.116 * rand()
        : powder
          ? 0.02 + 0.067 * rand()
          : 0.034 + 0.061 * rand();
      return {
        origin,
        clump,
        powder,
        size,
        phase: rand() * 6.28,
        delay: delay + rand() * (powder ? 0.44 : 0.19),
        life: powder ? 1.25 + rand() * 1.05 : clump ? 1.21 + rand() * 0.32 : 0.89 + rand() * 0.69,
        vx: Math.sin(heading) * speed,
        vz: Math.cos(heading) * speed,
        vy: (rand() - 0.42) * (clump ? 0.72 : 1.45),
        drag: clump ? 0.28 : powder ? 3.5 + rand() * 4.6 : 1.04 + rand() * 1.35,
        done: false,
      };
    });
  });
  return { particles, age: 0 };
}

export type SnowBurst = ReturnType<typeof releaseSnow>;
type Particle = SnowBurst['particles'][number];

// Closed-form gravity with linear drag. Powder reaches a much lower terminal speed than clumps.
export function sampleSnow(p: Particle, age: number, base: THREE.Vector3, out: THREE.Vector3) {
  const t = age - p.delay;
  if (p.done || t < 0) return 0;
  if (t >= p.life) {
    p.done = true;
    return 0;
  }
  const travel = (1 - Math.exp(-p.drag * t)) / p.drag;
  const drift = p.powder
    ? 0.26 * (t - travel) + 0.125 * (Math.sin(3 * t + p.phase) - Math.sin(p.phase))
    : 0;
  out.set(
    p.origin.x + p.vx * travel + drift,
    p.origin.y + p.vy * travel - (9.81 * (t - travel)) / p.drag,
    p.origin.z + p.vz * travel,
  );
  if (out.y < 1.8) {
    const floor = getCourtyardHeight(out.x + base.x, out.z + base.z) - base.y;
    if (out.y <= floor + p.size * 0.35) {
      p.done = true;
      return 0;
    }
  }
  return Math.min(1, t * 19, (p.life - t) / (p.powder ? 0.71 : 0.27));
}
