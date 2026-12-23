import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

let cachedBoughGeo: THREE.BufferGeometry | null = null;
let cachedSnowMantleGeo: THREE.BufferGeometry | null = null;

/**
 * LAYER 1 GEOMETRY — Volumetric 4-frond dark evergreen spruce bough spray.
 * Extends from origin (0,0,0) along +Z (length ≈ 1.12) with natural snow-weighted droop
 * and a graceful upturned tip.
 */
export function getVolumetricBoughGeometry(): THREE.BufferGeometry {
  if (cachedBoughGeo) return cachedBoughGeo;

  const createCurvedFrond = (
    rollAngle: number,
    pitchOffset: number,
    liftY: number,
    widthScale: number,
    droop: number,
  ) => {
    const geo = new THREE.PlaneGeometry(0.98 * widthScale, 1.12, 2, 3);
    geo.translate(0, 0.56, 0);
    geo.rotateX(Math.PI / 2 + pitchOffset);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const t = Math.max(0, Math.min(1, z / 1.12));
      const archY = Math.sin(t * Math.PI * 1.1) * (-droop) + Math.pow(t, 2.7) * 0.12 + liftY;
      const cupY = -Math.abs(x) * 0.18;
      const waveY = Math.sin(t * 14.0 + x * 6.0) * 0.022;
      pos.setXYZ(i, x, y + archY + cupY + waveY, z);
    }

    if (rollAngle !== 0) {
      geo.rotateZ(rollAngle);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const parts = [
    createCurvedFrond(0, 0.0, 0.0, 1.04, 0.18),
    createCurvedFrond(0.6, 0.04, 0.03, 0.92, 0.15),
    createCurvedFrond(-0.6, 0.04, 0.03, 0.92, 0.15),
    createCurvedFrond(0.06, -0.13, 0.07, 0.74, 0.1),
  ];

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  cachedBoughGeo = merged;
  return merged;
}

/**
 * LAYER 2 GEOMETRY — Bespoke Sculpted 3D Draped Snow-Mantle Blanket per Bough!
 * Unlike smooth spheres or flat 2D paint, this sculpted curved fan-blanket hugs the EXACT
 * drooping curve of a spruce bough (`z: 0.18 -> 1.06`), featuring:
 * - Thick plush domed snow crest along the center & upper face of the branch
 * - Organic scalloped multi-lobe side & tip overhangs draping over the dark pine needles below
 * - High-frequency craggy fresh-powder snow micro-relief
 * Pairs directly with `createCourtyardSnowMaterial('bough')` for Concept 01 & 02 fidelity!
 */
export function getDrapedSnowMantleGeometry(): THREE.BufferGeometry {
  if (cachedSnowMantleGeo) return cachedSnowMantleGeo;

  // Sculpted subdivided blanket mesh curved along the branch axis (+Z)
  // 6x2x7 preserves smooth organic pillow normals while cutting triangle count ~9.6x.
  const geo = new THREE.BoxGeometry(0.68, 0.18, 0.84, 6, 2, 7);
  // Position so blanket rests across the outer 75% of the branch (z: 0.20 -> 1.04)
  geo.translate(0, 0.09, 0.62);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const tZ = Math.max(0, Math.min(1, (z - 0.2) / 0.84)); // 0 inner -> 1 tip
    const nx = x / 0.34; // -1..1
    const ny = (y - 0.09) / 0.09; // -1 bottom -> +1 top

    // Soft organic fan envelope with rounded tip & base so zero rectangular box corners ever appear!
    const sinZ = Math.max(0.02, Math.sin(tZ * Math.PI));
    const fanWidth = Math.pow(sinZ, 0.58) * 0.94;
    const lobeScallop = 1.0 + 0.16 * Math.sin(tZ * Math.PI * 3.0 + Math.abs(nx) * 1.2);
    x *= fanWidth * lobeScallop;

    // Follow the exact drooping spruce bough arch underneath!
    const boughT = Math.max(0, Math.min(1, z / 1.12));
    const boughArchY = Math.sin(boughT * Math.PI * 1.1) * (-0.18) + Math.pow(boughT, 2.7) * 0.1;

    // Thickest fluffy snow pillow along center ridge, tapering softly at lateral & front draped lips
    const edgeDist = Math.min(1, Math.hypot(nx * 0.95, (tZ - 0.48) * 1.85));
    const pillowDome = Math.max(0, 1 - edgeDist * edgeDist) * 0.13;

    // High-frequency organic fresh-snow unevenness
    const crag =
      Math.sin(x * 16.0 + z * 13.0) * 0.026 +
      Math.cos(z * 21.0 - x * 14.0) * 0.018 +
      Math.sin((x + z) * 31.0) * 0.01;

    // Side & front tip gravity drape curving slightly downward over dark needles
    const drape = -Math.pow(Math.abs(nx), 1.8) * 0.095 - Math.pow(tZ, 3.0) * 0.065;

    if (ny > 0) {
      y = 0.04 + ny * (0.06 + pillowDome) + boughArchY + drape + crag;
    } else {
      y = 0.04 + ny * 0.025 + boughArchY + drape * 1.15;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  cachedSnowMantleGeo = geo;
  return cachedSnowMantleGeo;
}
