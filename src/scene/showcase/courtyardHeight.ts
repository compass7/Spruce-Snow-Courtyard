import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { createSeededRandom, smoothstep } from '../../utils/math';

const noise2D = createNoise2D(createSeededRandom(20261221));

// Plan view — the spruce trunk, pitched pavilion and open pergola share one row.
export const treeRowZ = -2.2;
export const treeX = 4.65;
const gazeboX = treeX + 5.93;
// Both structures share the same post spacing and snow-covered roof footprint.
export const postX = 1.86, postZ = 1.49;
export const roofHalfWidth = 2.46, roofHalfDepth = 2.13;
export const rightFenceX = 20.3;
const pergolaX = rightFenceX - postX;
// Center the bench on the courtyard side of the fence linking the two buildings.
export const benchOffset = new THREE.Vector2((gazeboX - pergolaX) / 2, postZ + 1.05);
export const benchLength = 2.56;
export const leftSpruce = new THREE.Vector2(-4.45, 1.05);
export const fenceZ = 10.6;
export const frontFenceLeftX = -16.75;
export const frontFenceRightX = 19.1;
export const rearGateZ = -35.6;
export const rearGateGround = 0.12;
export const gatePostX = 2.36;
export const pathFlare = gatePostX - 1.65;

// Both gates share the same straight centerline and flared approach.
export function pathExtraWidth(z: number) {
  return pathFlare * (smoothstep(0, 7, z) + smoothstep(rearGateZ + 8, rearGateZ + 1, z));
}

// Signed distance across the cleared lane. Both the packed snow and the
// displaced berm follow this edge, including small bites left by the shovel.
export function pathEdge(x: number, z: number) {
  const wander = 0.21 * noise2D(z * 0.13, 17.3);
  return Math.abs(x - wander) - 0.96 - 0.77 * pathExtraWidth(z)
    + 0.134 * noise2D(x * 0.32, z * 0.29) + 0.033 * noise2D(x * 1.3, z * 1.6);
}

const bell = (d: number) => Math.exp(-d * d);

function undisturbedHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);

  const softRoll =
    noise2D(x * 0.036, z * 0.036) * 0.54 +
    noise2D(x * 0.095 + 7.1, z * 0.095 - 3.4) * 0.2 +
    noise2D(x * 0.28 - 4.2, z * 0.28 + 9.6) * 0.06;

  const dxPath = Math.abs(x);
  const edge = pathEdge(x, z);
  const pathZMask = smoothstep(20, 14.5, z) * smoothstep(rearGateZ - 10, rearGateZ - 4, z);
  const troughMask = smoothstep(0.62, -0.46, edge) * pathZMask;
  const pathRelief = (noise2D(x * 1.6, z * 1.2) * 0.014
    + noise2D(x * 4.1, z * 3.3) * 0.007) * troughMask;

  // Feather the cut into a lower, wider bank on the approach to the gate.
  const entrance = smoothstep(-3, 8, z) * smoothstep(17, 12, z) * smoothstep(8, 3.8, dxPath);
  const bankZMask = smoothstep(14, 9.6, z) * smoothstep(rearGateZ + 2, rearGateZ + 7, z)
    * (0.28 + 0.72 * smoothstep(-6, 2, z));
  // A drift spreads beyond the shovel marks. Keep the long crest independent
  // of individual nicks in the lane so they don't turn into parallel ribs.
  const swell = noise2D(x * 0.31 + 2.1, z * 0.23 - 5.3);
  const shoulder = noise2D(x * 0.19 - 1.2, z * 0.19 + 7.4);
  const crest = dxPath - 1.98 - 0.77 * pathExtraWidth(z) - 0.29 * shoulder - 0.16 * swell;
  const profile = bell(crest / (crest < 0 ? 0.94 + 0.14 * shoulder : 1.59));
  const roll = noise2D(x * 0.59 + z * 0.19, z * 0.74);
  const clumps = noise2D(x * 1.31 - z * 0.51, z * 1.76);
  const crust = noise2D(x * 4.2, z * 4.6);
  const bankHeight = (x > 0 ? 0.66 : 0.55) * (1 - 0.31 * smoothstep(2, 11, z));
  const gateApproach = entrance * bell((z - fenceZ) / 2.3);
  const bank = bankHeight * (1 - 0.57 * entrance) + 0.118 * swell + 0.056 * roll;
  const snowBanks = bankZMask * (profile * bank * (1 - 0.28 * gateApproach)
    + bell((edge - 0.21) / 0.42) * (0.057 + 0.051 * clumps + 0.012 * crust));
  const frontFenceEndMask = x < 0
    ? smoothstep(frontFenceLeftX - 0.9, frontFenceLeftX + 0.4, x)
    : smoothstep(frontFenceRightX + 0.9, frontFenceRightX - 0.4, x);
  const fenceDrift = bell((z - fenceZ) / 1.58)
    * smoothstep(gatePostX - 0.28, gatePostX + 0.72, dxPath)
    * frontFenceEndMask
    * (0.4 - 0.176 * entrance + 0.061 * roll + 0.024 * clumps);

  // Level terrace for the Hero Gazebo & Pergola area
  const gazeboDist = Math.hypot((x - gazeboX - 0.32) / 5.4, (z - treeRowZ - 0.7) / 3.4);
  const gazeboFlat = Math.exp(-gazeboDist * gazeboDist * 1.6);

  // Keep the clearing under the trunk, off the walking lane.
  const treeDist = Math.hypot((x - treeX) / 2.8, (z - treeRowZ) / 2.8);
  const treePad = Math.exp(-treeDist * treeDist * 1.8);

  // Level pads for alpine chalets
  const chalet1Flat = Math.exp(-Math.pow(Math.hypot(x + 10.6, z + 11.4) / 7.2, 2.0));
  const chalet2Flat = Math.exp(-Math.pow(Math.hypot(x + 19.8, z + 23.0) / 7.2, 2.0));
  const chalet3Flat = Math.exp(-Math.pow(Math.hypot(x - 17.0, z + 20.5) / 7.2, 2.0));
  const chaletFlat = Math.min(1, chalet1Flat + chalet2Flat + chalet3Flat);

  // Subtle distant snowy valley horizon
  const farBlend = smoothstep(54, 118, r);
  const subtleFarHills = (0.5 + 0.5 * noise2D(x * 0.02 + 2.4, z * 0.02 - 4.1)) * 3.4 * farBlend;

  const flatBlend = Math.min(1, gazeboFlat * 0.85 + treePad * 0.72 + chaletFlat * 0.85);
  let y = 0.25 + softRoll * (1 - flatBlend * 0.82) * (1 - troughMask * 0.82);
  // Wind-packed ripples die out at the deck and under the gifts.
  const drift = 0.077 * noise2D(x * 0.42 - z * 0.22, z * 0.51) + 0.037 * roll
    + 0.013 * clumps + 0.004 * crust;
  y = THREE.MathUtils.lerp(y, 0.29, entrance * 0.58);
  y += drift * smoothstep(30, 13, r) * (1 - flatBlend) * (1 - troughMask);
  y += snowBanks * (1 - gazeboFlat * 0.72) + fenceDrift;
  y = y * (1 - troughMask * 0.9) + 0.04 * troughMask + pathRelief;

  y = y * (1 - gazeboFlat * 0.65) + 0.32 * (gazeboFlat * 0.65);
  y = y * (1 - treePad * 0.55) + 0.28 * (treePad * 0.55);

  // Feather the downhill end of the terrace into the surrounding snow.
  const dx = Math.max(0, Math.abs(x - pergolaX) - (postX + 0.27));
  const dz = Math.max(0, Math.abs(z - treeRowZ - 0.38) - (postZ + 0.68));
  const terrace = 1 - THREE.MathUtils.smoothstep(Math.hypot(dx, dz), 0, 2.5);
  y = THREE.MathUtils.lerp(y, 0.255, terrace * 0.91);
  // Keep the full outward swing of both leaves clear of the rolling snow.
  const apron = smoothstep(4.6, 3.1, dxPath) * smoothstep(4.9, 2.8, Math.abs(z - rearGateZ + 1));
  y = THREE.MathUtils.lerp(y, rearGateGround, apron);
  y += subtleFarHills;
  return y;
}

// Measure the slope before piling up snow, so the drift never lifts the figure.
const snowmanX = -9.35, snowmanZ = 4.15;
export const snowmanBase = new THREE.Vector3(snowmanX, undisturbedHeight(snowmanX, snowmanZ), snowmanZ);
export const snowmanScale = 1.16;
export const bottomBall = { radius: 0.735, height: 0.68, centerY: 0.46 };

export function getCourtyardHeight(x: number, z: number) {
  const ground = undisturbedHeight(x, z);
  const u = (x - snowmanBase.x) / snowmanScale, v = (z - snowmanBase.z) / snowmanScale;
  if (Math.abs(u) > 1.65 || Math.abs(v) > 1.65) return ground;
  const r = Math.hypot(u, v);
  if (r >= 1.65) return ground;

  // A packed seat on the slope, with loose snow pushed further out on the downhill side.
  const swell = noise2D(1.35 * u, 1.35 * v);
  const crust = noise2D(3.45 * u, 3.45 * v);
  const seat = smoothstep(1.38, 0.5, r);
  const bed = THREE.MathUtils.lerp(ground, snowmanBase.y, 0.72 * seat);
  const spread = r - 0.072 * swell - 0.06 * v;
  const skirt = smoothstep(1.5, 0.55, spread);
  const ridge = bell((spread - bottomBall.radius) / 0.23);
  const powder = skirt * (0.145 + 0.033 * swell + 0.006 * crust)
    + ridge * (0.037 + 0.029 * swell + 0.009 * crust);
  return bed + snowmanScale * powder * smoothstep(1.65, 1.3, r);
}

// Shared by the timber frames and the terrain lighting.
export const treeBase = new THREE.Vector3(treeX, getCourtyardHeight(treeX, treeRowZ), treeRowZ);
export const gazeboCenter = new THREE.Vector3(gazeboX, getCourtyardHeight(gazeboX, treeRowZ) - 0.085, treeRowZ);
export const pergolaCenter = new THREE.Vector3(pergolaX, getCourtyardHeight(pergolaX, treeRowZ), treeRowZ);
// Use one level hinge line across the two uneven snowbanks at the entrance.
export const frontGateGround = (
  getCourtyardHeight(-gatePostX, fenceZ) + getCourtyardHeight(gatePostX, fenceZ)
) / 2;
