import * as THREE from 'three';
import {
  COURSE_LENGTH,
  FellowRiderSpec,
  FINISH_ELEVATION,
  GiftKind,
  JumpRampSpec,
  ScrubCluster,
  SlopeGiftSpec,
  SlopePedestrianSpec,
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

/** Casual resort skiers distributed mid-to-lower slope; the summit start zone stays strictly solo. */
export function getFellowRiders(): FellowRiderSpec[] {
  if (cachedRiders) return cachedRiders;
  const rng = seededRand(20261221);
  const outfits = [
    ['#ef3932', '#30303b', '#e9e4df'],
    ['#1976da', '#b63642', '#202a42'],
    ['#336caa', '#dc842a', '#273142'],
    ['#e9a638', '#293246', '#efeee5'],
    ['#189a97', '#232744', '#b2ccd4'],
    ['#993e5b', '#32425d', '#25243b'],
  ];
  const list: FellowRiderSpec[] = [];
  for (let i = 0; i < 20; i++) {
    const style = (i + 3) % outfits.length;
    const [jacketColor, pantsColor, helmetColor] = outfits[style];
    list.push({
      id: `rider-${i}`,
      // First fellow skier begins well beyond the summit launch camera (>235m ahead)
      // so starting is 100% solo with zero pop-in upon launch.
      startZ: -(245 + i * 108 + rng() * 34),
      baseOffsetRatio: (rng() - 0.5) * 1.12,
      weaveAmp: 1.8 + rng() * 3.1,
      weaveFreq: 0.46 + rng() * 0.43,
      phase: rng() * Math.PI * 2,
      speedMs: 7.5 + rng() * 5.2,
      jacketColor,
      pantsColor,
      helmetColor,
      isSnowboard: style % 3 !== 1,
      backpack: style % 3 === 2,
    });
  }
  cachedRiders = list;
  return cachedRiders;
}

// Shared by rendering, trails and overtake checks. An idle or paused run never advances.
export function riderZ(r: FellowRiderSpec, seconds: number) {
  return -((-r.startZ + seconds * r.speedMs) % (COURSE_LENGTH + 24));
}

export function riderX(r: FellowRiderSpec, seconds: number, z: number) {
  const hw = getPisteHalfWidth(z);
  const weave = Math.sin(seconds * r.weaveFreq + r.phase) * r.weaveAmp;
  return getCourseCenterX(z) + THREE.MathUtils.clamp(r.baseOffsetRatio * hw + weave, -hw + 2.2, hw - 2.2);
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

// =============================================================================
// INTERACTIVE PLAYABILITY: JUMP RAMPS, CHRISTMAS GIFTS & SLOPE PEDESTRIANS
// =============================================================================

let cachedRamps: JumpRampSpec[] | null = null;
let cachedGifts: SlopeGiftSpec[] | null = null;
let cachedPedestrians: SlopePedestrianSpec[] | null = null;

export function getJumpRamps(): JumpRampSpec[] {
  if (cachedRamps) return cachedRamps;
  const defs: { z: number; offsetRatio: number; tier: 'medium' | 'big' }[] = [
    { z: -175, offsetRatio: 0.16, tier: 'medium' },
    { z: -435, offsetRatio: -0.18, tier: 'medium' },
    { z: -720, offsetRatio: -0.12, tier: 'medium' },
    { z: -985, offsetRatio: 0.04, tier: 'big' },
    { z: -1235, offsetRatio: 0.2, tier: 'medium' },
    { z: -1485, offsetRatio: 0.0, tier: 'big' },
    { z: -1725, offsetRatio: -0.18, tier: 'medium' },
    { z: -1945, offsetRatio: 0.14, tier: 'big' },
    { z: -2165, offsetRatio: -0.1, tier: 'medium' },
    { z: -2355, offsetRatio: 0.06, tier: 'big' },
    { z: -2495, offsetRatio: 0.0, tier: 'big' },
  ];

  cachedRamps = defs.map((def, idx) => {
    const cx = getCourseCenterX(def.z);
    const hw = getPisteHalfWidth(def.z);
    const tanX = getCourseTangentX(def.z);
    const yaw = Math.atan2(-tanX, 1);
    const isBig = def.tier === 'big';
    return {
      id: `ramp-${idx}`,
      z: def.z,
      x: cx + def.offsetRatio * hw,
      yaw,
      width: isBig ? 7.2 : 5.8,
      length: isBig ? 14.5 : 11.2,
      height: isBig ? 2.65 : 1.75,
      launchVy: isBig ? 13.4 : 10.6,
      tier: def.tier,
    };
  });
  return cachedRamps;
}

export interface RampSample {
  ramp: JumpRampSpec;
  heightOffset: number;
  u: number;
  slopePitch: number;
}

export function sampleRampSurface(x: number, z: number): RampSample | null {
  const ramps = getJumpRamps();
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    if (z < r.z - 2.0 || z > r.z + r.length + 3.0) continue;

    const fx = -Math.sin(r.yaw);
    const fz = -Math.cos(r.yaw);
    const rx = Math.cos(r.yaw);
    const rz = -Math.sin(r.yaw);

    const dx = x - r.x;
    const dz = z - r.z;
    const along = dx * fx + dz * fz;
    if (along < -r.length || along > 0.35) continue;

    const lat = dx * rx + dz * rz;
    const halfW = r.width * 0.5;
    if (Math.abs(lat) > halfW) continue;

    const u = THREE.MathUtils.clamp((along + r.length) / r.length, 0, 1);
    const edgeT = Math.abs(lat) / halfW;
    const lateralBlend = 1 - smoothstep(0.84, 1.0, edgeT);
    const profile = Math.pow(u, 1.62);
    const heightOffset = profile * r.height * lateralBlend;
    const dHdAlong = (1.62 * Math.pow(Math.max(0.02, u), 0.62) * r.height) / r.length;

    return {
      ramp: r,
      heightOffset,
      u,
      slopePitch: Math.atan(dHdAlong * lateralBlend),
    };
  }
  return null;
}

export function getSlopeGifts(): SlopeGiftSpec[] {
  if (cachedGifts) return cachedGifts;
  const list: SlopeGiftSpec[] = [];
  let seq = 0;

  const pushGroundGift = (z: number, offsetRatio: number, kind: GiftKind, points: number) => {
    const cx = getCourseCenterX(z);
    const hw = getPisteHalfWidth(z);
    const x = cx + THREE.MathUtils.clamp(offsetRatio, -0.72, 0.72) * hw;
    const groundY = getTerrainHeight(x, z);
    list.push({
      id: `gift-${seq++}`,
      x,
      y: groundY + 0.98,
      z,
      kind,
      points,
    });
  };

  const carvingArcs: { startZ: number; count: number; stepZ: number; startRatio: number; endRatio: number }[] = [
    { startZ: -62, count: 4, stepZ: 16, startRatio: -0.25, endRatio: 0.12 },
    { startZ: -255, count: 4, stepZ: 17, startRatio: 0.34, endRatio: -0.24 },
    { startZ: -520, count: 4, stepZ: 17, startRatio: -0.35, endRatio: 0.25 },
    { startZ: -635, count: 3, stepZ: 16, startRatio: 0.28, endRatio: -0.1 },
    { startZ: -815, count: 4, stepZ: 17, startRatio: -0.34, endRatio: 0.32 },
    { startZ: -1095, count: 4, stepZ: 16, startRatio: 0.32, endRatio: -0.22 },
    { startZ: -1340, count: 4, stepZ: 17, startRatio: -0.28, endRatio: 0.22 },
    { startZ: -1595, count: 3, stepZ: 17, startRatio: 0.24, endRatio: -0.24 },
    { startZ: -1820, count: 4, stepZ: 16, startRatio: -0.28, endRatio: 0.2 },
    { startZ: -2045, count: 4, stepZ: 16, startRatio: 0.22, endRatio: -0.2 },
    { startZ: -2245, count: 3, stepZ: 16, startRatio: -0.18, endRatio: 0.16 },
  ];

  for (const arc of carvingArcs) {
    for (let i = 0; i < arc.count; i++) {
      const t = arc.count > 1 ? i / (arc.count - 1) : 0.5;
      const z = arc.startZ - i * arc.stepZ;
      const ratio = THREE.MathUtils.lerp(arc.startRatio, arc.endRatio, t);
      pushGroundGift(z, ratio, 'regular', 120);
    }
  }

  const ramps = getJumpRamps();
  const cruiseSpeed = 20.5;
  const gravity = 15.2;
  ramps.forEach((ramp, rIdx) => {
    const fx = -Math.sin(ramp.yaw);
    const fz = -Math.cos(ramp.yaw);
    const lipBaseY = getTerrainHeight(ramp.x, ramp.z) + ramp.height;
    const dists = ramp.tier === 'big' ? [10.5, 19.0, 27.5] : rIdx % 2 === 0 ? [9.5, 16.5] : [12.0];

    for (const dist of dists) {
      const gx = ramp.x + fx * dist;
      const gz = ramp.z + fz * dist;
      const tFlight = dist / cruiseSpeed;
      const arcY = lipBaseY + ramp.launchVy * tFlight - 0.5 * gravity * tFlight * tFlight - 0.2;
      const groundY = getTerrainHeight(gx, gz);
      list.push({
        id: `gift-${seq++}`,
        x: gx,
        y: Math.max(groundY + 1.5, arcY),
        z: gz,
        kind: 'aerial',
        points: 260,
        rampId: ramp.id,
      });
    }
  });

  const specials: { z: number; ratio: number; kind: 'boost' | 'magnet' | 'shield' }[] = [
    { z: -325, ratio: 0.08, kind: 'boost' },
    { z: -485, ratio: -0.22, kind: 'shield' },
    { z: -600, ratio: 0.18, kind: 'magnet' },
    { z: -900, ratio: -0.16, kind: 'boost' },
    { z: -1160, ratio: 0.14, kind: 'shield' },
    { z: -1395, ratio: -0.1, kind: 'magnet' },
    { z: -1655, ratio: 0.2, kind: 'boost' },
    { z: -1875, ratio: -0.15, kind: 'shield' },
    { z: -2095, ratio: 0.12, kind: 'magnet' },
    { z: -2295, ratio: -0.05, kind: 'boost' },
  ];

  for (const sp of specials) {
    pushGroundGift(sp.z, sp.ratio, sp.kind, 220);
  }

  cachedGifts = list;
  return cachedGifts;
}

export function getSlopePedestrians(): SlopePedestrianSpec[] {
  if (cachedPedestrians) return cachedPedestrians;
  const defs: Omit<SlopePedestrianSpec, 'id'>[] = [
    { z: -290, centerOffsetRatio: -0.34, patrolHalfSpan: 2.6, speed: 1.05, phase: 0.3, jacketColor: '#d96b43', pantsColor: '#2e3444', hatColor: '#f3e5ce', prop: 'skis' },
    { z: -575, centerOffsetRatio: 0.32, patrolHalfSpan: 0, speed: 0, phase: 1.1, jacketColor: '#3f7c8a', pantsColor: '#2a303d', hatColor: '#e2a944', prop: 'camera' },
    { z: -865, centerOffsetRatio: 0.28, patrolHalfSpan: 3.0, speed: 1.15, phase: 2.4, jacketColor: '#b83e54', pantsColor: '#313646', hatColor: '#efe6d8', prop: 'board' },
    { z: -1130, centerOffsetRatio: -0.26, patrolHalfSpan: 2.8, speed: 1.1, phase: 0.9, jacketColor: '#e29e38', pantsColor: '#283142', hatColor: '#2b3d59', prop: 'skis' },
    { z: -1370, centerOffsetRatio: 0.24, patrolHalfSpan: 2.4, speed: 1.0, phase: 4.1, jacketColor: '#4c72a8', pantsColor: '#292e3b', hatColor: '#d9534f', prop: 'board' },
    { z: -1625, centerOffsetRatio: -0.22, patrolHalfSpan: 3.1, speed: 1.2, phase: 1.8, jacketColor: '#2f8a78', pantsColor: '#293242', hatColor: '#f2dec0', prop: 'skis' },
    { z: -1855, centerOffsetRatio: 0.22, patrolHalfSpan: 2.5, speed: 1.05, phase: 3.3, jacketColor: '#c95c48', pantsColor: '#2d3342', hatColor: '#324861', prop: 'camera' },
    { z: -2075, centerOffsetRatio: -0.24, patrolHalfSpan: 2.9, speed: 1.15, phase: 0.6, jacketColor: '#8d4c68', pantsColor: '#2d3240', hatColor: '#f4e8d2', prop: 'board' },
    { z: -2260, centerOffsetRatio: 0.26, patrolHalfSpan: 2.6, speed: 1.1, phase: 2.7, jacketColor: '#d48d3b', pantsColor: '#2a3140', hatColor: '#b83b36', prop: 'skis' },
    { z: -2425, centerOffsetRatio: -0.28, patrolHalfSpan: 0, speed: 0, phase: 4.6, jacketColor: '#457b9d', pantsColor: '#2c3342', hatColor: '#f1e3cc', prop: 'camera' },
  ];

  cachedPedestrians = defs.map((d, idx) => ({
    id: `ped-${idx}`,
    ...d,
  }));
  return cachedPedestrians;
}

export function pedestrianPos(
  p: SlopePedestrianSpec,
  seconds: number,
): { x: number; z: number; headingY: number; walkCycle: number } {
  const cx = getCourseCenterX(p.z);
  const hw = getPisteHalfWidth(p.z);
  const baseX = cx + p.centerOffsetRatio * hw;
  if (p.patrolHalfSpan <= 0.01 || p.speed <= 0.01) {
    const facing = p.centerOffsetRatio > 0 ? -Math.PI * 0.55 : Math.PI * 0.55;
    return { x: baseX, z: p.z, headingY: facing, walkCycle: 0 };
  }
  const omega = p.speed / Math.max(1.2, p.patrolHalfSpan);
  const theta = seconds * omega + p.phase;
  const offset = Math.sin(theta) * p.patrolHalfSpan;
  const vx = Math.cos(theta) * p.patrolHalfSpan * omega;
  const x = THREE.MathUtils.clamp(baseX + offset, cx - hw + 2.0, cx + hw - 2.0);
  const headingY = vx >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
  return { x, z: p.z, headingY, walkCycle: seconds * p.speed * 4.5 + p.phase };
}
