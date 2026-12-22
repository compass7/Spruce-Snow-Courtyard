import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { SKI_CONFIG, SKI_ZONES, type SkiZoneMeta } from '../../config/skiConfig';
import { createSeededRandom, smoothstep } from '../../utils/math';

const skiNoise = createNoise2D(createSeededRandom(778899));
const slopeTan = Math.tan(SKI_CONFIG.slopeAngleRad);

/**
 * Smooth S-curved mountain ridge centerline X(z).
 * Eases cleanly from 0 over the first 60m so launch always aligns straight ahead.
 */
export function getTrackCenterX(z: number): number {
  const dist = Math.max(0, -z);
  const ease = smoothstep(0, 65, dist);
  return (Math.sin(z * 0.0078) * 32 + Math.sin(z * 0.0175 + 1.35) * 14) * ease;
}

/** Derivative dX/dz of the S-curve spine (used to orient signs, gates, and track heading) */
export function getTrackHeadingYaw(z: number): number {
  const eps = 2.0;
  const dx = getTrackCenterX(z - eps) - getTrackCenterX(z + eps);
  return Math.atan2(-dx, eps * 2);
}

/**
 * Natural Cliff Drop geometry along the run (at ~190m, 570m, 950m... between checkpoints).
 * Returns cumulative drop offset + cornice lip boost for dramatic Riders Republic cliff launches!
 */
export function getCliffElevationDelta(z: number): { deltaY: number; isLip: boolean } {
  const dist = Math.max(0, -z);
  const period = SKI_CONFIG.cliffInterval; // 380m
  const firstCliff = 190;
  if (dist < firstCliff - 28) return { deltaY: 0, isLip: false };

  const shifted = dist - firstCliff;
  const completedCliffs = Math.floor(Math.max(0, shifted) / period);
  const local = ((shifted % period) + period) % period; // 0 = exact cliff lip!

  // Every past cliff permanently lowers the valley elevation by 13m for true verticality
  let drop = -completedCliffs * 13.0;
  let isLip = false;

  // Approach kick-up cornice right before the lip (period - 22 .. period)
  if (local > period - 22) {
    const t = (local - (period - 22)) / 22;
    drop += Math.pow(t, 1.8) * 2.4;
    if (local > period - 4) isLip = true;
  } else if (local < 26) {
    // Immediate steep cliff plunge past the lip!
    const t = smoothstep(0, 24, local);
    drop += (1 - t) * 2.4 - t * 13.0;
    if (local < 3.5) isLip = true;
  } else {
    drop -= 13.0;
  }

  return { deltaY: drop, isLip };
}

/** Returns current elevation zone metadata + continuous meadow blend factor (0..1) */
export function getSkiBiomeAtDistance(distance: number): {
  zone: SkiZoneMeta;
  meadowFactor: number;
  cliffFactor: number;
} {
  const cp = SKI_CONFIG.checkpointInterval;
  const rawZone = Math.max(0, distance / cp);
  const idx0 = Math.floor(rawZone) % SKI_ZONES.length;
  const idx1 = (idx0 + 1) % SKI_ZONES.length;
  const frac = rawZone - Math.floor(rawZone);

  // Smoothly cross-fade biome over the last 18% approaching each Christmas Tree Checkpoint
  const blend = smoothstep(0.82, 1.0, frac);
  const z0 = SKI_ZONES[idx0];
  const z1 = SKI_ZONES[idx1];

  return {
    zone: z0,
    meadowFactor: z0.meadowTarget * (1 - blend) + z1.meadowTarget * blend,
    cliffFactor: z0.cliffFactor * (1 - blend) + z1.cliffFactor * blend,
  };
}

/**
 * Deterministic high-verticality alpine slope elevation H(x, z).
 * Features:
 * - Steeper exhilarating alpine descent + dynamic pitch waves
 * - S-curved valley centerline with surfable banked berms on outer turns
 * - Periodic natural cliff drops with cornice launch lips
 */
export function getSkiHeight(x: number, z: number): number {
  const dist = Math.max(0, -z);
  const centerX = getTrackCenterX(z);
  const offset = x - centerX;
  const absOff = Math.abs(offset);

  // Steep alpine base descent + broad ridge waves
  const baseSlope = z * slopeTan + Math.sin(z * 0.014) * 3.8;

  // Natural cliff drops
  const { deltaY: cliffY } = getCliffElevationDelta(z);

  // Organic backcountry undulation
  const rolling =
    skiNoise(offset * 0.024, z * 0.015) * 2.2 +
    skiNoise(x * 0.055 + 4.1, z * 0.055 - 2.8) * 0.52;

  // Banked alpine half-pipe / canyon walls outside trackHalfWidth
  const bermStart = SKI_CONFIG.trackHalfWidth - 4;
  const bermEdge = Math.max(0, absOff - bermStart);
  const bermHeight = Math.pow(bermEdge * 0.135, 2.05) * 5.2;

  // Gentle sculpted bowl along the centerline for natural carving flow
  const centerBowl = Math.min(1.6, (offset * offset) * 0.0022);

  // Keep the very first 28m smooth for clean launch
  const startEase = smoothstep(0, 28, dist);

  return baseSlope + cliffY + (rolling + centerBowl) * (0.25 + 0.75 * startEase) + bermHeight;
}

const _nOut = new THREE.Vector3();

/** Finite-difference surface normal for aligning snowboard/skis to the mountain slope */
export function getSkiNormal(x: number, z: number, out = _nOut): THREE.Vector3 {
  const eps = 0.65;
  const hL = getSkiHeight(x - eps, z);
  const hR = getSkiHeight(x + eps, z);
  const hD = getSkiHeight(x, z - eps);
  const hU = getSkiHeight(x, z + eps);
  return out.set(hL - hR, 2 * eps, hD - hU).normalize();
}
