import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getJumpRamps,
  getSlopeGifts,
  getSlopePedestrians,
  getTerrainHeight,
  getTerrainNormal,
  pedestrianPos,
} from '../terrain';
import { GiftKind, JumpRampSpec, LIGHTING_PRESETS, SlopeGiftSpec, SlopePedestrianSpec } from '../types';
import { liveSkier, useMontBlancStore } from '../store';
import { transitionRuntime } from '../../store/useAppModeStore';
import { createPowderPuffTexture } from '../shaders/snowEffectsShader';
import { alignToSlope } from './rider/rig';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;

  for (const g of geos) {
    const pos = g.attributes.position;
    totalVerts += pos.count;
    totalIndices += g.index ? g.index.count : pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geos) {
    const pos = g.attributes.position;
    if (!g.attributes.normal) g.computeVertexNormals();
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;

    positions.set(pos.array as Float32Array, vOffset * 3);
    normals.set(norm.array as Float32Array, vOffset * 3);
    if (uv) {
      uvs.set(uv.array as Float32Array, vOffset * 2);
    }

    if (g.index) {
      const idxArr = g.index.array;
      for (let i = 0; i < idxArr.length; i++) {
        indices[iOffset++] = idxArr[i] + vOffset;
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset++] = vOffset + i;
      }
    }
    vOffset += pos.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

function createRampDeckTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f6f2f6';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(175, 184, 212, 0.25)';
  ctx.lineWidth = 2;
  for (let x = 8; x < w; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(249, 115, 22, 0.72)';
  ctx.fillRect(10, 24, 10, h - 76);
  ctx.fillRect(w - 20, 24, 10, h - 76);

  const chevronVs = [0.22, 0.44, 0.66];
  for (const cv of chevronVs) {
    const cy = h * (1 - cv);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.3, cy + 22);
    ctx.lineTo(w * 0.5, cy - 16);
    ctx.lineTo(w * 0.7, cy + 22);
    ctx.stroke();
  }

  const lipY = Math.round(h * (1 - 0.86));
  const lipGrad = ctx.createLinearGradient(0, lipY - 12, 0, lipY + 14);
  lipGrad.addColorStop(0, 'rgba(251, 146, 60, 0.0)');
  lipGrad.addColorStop(0.45, 'rgba(251, 146, 60, 0.92)');
  lipGrad.addColorStop(0.65, 'rgba(254, 215, 170, 0.96)');
  lipGrad.addColorStop(1, 'rgba(251, 146, 60, 0.0)');
  ctx.fillStyle = lipGrad;
  ctx.fillRect(12, lipY - 12, w - 24, 26);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function buildRampGeometry(ramp: JumpRampSpec): THREE.BufferGeometry {
  const segX = 10;
  const segZApproach = 10;
  const segZBack = 2;
  const segZ = segZApproach + segZBack;
  const backLen = 1.6;

  const fx = -Math.sin(ramp.yaw);
  const fz = -Math.cos(ramp.yaw);
  const rx = Math.cos(ramp.yaw);
  const rz = -Math.sin(ramp.yaw);

  const stride = segX + 1;
  const vertCount = stride * (segZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  let pPtr = 0;
  let uvPtr = 0;
  const halfW = ramp.width * 0.5;

  for (let iz = 0; iz <= segZ; iz++) {
    let along: number;
    let profile: number;
    let vCoord: number;

    if (iz <= segZApproach) {
      const u = iz / segZApproach;
      along = -ramp.length + u * ramp.length;
      profile = Math.pow(u, 1.62);
      vCoord = u * 0.86;
    } else {
      const ub = (iz - segZApproach) / segZBack;
      along = ub * backLen;
      profile = Math.pow(1 - ub, 1.4);
      vCoord = 0.86 + ub * 0.14;
    }

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const lat = (tx * 2 - 1) * halfW;
      const edgeT = Math.abs(tx * 2 - 1);
      const lateralBlend = 1 - smoothstep(0.84, 1.0, edgeT);

      const wx = ramp.x + fx * along + rx * lat;
      const wz = ramp.z + fz * along + rz * lat;
      const baseY = getTerrainHeight(wx, wz);
      const lift = profile * ramp.height * lateralBlend;
      const skirt = edgeT > 0.96 || iz === 0 || iz === segZ ? -0.12 : 0.035;

      positions[pPtr++] = wx;
      positions[pPtr++] = baseY + lift + skirt;
      positions[pPtr++] = wz;

      uvs[uvPtr++] = tx;
      uvs[uvPtr++] = vCoord;
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const _dummy = new THREE.Object3D();
const _tmpCol = new THREE.Color();
const _tmpNorm = new THREE.Vector3();

/**
 * All 11 sculpted snowpark kickers batched into 4 draw calls total (receiveShadow only).
 */
function JumpRampsVisual() {
  const lightingKey = useMontBlancStore((s) => s.lighting);
  const ramps = useMemo(() => getJumpRamps(), []);
  const deckTex = useMemo(() => createRampDeckTexture(), []);

  const polesRef = useRef<THREE.InstancedMesh>(null);
  const flagsRef = useRef<THREE.InstancedMesh>(null);
  const orbsRef = useRef<THREE.InstancedMesh>(null);

  const { mergedRampGeo, markerCount, markerData } = useMemo(() => {
    const partGeos = ramps.map((r) => buildRampGeometry(r));
    const merged = mergeGeometries(partGeos);
    partGeos.forEach((g) => g.dispose());

    const markers: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      poleH: number;
      side: -1 | 1;
      isBig: boolean;
    }[] = [];

    for (const r of ramps) {
      const rx = Math.cos(r.yaw);
      const rz = -Math.sin(r.yaw);
      const halfW = r.width * 0.5 + 0.35;
      const isBig = r.tier === 'big';
      const poleH = isBig ? 3.5 : 2.7;
      for (const side of [-1, 1] as const) {
        const mx = r.x + rx * halfW * side;
        const mz = r.z + rz * halfW * side;
        markers.push({
          x: mx,
          y: getTerrainHeight(mx, mz),
          z: mz,
          yaw: r.yaw,
          poleH,
          side,
          isBig,
        });
      }
    }

    return { mergedRampGeo: merged, markerCount: markers.length, markerData: markers };
  }, [ramps]);

  useEffect(() => {
    if (!polesRef.current || !flagsRef.current || !orbsRef.current) return;
    markerData.forEach((m, i) => {
      _dummy.position.set(m.x, m.y + m.poleH * 0.5, m.z);
      _dummy.rotation.set(0, m.yaw, 0);
      _dummy.scale.set(1, m.poleH, 1);
      _dummy.updateMatrix();
      polesRef.current!.setMatrixAt(i, _dummy.matrix);

      const rx = Math.cos(m.yaw);
      const rz = -Math.sin(m.yaw);
      _dummy.position.set(m.x + rx * 0.34 * m.side, m.y + m.poleH - 0.34, m.z + rz * 0.34 * m.side);
      _dummy.rotation.set(0, m.yaw, -0.15 * m.side);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      flagsRef.current!.setMatrixAt(i, _dummy.matrix);
      flagsRef.current!.setColorAt(i, _tmpCol.set(m.isBig ? '#fbbf24' : '#f97316'));

      _dummy.position.set(m.x, m.y + m.poleH + 0.12, m.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      orbsRef.current!.setMatrixAt(i, _dummy.matrix);
      orbsRef.current!.setColorAt(
        i,
        m.isBig ? _tmpCol.setRGB(2.4, 1.85, 0.65) : _tmpCol.setRGB(2.4, 1.15, 0.45),
      );
    });

    polesRef.current.instanceMatrix.needsUpdate = true;
    flagsRef.current.instanceMatrix.needsUpdate = true;
    if (flagsRef.current.instanceColor) flagsRef.current.instanceColor.needsUpdate = true;
    orbsRef.current.instanceMatrix.needsUpdate = true;
    if (orbsRef.current.instanceColor) orbsRef.current.instanceColor.needsUpdate = true;
    polesRef.current.computeBoundingSphere();
    flagsRef.current.computeBoundingSphere();
    orbsRef.current.computeBoundingSphere();
  }, [markerData]);

  useEffect(
    () => () => {
      deckTex.dispose();
      mergedRampGeo.dispose();
    },
    [deckTex, mergedRampGeo],
  );

  const isSunset = LIGHTING_PRESETS[lightingKey].isSunsetMode;
  const isNight = lightingKey === 'aurora';
  const snowTint = isSunset ? '#ffe6e0' : isNight ? '#7fa2d8' : '#f7fbff';

  return (
    <group>
      <mesh geometry={mergedRampGeo} receiveShadow>
        <meshStandardMaterial
          map={deckTex}
          color={snowTint}
          roughness={0.72}
          metalness={0.04}
          emissive={isNight ? '#1b3566' : isSunset ? '#42222c' : '#000000'}
          emissiveIntensity={isNight ? 0.35 : isSunset ? 0.14 : 0}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
      <instancedMesh ref={polesRef} args={[undefined, undefined, markerCount]}>
        <cylinderGeometry args={[0.045, 0.055, 1.0, 6]} />
        <meshStandardMaterial color="#1f2430" roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={flagsRef} args={[undefined, undefined, markerCount]}>
        <boxGeometry args={[0.68, 0.42, 0.04]} />
        <meshStandardMaterial color="#ffffff" roughness={0.42} />
      </instancedMesh>
      <instancedMesh ref={orbsRef} args={[undefined, undefined, markerCount]}>
        <sphereGeometry args={[0.14, 8, 8]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

function createGiftWrapTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Soft ivory-white satin base (multiplied cleanly by per-instance box color)
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#f4f2f6');
  grad.addColorStop(1, '#eae7ee');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle diagonal luxury satin-weave stripes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 4;
  for (let i = -size; i < size * 2; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }

  // Delicate embossed snow-star dots
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  for (let y = 16; y < size; y += 32) {
    for (let x = 16; x < size; x += 32) {
      const ox = (y / 32) % 2 === 0 ? 0 : 16;
      ctx.beginPath();
      ctx.arc((x + ox) % size, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

const GIFT_STYLE: Record<
  GiftKind,
  { box: string; ribbon: string; glow: [number, number, number]; scale: number }
> = {
  // Warm Festive Berry-Rose & Cream Champagne Silk (luminous & joyful against sunset snow!)
  regular: {
    box: '#e64963',
    ribbon: '#fff0cc',
    glow: [1.55, 1.25, 0.78],
    scale: 1.0,
  },
  // Radiant Soft Gold & Snow-Pearl Silk (jewel-like against rose/lavender sky)
  aerial: {
    box: '#ffd166',
    ribbon: '#ffffff',
    glow: [1.85, 1.5, 0.88],
    scale: 1.15,
  },
  // Crisp Glacier Sky-Blue & Frost-White Silk (matches hero's pastel-blue suit)
  boost: {
    box: '#5ec8f8',
    ribbon: '#f2fbff',
    glow: [0.82, 1.65, 2.05],
    scale: 1.2,
  },
  // Dreamy Twilight Lilac-Violet & Rose-Pearl Silk (echoes twilight valley)
  magnet: {
    box: '#b088f9',
    ribbon: '#ffe6f0',
    glow: [1.52, 1.1, 2.05],
    scale: 1.2,
  },
  // Fresh Alpine Mint-Jade & Warm Snow-Pearl Silk (harmonizes with alpine pines)
  shield: {
    box: '#4ad9b2',
    ribbon: '#f4fff9',
    glow: [0.78, 1.78, 1.45],
    scale: 1.2,
  },
};

const GIFT_BURST_COUNT = 84;

/**
 * All 73 Christmas & Special Buff Gifts rendered in 3 InstancedMeshes (zero castShadow)
 * with clean, understated pickup sparkle particles (uploaded ONLY when active).
 */
function SlopeGiftsVisual() {
  const gifts = useMemo(() => getSlopeGifts(), []);
  const boxInstRef = useRef<THREE.InstancedMesh>(null);
  const ribbonInstRef = useRef<THREE.InstancedMesh>(null);
  const haloInstRef = useRef<THREE.InstancedMesh>(null);
  const burstPointsRef = useRef<THREE.Points>(null);

  const puffTex = useMemo(() => createPowderPuffTexture(), []);
  const wrapTex = useMemo(() => createGiftWrapTexture(), []);

  // Luminous snow-bounce backlit materials: inject color-preserving self-illumination from
  // diffuseColor (which includes instanceColor & satin wrap texture) so gifts never turn
  // muddy/dark when backlit by the low golden sunset sun!
  const { boxMat, ribbonMat } = useMemo(() => {
    const bm = new THREE.MeshStandardMaterial({
      map: wrapTex,
      color: '#ffffff',
      roughness: 0.42,
      metalness: 0.06,
    });
    bm.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 0.42;`,
      );
    };
    bm.customProgramCacheKey = () => 'gift-box-snowbounce-v1';

    const rm = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.26,
      metalness: 0.1,
    });
    rm.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 0.56;`,
      );
    };
    rm.customProgramCacheKey = () => 'gift-ribbon-silk-v1';

    return { boxMat: bm, ribbonMat: rm };
  }, [wrapTex]);

  const lastBurstSeqRef = useRef(0);
  const prevBurstActiveRef = useRef(false);
  const prevVisibleGiftsRef = useRef(0);

  const { mergedBoxGeo, mergedRibbonGeo, haloGeo } = useMemo(() => {
    const b1 = new THREE.BoxGeometry(0.92, 0.82, 0.92);
    const b2 = new THREE.BoxGeometry(1.0, 0.18, 1.0);
    b2.translate(0, 0.43, 0);
    const mergedBox = mergeGeometries([b1, b2]);
    b1.dispose();
    b2.dispose();

    const r1 = new THREE.BoxGeometry(1.02, 0.88, 0.16);
    r1.translate(0, 0.04, 0);
    const r2 = new THREE.BoxGeometry(0.16, 0.88, 1.02);
    r2.translate(0, 0.04, 0);
    const bow1 = new THREE.TorusGeometry(0.17, 0.055, 6, 12);
    bow1.rotateZ(0.55);
    bow1.rotateY(0.35);
    bow1.translate(-0.14, 0.62, 0);
    const bow2 = new THREE.TorusGeometry(0.17, 0.055, 6, 12);
    bow2.rotateZ(-0.55);
    bow2.rotateY(-0.35);
    bow2.translate(0.14, 0.62, 0);
    const mergedRibbon = mergeGeometries([r1, r2, bow1, bow2]);
    r1.dispose();
    r2.dispose();
    bow1.dispose();
    bow2.dispose();

    const halo = new THREE.TorusGeometry(0.76, 0.045, 6, 20);
    halo.rotateX(Math.PI * 0.5);

    return { mergedBoxGeo: mergedBox, mergedRibbonGeo: mergedRibbon, haloGeo: halo };
  }, []);

  const burstState = useMemo(() => {
    const pos = new Float32Array(GIFT_BURST_COUNT * 3);
    const col = new Float32Array(GIFT_BURST_COUNT * 3);
    const vel = new Float32Array(GIFT_BURST_COUNT * 3);
    const life = new Float32Array(GIFT_BURST_COUNT);
    for (let i = 0; i < GIFT_BURST_COUNT; i++) {
      pos[i * 3 + 1] = -9999;
      life[i] = 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return { geo, pos, col, vel, life, cursor: 0 };
  }, []);

  useEffect(
    () => () => {
      mergedBoxGeo.dispose();
      mergedRibbonGeo.dispose();
      haloGeo.dispose();
      burstState.geo.dispose();
      puffTex.dispose();
      wrapTex.dispose();
      boxMat.dispose();
      ribbonMat.dispose();
    },
    [mergedBoxGeo, mergedRibbonGeo, haloGeo, burstState, puffTex, wrapTex, boxMat, ribbonMat],
  );

  useEffect(() => {
    if (!boxInstRef.current || !ribbonInstRef.current || !haloInstRef.current) return;
    gifts.forEach((g, i) => {
      const st = GIFT_STYLE[g.kind];
      boxInstRef.current!.setColorAt(i, _tmpCol.set(st.box));
      ribbonInstRef.current!.setColorAt(i, _tmpCol.set(st.ribbon));
      haloInstRef.current!.setColorAt(i, _tmpCol.setRGB(st.glow[0], st.glow[1], st.glow[2]));
    });
    if (boxInstRef.current.instanceColor) boxInstRef.current.instanceColor.needsUpdate = true;
    if (ribbonInstRef.current.instanceColor) ribbonInstRef.current.instanceColor.needsUpdate = true;
    if (haloInstRef.current.instanceColor) haloInstRef.current.instanceColor.needsUpdate = true;
  }, [gifts]);

  useFrame(({ clock, camera }, rawDt) => {
    if (transitionRuntime.activeScene !== 'ski') return;
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const collected = liveSkier.collectedGiftIds;
    const magnetActive = liveSkier.magnetTimer > 0;

    const boxInst = boxInstRef.current;
    const ribbonInst = ribbonInstRef.current;
    const haloInst = haloInstRef.current;
    if (!boxInst || !ribbonInst || !haloInst) return;

    let visibleCount = 0;

    for (let i = 0; i < gifts.length; i++) {
      const g: SlopeGiftSpec = gifts[i];
      const dz = camera.position.z - g.z;

      if (collected.has(g.id) || dz < -16 || dz > 210) {
        _dummy.position.set(0, -9999, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        boxInst.setMatrixAt(i, _dummy.matrix);
        ribbonInst.setMatrixAt(i, _dummy.matrix);
        haloInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      const st = GIFT_STYLE[g.kind];
      const phase = i * 0.73;
      const bob = Math.sin(t * 2.8 + phase) * 0.18;
      let gx = g.x;
      let gy = g.y + bob;
      let gz = g.z;

      if (magnetActive) {
        const distSq =
          (gx - liveSkier.x) * (gx - liveSkier.x) +
          (gy - (liveSkier.y + 0.9)) * (gy - (liveSkier.y + 0.9)) +
          (gz - liveSkier.z) * (gz - liveSkier.z);
        if (distSq < 15 * 15) {
          const pull = THREE.MathUtils.clamp(1 - Math.sqrt(distSq) / 15, 0, 1);
          const smoothPull = pull * pull;
          gx = THREE.MathUtils.lerp(gx, liveSkier.x, smoothPull * 0.72);
          gy = THREE.MathUtils.lerp(gy, liveSkier.y + 1.0, smoothPull * 0.72);
          gz = THREE.MathUtils.lerp(gz, liveSkier.z, smoothPull * 0.72);
        }
      }

      const isSpecial = g.kind === 'boost' || g.kind === 'magnet' || g.kind === 'shield';
      _dummy.position.set(gx, gy, gz);
      _dummy.rotation.set(0, t * (g.kind === 'regular' ? 1.5 : 2.3) + phase, Math.sin(t * 2.1 + phase) * 0.08);
      _dummy.scale.setScalar(st.scale);
      _dummy.updateMatrix();
      boxInst.setMatrixAt(i, _dummy.matrix);
      ribbonInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(gx, gy + (isSpecial ? 0.05 : -0.45), gz);
      _dummy.rotation.set(isSpecial ? 0.35 : 0, t * 1.4 + phase, 0);
      _dummy.scale.setScalar(st.scale);
      _dummy.updateMatrix();
      haloInst.setMatrixAt(i, _dummy.matrix);
      visibleCount++;
    }

    if (visibleCount > 0 || prevVisibleGiftsRef.current > 0 || collected.size > 0) {
      boxInst.instanceMatrix.needsUpdate = true;
      ribbonInst.instanceMatrix.needsUpdate = true;
      haloInst.instanceMatrix.needsUpdate = true;
    }
    prevVisibleGiftsRef.current = visibleCount;

    // Simple, crisp sparkle burst on gift pickup
    if (liveSkier.giftBurstEvent.seq !== lastBurstSeqRef.current) {
      lastBurstSeqRef.current = liveSkier.giftBurstEvent.seq;
      const ev = liveSkier.giftBurstEvent;
      _tmpCol.set(ev.color);
      for (let k = 0; k < 20; k++) {
        const idx = burstState.cursor++ % GIFT_BURST_COUNT;
        const i3 = idx * 3;
        burstState.pos[i3] = ev.x + (Math.random() - 0.5) * 0.4;
        burstState.pos[i3 + 1] = ev.y + (Math.random() - 0.5) * 0.4;
        burstState.pos[i3 + 2] = ev.z + (Math.random() - 0.5) * 0.4;

        const theta = Math.random() * Math.PI * 2;
        const spd = 2.4 + Math.random() * 4.5;
        burstState.vel[i3] = Math.cos(theta) * spd;
        burstState.vel[i3 + 1] = 2.2 + Math.random() * 3.8;
        burstState.vel[i3 + 2] = Math.sin(theta) * spd + liveSkier.vz * 0.25;

        const bright = 0.8 + Math.random() * 0.35;
        burstState.col[i3] = Math.min(1, _tmpCol.r * bright);
        burstState.col[i3 + 1] = Math.min(1, _tmpCol.g * bright);
        burstState.col[i3 + 2] = Math.min(1, _tmpCol.b * bright);
        burstState.life[idx] = 0.42 + Math.random() * 0.32;
      }
      (burstState.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }

    let anyActive = false;
    for (let i = 0; i < GIFT_BURST_COUNT; i++) {
      if (burstState.life[i] > 0) {
        anyActive = true;
        burstState.life[i] -= dt;
        const i3 = i * 3;
        burstState.pos[i3] += burstState.vel[i3] * dt;
        burstState.pos[i3 + 1] += burstState.vel[i3 + 1] * dt;
        burstState.pos[i3 + 2] += burstState.vel[i3 + 2] * dt;
        burstState.vel[i3 + 1] -= 10.5 * dt;
        if (burstState.life[i] <= 0) {
          burstState.pos[i3 + 1] = -9999;
        }
      }
    }
    if (anyActive || prevBurstActiveRef.current) {
      (burstState.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    prevBurstActiveRef.current = anyActive;
  });

  return (
    <group>
      <instancedMesh
        ref={boxInstRef}
        args={[mergedBoxGeo, boxMat, gifts.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={ribbonInstRef}
        args={[mergedRibbonGeo, ribbonMat, gifts.length]}
        frustumCulled={false}
      />
      <instancedMesh ref={haloInstRef} args={[haloGeo, undefined, gifts.length]} frustumCulled={false}>
        <meshBasicMaterial color="#ffffff" transparent opacity={0.54} toneMapped={false} depthWrite={false} />
      </instancedMesh>
      <points ref={burstPointsRef} geometry={burstState.geo} frustumCulled={false}>
        <pointsMaterial
          map={puffTex}
          vertexColors
          size={0.95}
          transparent
          opacity={0.9}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          sizeAttenuation
        />
      </points>
    </group>
  );
}

interface WalkerHandles {
  root: THREE.Group | null;
  leftLeg: THREE.Group | null;
  rightLeg: THREE.Group | null;
  leftArm: THREE.Group | null;
  rightArm: THREE.Group | null;
  head: THREE.Group | null;
}

/**
 * 10 Slow-Moving / Scenic Slope Pedestrians with shared geometries, pooled materials,
 * and 1 InstancedMesh of grounded snow contact shadows (zero heavy limb castShadow).
 */
function SlopePedestriansVisual() {
  const peds = useMemo(() => getSlopePedestrians(), []);
  const handlesRef = useRef<WalkerHandles[]>([]);
  const contactShadowRef = useRef<THREE.InstancedMesh>(null);
  const prevAnyVisibleRef = useRef(false);

  const shared = useMemo(() => {
    const geos = {
      leg: new THREE.CapsuleGeometry(0.088, 0.54, 4, 7),
      boot: new THREE.BoxGeometry(0.15, 0.14, 0.25),
      torso: new THREE.CapsuleGeometry(0.22, 0.36, 5, 8),
      scarf: new THREE.TorusGeometry(0.145, 0.05, 5, 10),
      head: new THREE.SphereGeometry(0.15, 8, 7),
      beanie: new THREE.SphereGeometry(0.16, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62),
      pom: new THREE.SphereGeometry(0.048, 5, 5),
      arm: new THREE.CapsuleGeometry(0.068, 0.38, 4, 6),
      ski: new THREE.BoxGeometry(0.075, 1.56, 0.03),
      board: new THREE.BoxGeometry(0.27, 1.46, 0.035),
      camera: new THREE.BoxGeometry(0.16, 0.11, 0.08),
      contactDisc: new THREE.CircleGeometry(0.55, 14).rotateX(-Math.PI * 0.5),
    };

    const matCache = new Map<string, THREE.MeshStandardMaterial>();
    const getMat = (color: string, roughness = 0.82, metalness = 0) => {
      const key = `${color}-${roughness}-${metalness}`;
      let m = matCache.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
        matCache.set(key, m);
      }
      return m;
    };

    const mats = {
      boot: getMat('#23262e', 0.78),
      scarf: getMat('#f5ebd8', 0.9),
      skin: getMat('#f2cfb4', 0.75),
      pom: getMat('#faf3e8', 0.95),
      ski: getMat('#e05644', 0.42),
      board: getMat('#4292c6', 0.38),
      camera: getMat('#1f2430', 0.4, 0.5),
      getMat,
      all: matCache,
    };

    const contactMat = new THREE.MeshBasicMaterial({
      color: '#1b203d',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    return { geos, mats, contactMat };
  }, []);

  useEffect(
    () => () => {
      Object.values(shared.geos).forEach((g) => g.dispose());
      shared.mats.all.forEach((m) => m.dispose());
      shared.contactMat.dispose();
    },
    [shared],
  );

  useFrame(({ camera }) => {
    if (transitionRuntime.activeScene !== 'ski') return;
    const t = liveSkier.runTime;
    const shadowInst = contactShadowRef.current;
    let anyVisible = false;

    for (let i = 0; i < peds.length; i++) {
      const h = handlesRef.current[i];
      if (!h || !h.root) continue;
      const spec: SlopePedestrianSpec = peds[i];

      const dz = camera.position.z - spec.z;
      const visible = dz > -16 && dz < 200;
      h.root.visible = visible;
      if (!visible) {
        if (shadowInst) {
          _dummy.position.set(0, -9999, 0);
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          shadowInst.setMatrixAt(i, _dummy.matrix);
        }
        continue;
      }

      anyVisible = true;
      const { x, z, headingY, walkCycle } = pedestrianPos(spec, t);
      const y = getTerrainHeight(x, z);
      const walking = spec.patrolHalfSpan > 0.01 && spec.speed > 0.01;
      const bob = walking ? Math.abs(Math.sin(walkCycle)) * 0.045 : 0;

      h.root.position.set(x, y + bob, z);
      h.root.rotation.y = headingY;

      if (walking) {
        const swing = Math.sin(walkCycle) * 0.38;
        if (h.leftLeg) h.leftLeg.rotation.x = swing;
        if (h.rightLeg) h.rightLeg.rotation.x = -swing;
        if (h.leftArm) h.leftArm.rotation.x = -swing * 0.65;
        if (h.rightArm && !spec.prop) h.rightArm.rotation.x = swing * 0.65;
      } else if (h.head) {
        h.head.rotation.y = Math.sin(t * 0.9 + spec.phase) * 0.28;
      }

      if (shadowInst) {
        _dummy.position.set(x, y + 0.048, z);
        alignToSlope(_dummy, getTerrainNormal(x, z, _tmpNorm), headingY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        shadowInst.setMatrixAt(i, _dummy.matrix);
      }
    }

    if (shadowInst && (anyVisible || prevAnyVisibleRef.current)) {
      shadowInst.instanceMatrix.needsUpdate = true;
    }
    prevAnyVisibleRef.current = anyVisible;
  });

  return (
    <group>
      <instancedMesh
        ref={contactShadowRef}
        args={[shared.geos.contactDisc, shared.contactMat, peds.length]}
        frustumCulled={false}
      />

      {peds.map((p, idx) => {
        const init = pedestrianPos(p, 0);
        const initY = getTerrainHeight(init.x, init.z);
        if (!handlesRef.current[idx]) {
          handlesRef.current[idx] = {
            root: null,
            leftLeg: null,
            rightLeg: null,
            leftArm: null,
            rightArm: null,
            head: null,
          };
        }
        const h = handlesRef.current[idx];
        const jacketMat = shared.mats.getMat(p.jacketColor, 0.8);
        const pantsMat = shared.mats.getMat(p.pantsColor, 0.85);
        const hatMat = shared.mats.getMat(p.hatColor, 0.88);

        return (
          <group
            key={p.id}
            ref={(el) => {
              h.root = el;
            }}
            position={[init.x, initY, init.z]}
            rotation={[0, init.headingY, 0]}
            scale={1.06}
          >
            <group ref={(el) => { h.leftLeg = el; }} position={[-0.12, 0.8, 0]}>
              <mesh position={[0, -0.35, 0]} geometry={shared.geos.leg} material={pantsMat} />
              <mesh position={[0, -0.73, 0.04]} geometry={shared.geos.boot} material={shared.mats.boot} />
            </group>
            <group ref={(el) => { h.rightLeg = el; }} position={[0.12, 0.8, 0]}>
              <mesh position={[0, -0.35, 0]} geometry={shared.geos.leg} material={pantsMat} />
              <mesh position={[0, -0.73, 0.04]} geometry={shared.geos.boot} material={shared.mats.boot} />
            </group>

            <group position={[0, 0.84, 0]}>
              <mesh position={[0, 0.31, 0]} geometry={shared.geos.torso} material={jacketMat} />
              <mesh
                position={[0, 0.6, 0.01]}
                rotation={[Math.PI / 2, 0, 0]}
                geometry={shared.geos.scarf}
                material={shared.mats.scarf}
              />
              <group ref={(el) => { h.head = el; }} position={[0, 0.74, 0]}>
                <mesh geometry={shared.geos.head} material={shared.mats.skin} />
                <mesh position={[0, 0.06, -0.01]} geometry={shared.geos.beanie} material={hatMat} />
                <mesh position={[0, 0.23, -0.02]} geometry={shared.geos.pom} material={shared.mats.pom} />
              </group>

              <group ref={(el) => { h.leftArm = el; }} position={[-0.27, 0.52, 0]}>
                <mesh position={[0, -0.24, 0]} geometry={shared.geos.arm} material={jacketMat} />
              </group>

              <group
                ref={(el) => { h.rightArm = el; }}
                position={[0.27, 0.52, 0]}
                rotation={[
                  p.prop === 'camera' ? -1.15 : p.prop === 'skis' ? -0.52 : 0,
                  0,
                  p.prop === 'board' ? -0.2 : 0,
                ]}
              >
                <mesh position={[0, -0.24, 0]} geometry={shared.geos.arm} material={jacketMat} />
                {p.prop === 'skis' && (
                  <group position={[0.03, -0.05, 0.05]} rotation={[0.92, 0.14, 0.22]}>
                    <mesh position={[-0.045, 0, 0]} geometry={shared.geos.ski} material={shared.mats.ski} />
                    <mesh position={[0.045, 0, 0]} geometry={shared.geos.ski} material={shared.mats.ski} />
                  </group>
                )}
                {p.prop === 'board' && (
                  <mesh
                    position={[0.06, -0.28, 0.04]}
                    rotation={[0.2, 0.1, 0.1]}
                    geometry={shared.geos.board}
                    material={shared.mats.board}
                  />
                )}
                {p.prop === 'camera' && (
                  <mesh
                    position={[-0.08, -0.42, 0.12]}
                    geometry={shared.geos.camera}
                    material={shared.mats.camera}
                  />
                )}
              </group>
            </group>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Simple, understated active buff indicators synced with 0-frame lag behind AlpineSkier.
 */
function RiderBuffAuras() {
  const shieldRef = useRef<THREE.Mesh>(null);
  const magnetRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (transitionRuntime.activeScene !== 'ski') return;
    const t = clock.elapsedTime;
    const active = useMontBlancStore.getState().phase === 'playing';

    if (shieldRef.current) {
      const show = active && liveSkier.hasShield;
      shieldRef.current.visible = show;
      if (show) {
        shieldRef.current.position.set(liveSkier.x, liveSkier.y + 0.98, liveSkier.z);
        shieldRef.current.rotation.y = t * 1.4;
        shieldRef.current.scale.setScalar(1 + Math.sin(t * 4.0) * 0.035);
      }
    }

    if (magnetRef.current) {
      const show = active && liveSkier.magnetTimer > 0;
      magnetRef.current.visible = show;
      if (show) {
        magnetRef.current.position.set(liveSkier.x, liveSkier.y + 0.35, liveSkier.z);
        magnetRef.current.rotation.z = t * 2.6;
        magnetRef.current.scale.setScalar(1 + Math.sin(t * 5.5) * 0.07);
      }
    }
  });

  return (
    <group>
      <mesh ref={shieldRef} visible={false}>
        <sphereGeometry args={[1.16, 18, 14]} />
        <meshBasicMaterial color="#5eead4" transparent opacity={0.15} wireframe depthWrite={false} />
      </mesh>
      <mesh ref={magnetRef} visible={false} rotation={[Math.PI * 0.5, 0, 0]}>
        <torusGeometry args={[1.36, 0.04, 6, 28]} />
        <meshBasicMaterial
          color={[1.45, 1.0, 1.95]}
          transparent
          opacity={0.52}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

export function SlopeInteractiveProps() {
  return (
    <group>
      <JumpRampsVisual />
      <SlopeGiftsVisual />
      <SlopePedestriansVisual />
      <RiderBuffAuras />
    </group>
  );
}
