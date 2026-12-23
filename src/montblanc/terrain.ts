import * as THREE from 'three';
import {
  COURSE_LENGTH,
  FellowRiderSpec,
  FINISH_ELEVATION,
  ScrubCluster,
  SnowCannonPlacement,
  SUMMIT_ELEVATION,
  TrailLampPlacement,
} from './types';

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Sweeping Xinjiang / Altay Resort S-Curve Piste Centerline (X as a function of Z <= 0).
 * Wide, flowing, joyful carving arcs — never cramped or erratic!
 */
export function getCourseCenterX(z: number): number {
  const d = Math.max(0, -z);
  // Start straight facing the golden sunset horizon, then sweep into grand flowing S-curves
  const startEase = smoothstep(0, 120, d);
  return (
    startEase *
    (Math.sin(d * 0.0046) * 32.0 +
      Math.sin(d * 0.0105 + 0.65) * 14.0 +
      Math.cos(d * 0.0024) * 10.0 -
      10.0)
  );
}

/** Smooth analytical derivative dX/dZ for tangent alignment of B-netting, tracks & riders */
export function getCourseTangentX(z: number): number {
  const eps = 1.2;
  return (getCourseCenterX(z - eps) - getCourseCenterX(z + eps)) / (2 * eps);
}

/**
 * Half-width of the groomed resort piste between the left & right orange safety B-nets.
 * Generously wide (11.5m–15m half-width => 23m–30m total groomed width!) like Jiangjunshan / Altay!
 */
export function getPisteHalfWidth(z: number): number {
  const d = Math.max(0, -z);
  const summitWide = 14.5 * (1 - smoothstep(0, 380, d));
  const canyonNarrow = smoothstep(1250, 1550, d) * (1 - smoothstep(2050, 2320, d));
  const finishPlaza = smoothstep(2350, 2600, d) * 7.5;
  return 12.2 + summitWide * 0.28 - canyonNarrow * 2.1 + finishPlaza;
}

/**
 * Computes how deep into the twilight canyon valley shadow the current Z position is (0..1):
 * - Act 1 & Act 2 (0..1150m): 0.0 (Bathed in dreamy rosy-pink golden sunset sun!)
 * - Act 3 & Act 4 (1350..2600m): transitions smoothly to 1.0 (Cool lavender-blue twilight piste
 *   while high upper mountain ridges burn with fiery rose-pink "日照金山" Alpenglow!)
 */
export function getValleyShadeFactor(z: number): number {
  const d = Math.max(0, -z);
  return smoothstep(1080, 1460, d);
}

/**
 * Base vertical drop profile along the 2,600m resort run.
 * Gentle, super-enjoyable carving grade (~12°–17°) with smooth rolling terrain waves.
 */
export function getBaseSpineY(z: number): number {
  const d = Math.max(0, Math.min(COURSE_LENGTH + 180, -z));
  const t = d / COURSE_LENGTH;

  // Smooth continuous descent from y = 620m down to y = 115m
  let y = 620 - d * 0.194;

  // Fun gentle resort rollers & subtle steeper pitch in Act 2 for exhilarating carving speed
  y += Math.sin(d * 0.022) * 2.2 * (1 - smoothstep(2350, 2600, d));
  y += Math.sin(d * 0.052 + 0.9) * 0.65 * smoothstep(140, 320, d) * (1 - smoothstep(2320, 2550, d));

  // Level out smoothly at the Finish Sunset Lodge Plaza
  const finishFlat = smoothstep(2440, 2650, d);
  const finishTargetY = 620 - COURSE_LENGTH * 0.194;
  y = y * (1 - finishFlat * 0.72) + finishTargetY * (finishFlat * 0.72);
  void t;
  return y;
}

/**
 * Master Terrain Height Function for the Altay Sunset Snowboard Run:
 * - Wide, smooth corduroy-groomed piste floor with subtle banked curves
 * - Act 1/2: Open panoramic sunset ridge with rolling lower foothills outside the nets
 * - Act 3/4: Towering dramatic canyon snow walls rising cleanly outside the orange B-netting
 *   so the upper left/right ridges catch glowing fiery-pink "日照金山" Alpenglow!
 */
export function getTerrainHeight(x: number, z: number): number {
  const cx = getCourseCenterX(z);
  const dx = x - cx;
  const absDx = Math.abs(dx);
  const halfW = getPisteHalfWidth(z);
  const d = Math.max(0, -z);

  const spineY = getBaseSpineY(z);

  // Subtle natural banked berm inside the groomed piste on S-curves (feels amazing when carving!)
  const curveSign = Math.sin(d * 0.0046);
  const inPisteT = Math.min(1, absDx / halfW);
  const pisteCup = Math.pow(inPisteT, 2.2) * 0.55;
  const bankTilt = (dx / halfW) * curveSign * 0.45 * (1 - smoothstep(0.85, 1.15, inPisteT));

  // Soft snow-bank shoulder & groomer-pushed berm hugging the orange B-netting edge
  const edgeOffset = Math.max(0, absDx - halfW);
  const bermDist = (absDx - (halfW + 0.55)) / 1.95;
  const bermWave = 0.78 + 0.22 * Math.sin(z * 0.075 + Math.sign(dx) * 1.4);
  const snowBerm = Math.exp(-bermDist * bermDist) * 0.34 * bermWave;

  // Act 1 & 2 (0..1150m): open sunlit summit slopes gently rolling away on both sides
  // Act 3 & 4 (1150..2400m): dramatic sweeping Altay canyon mountain walls rising up on left & right!
  const canyonFactor = smoothstep(920, 1480, d) * (1 - smoothstep(2350, 2650, d));

  // Left ridge rises prominently in Act 3 to catch fiery pink sunset Alpenglow ("日照金山" like frame 05 & 06!)
  const leftBoost = dx < 0 ? 1.25 : 0.92;
  const wallRise =
    Math.pow(Math.min(1, edgeOffset / 88), 1.48) *
    (7.5 + canyonFactor * 52.0 * leftBoost);

  // Outer panoramic summit drop-off in Act 1/2 so distant rolling sunset mountains shine wide open!
  const summitDrop =
    (1 - canyonFactor) *
    Math.pow(Math.min(1, edgeOffset / 75), 1.35) *
    (dx > 0 ? -16.0 : -9.0);

  // Natural wind-sculpted alpine snowdrift undulations outside the groomed piste
  const hillNoise =
    smoothstep(0, 12, edgeOffset) *
    (Math.sin(x * 0.042 + z * 0.031) * 3.6 +
      Math.cos(x * 0.088 - z * 0.065) * 1.55 +
      Math.sin((x - z * 0.6) * 0.16) * 0.52);

  return spineY + pisteCup + bankTilt + snowBerm + wallRise + summitDrop + hillNoise;
}

/** Computes smooth surface normal at (x, z) via finite differences */
export function getTerrainNormal(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  const eps = 0.85;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);
  return out.set(hL - hR, 2 * eps, hD - hU).normalize();
}

/** Maps world Z to real displayed altitude (2,850m Summit -> 1,560m Valley Lodge) */
export function getRealAltitudeMeters(z: number): number {
  const frac = Math.max(0, Math.min(1, -z / COURSE_LENGTH));
  return Math.round(SUMMIT_ELEVATION - frac * (SUMMIT_ELEVATION - FINISH_ELEVATION));
}

// =============================================================================
// DETERMINISTIC RESORT FACILITIES & LIVELY AI FELLOW RIDERS
// =============================================================================

let cachedCannons: SnowCannonPlacement[] | null = null;
let cachedRiders: FellowRiderSpec[] | null = null;
let cachedScrubs: ScrubCluster[] | null = null;
let cachedLamps: TrailLampPlacement[] | null = null;

/** Working backlit misting resort snow cannons along Act 1 & Act 2 (first one visible right from Summit Launch!) */
export function getSnowCannons(): SnowCannonPlacement[] {
  if (cachedCannons) return cachedCannons;
  const zs = [-92, -390, -820];
  cachedCannons = zs.map((z, idx) => {
    const cx = getCourseCenterX(z);
    const hw = getPisteHalfWidth(z);
    const side: 'left' | 'right' = idx === 1 ? 'left' : 'right';
    const x = cx + (side === 'right' ? hw + 1.4 : -(hw + 1.4));
    return {
      id: `cannon-${idx}`,
      x,
      z,
      side,
      aimX: side === 'right' ? -1 : 1,
    };
  });
  return cachedCannons;
}

/** 22 colorful fellow AI snowboarders & skiers weaving gracefully down the 2,600m piste! */
export function getFellowRiders(): FellowRiderSpec[] {
  if (cachedRiders) return cachedRiders;
  const rng = seededRand(20261221);
  const jackets = ['#d92b3a', '#1d4ed8', '#f59e0b', '#10b981', '#ec4899', '#1f2937', '#f97316', '#f8fafc'];
  const pants = ['#1e293b', '#334155', '#0f172a', '#475569', '#1e3a5f'];
  const helmets = ['#ffffff', '#1e293b', '#f43f5e', '#fde047', '#38bdf8'];

  const list: FellowRiderSpec[] = [];
  // First 3 lively fellow riders positioned right ahead of summit launch (matches Concept 03 & frame 01!)
  const leadStarts = [-36, -62, -92];
  const leadOffsets = [0.22, -0.18, 0.44];
  for (let i = 0; i < 24; i++) {
    const startZ = i < 3 ? leadStarts[i] : -(135 + (i - 3) * 105 + rng() * 42);
    list.push({
      id: `rider-${i}`,
      startZ,
      baseOffsetRatio: i < 3 ? leadOffsets[i] : (rng() - 0.5) * 1.15,
      weaveAmp: 2.2 + rng() * 3.4,
      weaveFreq: 0.42 + rng() * 0.45,
      phase: rng() * Math.PI * 2,
      speedMs: 7.5 + rng() * 5.2,
      jacketColor: jackets[i % jackets.length],
      pantsColor: pants[i % pants.length],
      helmetColor: helmets[i % helmets.length],
      isSnowboard: i % 3 !== 0,
    });
  }
  cachedRiders = list;
  return cachedRiders;
}

/**
 * Authentic Altay / Xinjiang speckled dark winter scrub bushes & rocky outcrops
 * scattered across the outer snow slopes beyond the orange B-netting (matches frames 05, 06, 08!).
 */
export function getHillsideScrubs(): ScrubCluster[] {
  if (cachedScrubs) return cachedScrubs;
  const rng = seededRand(90210);
  const items: ScrubCluster[] = [];

  for (let i = 0; i < 420; i++) {
    const z = -(40 + rng() * (COURSE_LENGTH - 60));
    const cx = getCourseCenterX(z);
    const hw = getPisteHalfWidth(z);
    const side = rng() > 0.5 ? 1 : -1;
    // Always strictly outside the orange safety B-netting!
    const offset = hw + 4.5 + Math.pow(rng(), 0.78) * 62;
    const x = cx + side * offset;
    const s = 0.65 + rng() * 2.1;
    items.push({
      x,
      z,
      scaleX: s * (0.9 + rng() * 0.7),
      scaleY: s * (0.45 + rng() * 0.55),
      scaleZ: s * (0.9 + rng() * 0.7),
      rotY: rng() * Math.PI * 2,
      isRock: rng() < 0.45,
    });
  }
  cachedScrubs = items;
  return cachedScrubs;
}

/** Warm resort snow-trail lamps lining Act 4 (2,000m..2,600m) leading into the Sunset Lodge finish! */
export function getTrailLamps(): TrailLampPlacement[] {
  if (cachedLamps) return cachedLamps;
  const lamps: TrailLampPlacement[] = [];
  for (let d = 1960; d <= COURSE_LENGTH; d += 52) {
    const z = -d;
    const cx = getCourseCenterX(z);
    const hw = getPisteHalfWidth(z);
    lamps.push({ x: cx - hw - 1.2, z, side: 'left' });
    lamps.push({ x: cx + hw + 1.2, z, side: 'right' });
  }
  cachedLamps = lamps;
  return cachedLamps;
}
