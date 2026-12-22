import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { SKI_CONFIG, SKI_ZONES } from '../../config/skiConfig';
import { envRuntime } from '../../store/useWorldStore';
import { skiRuntime, useGameStore } from '../../store/useGameStore';
import { createSkiSlopeMaterial } from '../../shaders/skiSlopeShader';
import {
  getCliffElevationDelta,
  getSkiBiomeAtDistance,
  getSkiHeight,
  getTrackCenterX,
  getTrackHeadingYaw,
} from './TerrainHeight';
import { SkierModel } from './SkierModel';
import { clamp, createSeededRandom, damp } from '../../utils/math';
import { soundManager } from '../../audio/SoundManager';

interface ObstacleEntity {
  type: 'pine' | 'rock';
  x: number;
  y: number;
  z: number;
  radius: number;
  scale: number;
  rotY: number;
  nearMissed: boolean;
}

interface BushEntity {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  blasted: boolean;
}

interface SignEntity {
  kind: 'ridge' | 'green';
  x: number;
  y: number;
  z: number;
  rotY: number;
}

interface FenceEntity {
  x: number;
  y: number;
  z: number;
  rotY: number;
}

interface CollectibleEntity {
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

interface GateEntity {
  x: number;
  y: number;
  z: number;
  halfWidth: number;
  passed: boolean;
}

interface RampEntity {
  x: number;
  y: number;
  z: number;
  rotY: number;
  triggered: boolean;
}

interface CheckpointEntity {
  active: boolean;
  index: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  passed: boolean;
}

interface ChunkData {
  slot: number;
  chunkIndex: number;
  mesh: THREE.Mesh;
  obstacles: ObstacleEntity[];
  borderPines: { x: number; y: number; z: number; scale: number; hasSnowCap: boolean }[];
  bushes: BushEntity[];
  signs: SignEntity[];
  fences: FenceEntity[];
  collectibles: CollectibleEntity[];
  gates: GateEntity[];
  ramps: RampEntity[];
  checkpoint: CheckpointEntity;
}

const MAX_PINES = 520;
const MAX_ROCKS = 110;
const MAX_BUSHES = 180;
const MAX_SIGNS = 36;
const MAX_FENCES = 64;
const MAX_STARS = 64;
const MAX_GATES = 24;
const MAX_RAMPS = 16;
const TRAIL_POINTS = 56;
const SPRAY_COUNT = 120;
const BUSH_BURST_COUNT = 48;

const _dummy = new THREE.Object3D();

/** Generates a crisp wooden "NORDIC RIDGE" alpine trail sign texture on an offscreen canvas */
function createRidgeSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5c3d28';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#3a2517';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = '#f8f5e6';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RIDGE ↗', 128, 49);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generates a crisp green alpine roadside trail marker texture */
function createGreenMarkerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1f8a4c';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⛷', 64, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildChunkGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(SKI_CONFIG.chunkWidth, SKI_CONFIG.chunkLength, 38, 36);
  geo.rotateX(-Math.PI / 2);
  const vCount = geo.attributes.position.count;
  geo.setAttribute('aTrackOffset', new THREE.BufferAttribute(new Float32Array(vCount), 1));
  geo.setAttribute('aMeadowFactor', new THREE.BufferAttribute(new Float32Array(vCount), 1));
  geo.setAttribute('aCliffFactor', new THREE.BufferAttribute(new Float32Array(vCount), 1));
  // Store original grid local X/Z so chunks recycle cleanly without drifting
  geo.userData.baseGridX = new Float32Array(vCount);
  geo.userData.baseGridZ = new Float32Array(vCount);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < vCount; i++) {
    geo.userData.baseGridX[i] = pos.getX(i);
    geo.userData.baseGridZ[i] = pos.getZ(i);
  }
  return geo;
}

function updateChunkTerrain(geo: THREE.PlaneGeometry, chunkIndex: number) {
  const zStart = -chunkIndex * SKI_CONFIG.chunkLength;
  const zCenter = zStart - SKI_CONFIG.chunkLength * 0.5;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const offAttr = geo.attributes.aTrackOffset as THREE.BufferAttribute;
  const meadowAttr = geo.attributes.aMeadowFactor as THREE.BufferAttribute;
  const cliffAttr = geo.attributes.aCliffFactor as THREE.BufferAttribute;
  const baseX = geo.userData.baseGridX as Float32Array;
  const baseZ = geo.userData.baseGridZ as Float32Array;

  for (let i = 0; i < pos.count; i++) {
    const lx = baseX[i];
    const lz = baseZ[i];
    const wz = zCenter + lz;
    const centerX = getTrackCenterX(wz);
    const wx = centerX + lx;
    const wy = getSkiHeight(wx, wz);

    // Store mesh-space coords (mesh itself sits at world (0,0,zCenter))
    pos.setXYZ(i, wx, wy, lz);
    offAttr.setX(i, lx);

    const biome = getSkiBiomeAtDistance(Math.max(0, -wz));
    meadowAttr.setX(i, biome.meadowFactor);
    cliffAttr.setX(i, biome.cliffFactor);
  }
  pos.needsUpdate = true;
  offAttr.needsUpdate = true;
  meadowAttr.needsUpdate = true;
  cliffAttr.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

function populateChunkEntities(chunk: ChunkData, chunkIndex: number, runSeed: number) {
  chunk.chunkIndex = chunkIndex;
  chunk.obstacles = [];
  chunk.borderPines = [];
  chunk.bushes = [];
  chunk.signs = [];
  chunk.fences = [];
  chunk.collectibles = [];
  chunk.gates = [];
  chunk.ramps = [];
  chunk.checkpoint = { active: false, index: 0, x: 0, y: 0, z: 0, rotY: 0, passed: false };

  const rng = createSeededRandom(runSeed * 7919 + chunkIndex * 104729 + 331);
  const zNear = -chunkIndex * SKI_CONFIG.chunkLength;
  const zFar = -(chunkIndex + 1) * SKI_CONFIG.chunkLength;
  const midBiome = getSkiBiomeAtDistance(-zNear + SKI_CONFIG.chunkLength * 0.5);

  // Check if a Twin Christmas Tree Checkpoint falls inside this chunk!
  const cpInterval = SKI_CONFIG.checkpointInterval;
  const firstCpIdx = Math.ceil((-zNear + 20) / cpInterval);
  const cpDist = firstCpIdx * cpInterval;
  if (firstCpIdx >= 1 && cpDist <= -zFar - 10) {
    const cpZ = -cpDist;
    const cpX = getTrackCenterX(cpZ);
    chunk.checkpoint = {
      active: true,
      index: firstCpIdx,
      x: cpX,
      y: getSkiHeight(cpX, cpZ),
      z: cpZ,
      rotY: getTrackHeadingYaw(cpZ),
      passed: false,
    };
  }

  // Dense scenic Canadian pine forest framing both canyon sides along the S-curve
  for (let i = 0; i < 46; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = zNear - rng() * SKI_CONFIG.chunkLength;
    const cx = getTrackCenterX(z);
    const offset = side * (SKI_CONFIG.trackHalfWidth + 1.5 + rng() * 19.5);
    const x = cx + offset;
    const y = getSkiHeight(x, z);
    chunk.borderPines.push({
      x,
      y: y - 0.3,
      z,
      scale: 1.05 + rng() * 1.45,
      hasSnowCap: midBiome.meadowFactor < 0.65 || rng() > 0.55,
    });
  }

  // Pass-through lush alpine shrubs (signature Riders Republic 02:04 detail — blast right through!)
  const bushCount = Math.floor(8 + midBiome.zone.bushDensity * 24);
  for (let i = 0; i < bushCount; i++) {
    const z = zNear - (12 + rng() * (SKI_CONFIG.chunkLength - 18));
    const cx = getTrackCenterX(z);
    const side = rng() > 0.5 ? 1 : -1;
    // Cluster along the snow-ribbon / meadow edge & occasional mid-piste tufts
    const offset =
      rng() < 0.72
        ? side * (8.5 + rng() * 13.5)
        : (rng() * 2 - 1) * 9.5;
    const x = cx + offset;
    if (chunk.checkpoint.active && Math.abs(z - chunk.checkpoint.z) < 12) continue;
    chunk.bushes.push({
      x,
      y: getSkiHeight(x, z) - 0.12,
      z,
      scale: 0.78 + rng() * 0.75,
      rotY: rng() * Math.PI * 2,
      blasted: false,
    });
  }

  // Authentic wooden "RIDGE" signs & green trail markers flanking S-turns & cliff approaches
  for (let s = 0; s < 3; s++) {
    const sz = zNear - (18 + s * 30 + rng() * 6);
    if (sz <= zFar + 8) continue;
    const cx = getTrackCenterX(sz);
    const side = s % 2 === 0 ? -1 : 1;
    const sx = cx + side * (12.5 + rng() * 4.5);
    chunk.signs.push({
      kind: s === 1 ? 'green' : 'ridge',
      x: sx,
      y: getSkiHeight(sx, sz) - 0.1,
      z: sz,
      rotY: getTrackHeadingYaw(sz) + side * 0.25,
    });
  }

  // Orange-red alpine safety fences lining outer sweeping turns
  const headingDiff = getTrackCenterX(zFar) - getTrackCenterX(zNear);
  if (Math.abs(headingDiff) > 4.5) {
    const outerSide = headingDiff > 0 ? -1 : 1;
    for (let f = 0; f < 5; f++) {
      const fz = zNear - (20 + f * 14);
      const cx = getTrackCenterX(fz);
      const fx = cx + outerSide * (SKI_CONFIG.trackHalfWidth - 2.0);
      chunk.fences.push({
        x: fx,
        y: getSkiHeight(fx, fz),
        z: fz,
        rotY: getTrackHeadingYaw(fz) + Math.PI * 0.5,
      });
    }
  }

  // Keep the first 44m of chunk 0 clean for an exhilarating launch view
  const minSpawnOffset = chunkIndex === 0 ? 44 : 8;
  const difficulty = Math.min(1, chunkIndex * 0.08);
  const obstacleCount = Math.floor(10 + difficulty * 10);

  for (let i = 0; i < obstacleCount; i++) {
    const z = zNear - (minSpawnOffset + rng() * (SKI_CONFIG.chunkLength - minSpawnOffset - 6));
    const cx = getTrackCenterX(z);
    // Avoid blocking cliff lip launch runway
    if (getCliffElevationDelta(z).isLip) continue;
    if (chunk.checkpoint.active && Math.abs(z - chunk.checkpoint.z) < 16) continue;

    const offset = (rng() * 2 - 1) * (SKI_CONFIG.trackHalfWidth - 3.2);
    const x = cx + offset;
    const isRock = rng() < 0.28 + midBiome.cliffFactor * 0.14;
    const scale = isRock ? 0.95 + rng() * 0.95 : 0.9 + rng() * 0.85;
    chunk.obstacles.push({
      type: isRock ? 'rock' : 'pine',
      x,
      y: getSkiHeight(x, z) - 0.18,
      z,
      radius: isRock ? 1.18 * scale : 1.02 * scale,
      scale,
      rotY: rng() * Math.PI * 2,
      nearMissed: false,
    });
  }

  // Slalom gates (2 per chunk, aligned to the S-curve)
  for (let g = 0; g < 2; g++) {
    const gz = zNear - (minSpawnOffset + 14 + g * 38 + rng() * 8);
    if (gz <= zFar + 8) continue;
    if (chunk.checkpoint.active && Math.abs(gz - chunk.checkpoint.z) < 18) continue;
    const cx = getTrackCenterX(gz);
    const gx = cx + (rng() * 2 - 1) * 10.5;
    chunk.gates.push({
      x: gx,
      y: getSkiHeight(gx, gz),
      z: gz,
      halfWidth: 5.2,
      passed: false,
    });
  }

  // Snow Kickers / Jump Ramps (1-2 per chunk)
  const rampCount = chunkIndex === 0 ? 1 : 2;
  for (let r = 0; r < rampCount; r++) {
    const rz = zNear - (minSpawnOffset + 20 + r * 42 + rng() * 6);
    if (rz <= zFar + 10) continue;
    if (chunk.checkpoint.active && Math.abs(rz - chunk.checkpoint.z) < 18) continue;
    const cx = getTrackCenterX(rz);
    const rx = cx + (rng() * 2 - 1) * 9.5;
    chunk.ramps.push({
      x: rx,
      y: getSkiHeight(rx, rz),
      z: rz,
      rotY: getTrackHeadingYaw(rz),
      triggered: false,
    });
  }

  // Collectible Golden Stars curving down the snow ribbon
  const lineOffset = (rng() * 2 - 1) * 8.5;
  const lineStartZ = zNear - (minSpawnOffset + 10 + rng() * 18);
  for (let s = 0; s < 5; s++) {
    const sz = lineStartZ - s * 7.8;
    if (sz <= zFar + 6) break;
    const cx = getTrackCenterX(sz);
    const sx = cx + clamp(lineOffset + Math.sin(s * 0.7) * 4.2, -14, 14);
    chunk.collectibles.push({
      x: sx,
      y: getSkiHeight(sx, sz) + 1.2,
      z: sz,
      collected: false,
    });
  }
}

export function SkiWorld() {
  const mode = useGameStore((s) => s.mode);
  const isSkiVisible =
    mode === 'skiing' || mode === 'paused' || mode === 'game_over' || mode === 'exiting_ski';

  const terrainGroupRef = useRef<THREE.Group>(null);

  // Instanced meshes across all active chunks
  const pineTrunkInstRef = useRef<THREE.InstancedMesh>(null);
  const pineCrownInstRef = useRef<THREE.InstancedMesh>(null);
  const pineSnowInstRef = useRef<THREE.InstancedMesh>(null);
  const rockInstRef = useRef<THREE.InstancedMesh>(null);
  const bushInstRef = useRef<THREE.InstancedMesh>(null);
  const signPostInstRef = useRef<THREE.InstancedMesh>(null);
  const ridgeBoardInstRef = useRef<THREE.InstancedMesh>(null);
  const greenBoardInstRef = useRef<THREE.InstancedMesh>(null);
  const fenceInstRef = useRef<THREE.InstancedMesh>(null);
  const starInstRef = useRef<THREE.InstancedMesh>(null);
  const gateLeftInstRef = useRef<THREE.InstancedMesh>(null);
  const gateRightInstRef = useRef<THREE.InstancedMesh>(null);
  const rampInstRef = useRef<THREE.InstancedMesh>(null);

  // Twin Christmas Tree Checkpoint group
  const checkpointGroupRef = useRef<THREE.Group>(null);
  const cpStarLeftRef = useRef<THREE.Mesh>(null);
  const cpStarRightRef = useRef<THREE.Mesh>(null);

  // Snow spray / landing powder explosion & green bush-blast foliage particles
  const sprayRef = useRef<THREE.Points>(null);
  const bushBurstRef = useRef<THREE.Points>(null);

  const { material: slopeMat, uniforms: slopeUniforms } = useMemo(() => createSkiSlopeMaterial(), []);
  const ridgeSignTex = useMemo(() => createRidgeSignTexture(), []);
  const greenMarkerTex = useMemo(() => createGreenMarkerTexture(), []);

  // Pre-build 4 terrain chunks using the custom biome-blended slope shader
  const chunks = useMemo<ChunkData[]>(() => {
    return Array.from({ length: SKI_CONFIG.chunkCount }, (_, slot) => {
      const geo = buildChunkGeometry();
      const mesh = new THREE.Mesh(geo, slopeMat);
      mesh.receiveShadow = true;
      return {
        slot,
        chunkIndex: slot,
        mesh,
        obstacles: [],
        borderPines: [],
        bushes: [],
        signs: [],
        fences: [],
        collectibles: [],
        gates: [],
        ramps: [],
        checkpoint: { active: false, index: 0, x: 0, y: 0, z: 0, rotY: 0, passed: false },
      };
    });
  }, [slopeMat]);

  // Dynamic carved ski/snowboard trail lines
  const trailState = useMemo(() => {
    const leftPts = new Float32Array(TRAIL_POINTS * 3);
    const rightPts = new Float32Array(TRAIL_POINTS * 3);
    const leftGeo = new THREE.BufferGeometry();
    const rightGeo = new THREE.BufferGeometry();
    leftGeo.setAttribute('position', new THREE.BufferAttribute(leftPts, 3));
    rightGeo.setAttribute('position', new THREE.BufferAttribute(rightPts, 3));
    const mat = new THREE.LineBasicMaterial({ color: '#9cc2e6', transparent: true, opacity: 0.65 });
    const leftLine = new THREE.Line(leftGeo, mat);
    const rightLine = new THREE.Line(rightGeo, mat);
    leftLine.frustumCulled = false;
    rightLine.frustumCulled = false;
    return { leftPts, rightPts, leftGeo, rightGeo, leftLine, rightLine, sampleTimer: 0 };
  }, []);

  // Carving snow spray + explosive landing powder cloud buffer
  const sprayState = useMemo(() => {
    const pos = new Float32Array(SPRAY_COUNT * 3);
    const vel = new Float32Array(SPRAY_COUNT * 3);
    const life = new Float32Array(SPRAY_COUNT);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { pos, vel, life, geo, cursor: 0 };
  }, []);

  // Bush-blast foliage particle buffer
  const bushBurstState = useMemo(() => {
    const pos = new Float32Array(BUSH_BURST_COUNT * 3);
    const vel = new Float32Array(BUSH_BURST_COUNT * 3);
    const life = new Float32Array(BUSH_BURST_COUNT);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { pos, vel, life, geo, cursor: 0 };
  }, []);

  const lastRunId = useRef(-1);
  const cliffLaunchCooldown = useRef(0);

  const rebuildAllChunks = (runId: number) => {
    chunks.forEach((c, idx) => {
      const zCenter = -idx * SKI_CONFIG.chunkLength - SKI_CONFIG.chunkLength * 0.5;
      c.mesh.position.set(0, 0, zCenter);
      updateChunkTerrain(c.mesh.geometry as THREE.PlaneGeometry, idx);
      populateChunkEntities(c, idx, runId + 1);
    });
    const y0 = getSkiHeight(0, 0) + 0.08;
    for (let i = 0; i < TRAIL_POINTS; i++) {
      trailState.leftPts[i * 3] = -0.25;
      trailState.leftPts[i * 3 + 1] = y0;
      trailState.leftPts[i * 3 + 2] = 0;
      trailState.rightPts[i * 3] = 0.25;
      trailState.rightPts[i * 3 + 1] = y0;
      trailState.rightPts[i * 3 + 2] = 0;
    }
    trailState.leftGeo.attributes.position.needsUpdate = true;
    trailState.rightGeo.attributes.position.needsUpdate = true;
  };

  useEffect(() => {
    const grp = terrainGroupRef.current;
    if (!grp) return;
    chunks.forEach((c) => grp.add(c.mesh));
    grp.add(trailState.leftLine);
    grp.add(trailState.rightLine);
    return () => {
      chunks.forEach((c) => grp.remove(c.mesh));
      grp.remove(trailState.leftLine);
      grp.remove(trailState.rightLine);
    };
  }, [chunks, trailState]);

  // Keyboard bindings (Carving, Flips, Grab, Jump, V=Camera POV, B=Snowboard/Ski)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const gMode = useGameStore.getState().mode;
      if (e.code === 'Escape') {
        if (gMode === 'skiing') useGameStore.getState().pauseSkiing();
        else if (gMode === 'paused') useGameStore.getState().resumeSkiing();
        return;
      }
      if (gMode !== 'skiing' && gMode !== 'paused') return;

      if (e.code === 'KeyV') {
        useGameStore.getState().toggleCameraView();
        soundManager.playClick();
        return;
      }
      if (e.code === 'KeyB') {
        useGameStore.getState().toggleGearType();
        soundManager.playClick();
        return;
      }

      if (gMode !== 'skiing') return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') skiRuntime.inputLeft = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') skiRuntime.inputRight = true;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') skiRuntime.inputBoost = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') skiRuntime.inputBrake = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') skiRuntime.inputGrab = true;
      if (e.code === 'Space') {
        e.preventDefault();
        skiRuntime.inputJumpQueued = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') skiRuntime.inputLeft = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') skiRuntime.inputRight = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') skiRuntime.inputBoost = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') skiRuntime.inputBrake = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') skiRuntime.inputGrab = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const emitPowderExplosion = (cx: number, cy: number, cz: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const idx = sprayState.cursor;
      sprayState.cursor = (sprayState.cursor + 1) % SPRAY_COUNT;
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.8 + Math.random() * 5.8;
      sprayState.pos[idx * 3] = cx + (Math.random() - 0.5) * 1.4;
      sprayState.pos[idx * 3 + 1] = cy + 0.25;
      sprayState.pos[idx * 3 + 2] = cz + (Math.random() - 0.5) * 1.4;
      sprayState.vel[idx * 3] = Math.cos(ang) * spd;
      sprayState.vel[idx * 3 + 1] = 2.6 + Math.random() * 4.5;
      sprayState.vel[idx * 3 + 2] = Math.sin(ang) * spd + skiRuntime.speed * 0.2;
      sprayState.life[idx] = 0.55 + Math.random() * 0.45;
    }
  };

  const emitBushFoliageBurst = (bx: number, by: number, bz: number) => {
    for (let i = 0; i < 18; i++) {
      const idx = bushBurstState.cursor;
      bushBurstState.cursor = (bushBurstState.cursor + 1) % BUSH_BURST_COUNT;
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 4.5;
      bushBurstState.pos[idx * 3] = bx + (Math.random() - 0.5) * 1.1;
      bushBurstState.pos[idx * 3 + 1] = by + 0.6;
      bushBurstState.pos[idx * 3 + 2] = bz + (Math.random() - 0.5) * 1.1;
      bushBurstState.vel[idx * 3] = Math.cos(ang) * spd;
      bushBurstState.vel[idx * 3 + 1] = 2.5 + Math.random() * 4.2;
      bushBurstState.vel[idx * 3 + 2] = Math.sin(ang) * spd - skiRuntime.speed * 0.15;
      bushBurstState.life[idx] = 0.55 + Math.random() * 0.4;
    }
  };

  const syncInstances = (elapsedTime: number) => {
    let pineIdx = 0;
    let pineSnowIdx = 0;
    let rockIdx = 0;
    let bushIdx = 0;
    let signPostIdx = 0;
    let ridgeBoardIdx = 0;
    let greenBoardIdx = 0;
    let fenceIdx = 0;
    let starIdx = 0;
    let gateIdx = 0;
    let rampIdx = 0;
    let activeCheckpoint: CheckpointEntity | null = null;

    for (const c of chunks) {
      if (c.checkpoint.active) {
        if (!activeCheckpoint || c.checkpoint.z > activeCheckpoint.z) {
          activeCheckpoint = c.checkpoint;
        }
      }

      // Scenic border pines
      for (const bp of c.borderPines) {
        if (pineIdx >= MAX_PINES) break;
        _dummy.position.set(bp.x, bp.y + 0.9 * bp.scale, bp.z);
        _dummy.rotation.set(0, bp.x * 1.3, 0);
        _dummy.scale.setScalar(bp.scale);
        _dummy.updateMatrix();
        pineTrunkInstRef.current?.setMatrixAt(pineIdx, _dummy.matrix);

        _dummy.position.set(bp.x, bp.y + 3.25 * bp.scale, bp.z);
        _dummy.updateMatrix();
        pineCrownInstRef.current?.setMatrixAt(pineIdx, _dummy.matrix);

        if (bp.hasSnowCap && pineSnowIdx < MAX_PINES) {
          _dummy.position.set(bp.x, bp.y + 4.45 * bp.scale, bp.z);
          _dummy.scale.setScalar(bp.scale * 0.72);
          _dummy.updateMatrix();
          pineSnowInstRef.current?.setMatrixAt(pineSnowIdx, _dummy.matrix);
          pineSnowIdx++;
        }
        pineIdx++;
      }

      // Track obstacles
      for (const obs of c.obstacles) {
        if (obs.type === 'pine' && pineIdx < MAX_PINES) {
          _dummy.position.set(obs.x, obs.y + 0.85 * obs.scale, obs.z);
          _dummy.rotation.set(0, obs.rotY, 0);
          _dummy.scale.setScalar(obs.scale);
          _dummy.updateMatrix();
          pineTrunkInstRef.current?.setMatrixAt(pineIdx, _dummy.matrix);

          _dummy.position.set(obs.x, obs.y + 3.05 * obs.scale, obs.z);
          _dummy.updateMatrix();
          pineCrownInstRef.current?.setMatrixAt(pineIdx, _dummy.matrix);

          if (pineSnowIdx < MAX_PINES) {
            _dummy.position.set(obs.x, obs.y + 4.2 * obs.scale, obs.z);
            _dummy.scale.setScalar(obs.scale * 0.72);
            _dummy.updateMatrix();
            pineSnowInstRef.current?.setMatrixAt(pineSnowIdx, _dummy.matrix);
            pineSnowIdx++;
          }
          pineIdx++;
        } else if (obs.type === 'rock' && rockIdx < MAX_ROCKS) {
          _dummy.position.set(obs.x, obs.y + 0.45 * obs.scale, obs.z);
          _dummy.rotation.set(0.2, obs.rotY, 0.15);
          _dummy.scale.set(obs.scale * 1.25, obs.scale * 0.8, obs.scale * 1.1);
          _dummy.updateMatrix();
          rockInstRef.current?.setMatrixAt(rockIdx, _dummy.matrix);
          rockIdx++;
        }
      }

      // Pass-through Alpine Bushes
      for (const b of c.bushes) {
        if (bushIdx >= MAX_BUSHES) break;
        const s = b.blasted ? b.scale * 0.35 : b.scale;
        _dummy.position.set(b.x, b.y + 0.55 * s, b.z);
        _dummy.rotation.set(0, b.rotY, 0);
        _dummy.scale.set(s * 1.25, s * 0.82, s * 1.25);
        _dummy.updateMatrix();
        bushInstRef.current?.setMatrixAt(bushIdx, _dummy.matrix);
        bushIdx++;
      }

      // Wooden RIDGE Signs & Green Trail Markers
      for (const sg of c.signs) {
        if (signPostIdx >= MAX_SIGNS) break;
        _dummy.position.set(sg.x, sg.y + 1.35, sg.z);
        _dummy.rotation.set(0, sg.rotY, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        signPostInstRef.current?.setMatrixAt(signPostIdx, _dummy.matrix);
        signPostIdx++;

        if (sg.kind === 'ridge' && ridgeBoardIdx < MAX_SIGNS) {
          _dummy.position.set(sg.x, sg.y + 2.5, sg.z);
          _dummy.rotation.set(0, sg.rotY, 0);
          _dummy.scale.setScalar(1);
          _dummy.updateMatrix();
          ridgeBoardInstRef.current?.setMatrixAt(ridgeBoardIdx, _dummy.matrix);
          ridgeBoardIdx++;
        } else if (sg.kind === 'green' && greenBoardIdx < MAX_SIGNS) {
          _dummy.position.set(sg.x, sg.y + 2.45, sg.z);
          _dummy.rotation.set(0, sg.rotY, 0);
          _dummy.scale.setScalar(1);
          _dummy.updateMatrix();
          greenBoardInstRef.current?.setMatrixAt(greenBoardIdx, _dummy.matrix);
          greenBoardIdx++;
        }
      }

      // Outer Turn Safety Fences
      for (const f of c.fences) {
        if (fenceIdx >= MAX_FENCES) break;
        _dummy.position.set(f.x, f.y + 0.78, f.z);
        _dummy.rotation.set(0, f.rotY, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        fenceInstRef.current?.setMatrixAt(fenceIdx, _dummy.matrix);
        fenceIdx++;
      }

      // Golden Collectible Stars
      for (const st of c.collectibles) {
        if (starIdx >= MAX_STARS || st.collected) continue;
        _dummy.position.set(st.x, st.y + Math.sin(elapsedTime * 3.5 + st.z) * 0.25, st.z);
        _dummy.rotation.set(0, elapsedTime * 2.4 + st.z, 0.35);
        _dummy.scale.setScalar(0.64);
        _dummy.updateMatrix();
        starInstRef.current?.setMatrixAt(starIdx, _dummy.matrix);
        starIdx++;
      }

      // Slalom Gates
      for (const g of c.gates) {
        if (gateIdx >= MAX_GATES) break;
        const yL = getSkiHeight(g.x - g.halfWidth, g.z);
        const yR = getSkiHeight(g.x + g.halfWidth, g.z);
        _dummy.position.set(g.x - g.halfWidth, yL + 2.1, g.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        gateLeftInstRef.current?.setMatrixAt(gateIdx, _dummy.matrix);

        _dummy.position.set(g.x + g.halfWidth, yR + 2.1, g.z);
        _dummy.updateMatrix();
        gateRightInstRef.current?.setMatrixAt(gateIdx, _dummy.matrix);
        gateIdx++;
      }

      // Snow Kickers / Jump Ramps
      for (const r of c.ramps) {
        if (rampIdx >= MAX_RAMPS) break;
        _dummy.position.set(r.x, r.y + 0.56, r.z);
        _dummy.rotation.set(0.36, r.rotY, 0);
        _dummy.scale.set(4.2, 1.15, 5.6);
        _dummy.updateMatrix();
        rampInstRef.current?.setMatrixAt(rampIdx, _dummy.matrix);
        rampIdx++;
      }
    }

    const flush = (ref: React.RefObject<THREE.InstancedMesh>, count: number) => {
      if (!ref.current) return;
      ref.current.count = count;
      ref.current.instanceMatrix.needsUpdate = true;
    };

    flush(pineTrunkInstRef, pineIdx);
    flush(pineCrownInstRef, pineIdx);
    flush(pineSnowInstRef, pineSnowIdx);
    flush(rockInstRef, rockIdx);
    flush(bushInstRef, bushIdx);
    flush(signPostInstRef, signPostIdx);
    flush(ridgeBoardInstRef, ridgeBoardIdx);
    flush(greenBoardInstRef, greenBoardIdx);
    flush(fenceInstRef, fenceIdx);
    flush(starInstRef, starIdx);
    flush(gateLeftInstRef, gateIdx);
    flush(gateRightInstRef, gateIdx);
    flush(rampInstRef, rampIdx);

    // Position the grand Twin Christmas Tree Checkpoint Archway aligned to the S-curve!
    if (checkpointGroupRef.current) {
      if (activeCheckpoint) {
        checkpointGroupRef.current.visible = true;
        checkpointGroupRef.current.position.set(
          activeCheckpoint.x,
          activeCheckpoint.y,
          activeCheckpoint.z,
        );
        checkpointGroupRef.current.rotation.set(0, activeCheckpoint.rotY, 0);
      } else {
        checkpointGroupRef.current.visible = false;
      }
    }
  };

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    const game = useGameStore.getState();

    slopeUniforms.uTime.value = t;
    slopeUniforms.uNightFactor.value = envRuntime.dayNight.nightFactor;

    if (!isSkiVisible) {
      soundManager.updateSkiLoop(false, 0, 0, false);
      return;
    }

    if (lastRunId.current !== skiRuntime.runId) {
      lastRunId.current = skiRuntime.runId;
      rebuildAllChunks(skiRuntime.runId);
      skiRuntime.x = getTrackCenterX(0);
      skiRuntime.y = getSkiHeight(skiRuntime.x, 0);
      cliffLaunchCooldown.current = 0;
    }

    if (cpStarLeftRef.current && cpStarRightRef.current) {
      cpStarLeftRef.current.rotation.y += dt * 1.4;
      cpStarRightRef.current.rotation.y -= dt * 1.4;
    }

    if (game.mode !== 'skiing') {
      soundManager.updateSkiLoop(false, 0, 0, false);
      syncInstances(t);
      return;
    }

    // --- 1. Controls, Carving & High-Speed Downhill Kinematics ---
    let steer = skiRuntime.touchSteer;
    if (skiRuntime.inputLeft) steer -= 1;
    if (skiRuntime.inputRight) steer += 1;
    steer = clamp(steer, -1, 1);

    const isBoostHeld = skiRuntime.inputBoost || (!skiRuntime.airborne && skiRuntime.inputGrab);
    skiRuntime.tucking = !skiRuntime.airborne && isBoostHeld;
    skiRuntime.braking = !skiRuntime.airborne && skiRuntime.inputBrake;

    const progressSpeedBoost = Math.min(16, skiRuntime.distance * 0.0095);
    let targetSpeed = SKI_CONFIG.baseSpeed + progressSpeedBoost;
    if (skiRuntime.tucking) targetSpeed += SKI_CONFIG.boostExtraSpeed;
    if (skiRuntime.braking) targetSpeed = SKI_CONFIG.minSpeed;
    if (!skiRuntime.airborne) {
      targetSpeed -= Math.abs(steer) * 3.6;
    }
    targetSpeed = clamp(targetSpeed, SKI_CONFIG.minSpeed, SKI_CONFIG.maxSpeed);

    skiRuntime.speed = damp(skiRuntime.speed, targetSpeed, skiRuntime.braking ? 5.2 : 2.3, dt);
    skiRuntime.speedNorm = clamp(
      (skiRuntime.speed - SKI_CONFIG.minSpeed) / (SKI_CONFIG.maxSpeed - SKI_CONFIG.minSpeed),
      0,
      1,
    );
    skiRuntime.yaw = damp(skiRuntime.yaw, -steer * SKI_CONFIG.maxYaw, 7.5, dt);
    skiRuntime.roll = damp(skiRuntime.roll, -steer * 0.48, 8.5, dt);
    skiRuntime.carvingIntensity = skiRuntime.airborne
      ? 0
      : clamp(Math.abs(steer) + (skiRuntime.braking ? 0.65 : 0), 0, 1);

    const lateralSpeed = steer * SKI_CONFIG.steerSpeed * (skiRuntime.airborne ? 0.56 : 1.0);
    skiRuntime.vx = damp(skiRuntime.vx, lateralSpeed, 8.2, dt);

    // Move along S-curve corridor (softly guided by valley canyon walls!)
    skiRuntime.z -= skiRuntime.speed * dt;
    skiRuntime.distance = Math.max(0, -skiRuntime.z);

    const trackCenterX = getTrackCenterX(skiRuntime.z);
    const maxOffset = SKI_CONFIG.trackHalfWidth - 1.4;
    const rawNextX = skiRuntime.x + skiRuntime.vx * dt;
    // Slight natural downhill drift following the banked S-curve berm!
    const aheadCenterX = getTrackCenterX(skiRuntime.z - 4);
    const curveFollow = (aheadCenterX - trackCenterX) * 0.14;
    skiRuntime.x = clamp(rawNextX + curveFollow, trackCenterX - maxOffset, trackCenterX + maxOffset);

    if (skiRuntime.invincibleTimer > 0) {
      skiRuntime.invincibleTimer = Math.max(0, skiRuntime.invincibleTimer - dt);
    }
    if (skiRuntime.landingImpact > 0) {
      skiRuntime.landingImpact = Math.max(0, skiRuntime.landingImpact - dt * 3.2);
    }
    if (cliffLaunchCooldown.current > 0) {
      cliffLaunchCooldown.current = Math.max(0, cliffLaunchCooldown.current - dt);
    }

    // --- 2. Ground Tracking, Cliff Launches & Airborne Tricks (Backflip / Frontflip / Spin / Grab!) ---
    const groundY = getSkiHeight(skiRuntime.x, skiRuntime.z);
    const cliffInfo = getCliffElevationDelta(skiRuntime.z);

    // Automatic exhilarating launch off natural alpine cliff lips!
    if (!skiRuntime.airborne && cliffInfo.isLip && cliffLaunchCooldown.current <= 0 && skiRuntime.speed > 20) {
      cliffLaunchCooldown.current = 3.5;
      skiRuntime.airborne = true;
      skiRuntime.vy = SKI_CONFIG.cliffPopVelocity + skiRuntime.speedNorm * 5.0;
      skiRuntime.airTime = 0;
      skiRuntime.airFlipAccum = 0;
      skiRuntime.airSpinAccum = 0;
      skiRuntime.didGrab = false;
      soundManager.playJump();
      game.addBonus(100, '🏔️ 飞跃断崖！按 W/S 空翻 · Shift 抓板', 'cyan', false);
    }

    if (skiRuntime.inputJumpQueued) {
      skiRuntime.inputJumpQueued = false;
      if (!skiRuntime.airborne) {
        skiRuntime.airborne = true;
        skiRuntime.vy = SKI_CONFIG.jumpVelocity;
        skiRuntime.airTime = 0;
        skiRuntime.airFlipAccum = 0;
        skiRuntime.airSpinAccum = 0;
        skiRuntime.didGrab = false;
        soundManager.playJump();
      }
    }

    let liveTrickText: string | null = null;

    if (skiRuntime.airborne) {
      skiRuntime.airTime += dt;
      skiRuntime.vy -= SKI_CONFIG.gravity * dt;
      skiRuntime.y += skiRuntime.vy * dt;
      skiRuntime.airHeight = Math.max(0, skiRuntime.y - groundY);

      // Frontflip (W) & Backflip (S)
      if (skiRuntime.inputBoost && skiRuntime.airTime > 0.08) {
        const dPitch = -dt * 6.8;
        skiRuntime.pitchAngle += dPitch;
        skiRuntime.airFlipAccum += Math.abs(dPitch);
      } else if (skiRuntime.inputBrake && skiRuntime.airTime > 0.08) {
        const dPitch = dt * 6.8;
        skiRuntime.pitchAngle += dPitch;
        skiRuntime.airFlipAccum += Math.abs(dPitch);
      } else if (skiRuntime.airHeight < 3.5 && skiRuntime.vy < 0) {
        // Gentle auto-leveling right before touchdown so stunts land heroically!
        const nearestTurn = Math.round(skiRuntime.pitchAngle / (Math.PI * 2)) * Math.PI * 2;
        skiRuntime.pitchAngle = damp(skiRuntime.pitchAngle, nearestTurn, 9, dt);
      }

      // 360 / 720 Spin (A/D)
      if (Math.abs(steer) > 0.25 && skiRuntime.airTime > 0.1) {
        const dSpin = -steer * dt * 6.6;
        skiRuntime.spinAngle += dSpin;
        skiRuntime.airSpinAccum += Math.abs(dSpin);
      }

      // Indy / X-Cross Grab (Shift)
      skiRuntime.grabbing = skiRuntime.inputGrab && skiRuntime.airTime > 0.06;
      if (skiRuntime.grabbing) skiRuntime.didGrab = true;

      // Live Airborne Trick Callout for HUD
      const flips = Math.floor((skiRuntime.airFlipAccum + 1.1) / (Math.PI * 2));
      const spins = Math.floor((skiRuntime.airSpinAccum + 1.2) / (Math.PI * 2));
      const parts: string[] = [];
      if (flips > 0) parts.push(skiRuntime.pitchAngle >= 0 ? `BACKFLIP ×${flips}` : `FRONTFLIP ×${flips}`);
      if (spins > 0) parts.push(`${spins * 360}° SPIN`);
      if (skiRuntime.grabbing || skiRuntime.didGrab) parts.push('BOARD GRAB');
      if (parts.length > 0) {
        liveTrickText = parts.join(' · ');
      } else if (skiRuntime.airHeight > 2.8) {
        liveTrickText = `AIRTIME ${skiRuntime.airTime.toFixed(1)}s`;
      }

      // Touchdown!
      if (skiRuntime.y <= groundY) {
        const bigAir = skiRuntime.airTime > 0.55;
        skiRuntime.y = groundY;
        skiRuntime.vy = 0;
        skiRuntime.airborne = false;
        skiRuntime.airHeight = 0;
        skiRuntime.grabbing = false;

        // Calculate Stunt Score & Explosive Landing Powder Burst!
        const finalFlips = Math.floor((skiRuntime.airFlipAccum + 1.25) / (Math.PI * 2));
        const finalSpins = Math.floor((skiRuntime.airSpinAccum + 1.25) / (Math.PI * 2));
        let stuntScore = 0;
        const labels: string[] = [];
        if (finalFlips > 0) {
          stuntScore += finalFlips * SKI_CONFIG.flipPoints;
          labels.push(skiRuntime.pitchAngle >= 0 ? `后空翻 ×${finalFlips}` : `前空翻 ×${finalFlips}`);
        }
        if (finalSpins > 0) {
          stuntScore += finalSpins * SKI_CONFIG.spinPoints;
          labels.push(`${finalSpins * 360}° 转体`);
        }
        if (skiRuntime.didGrab && skiRuntime.airTime > 0.35) {
          stuntScore += SKI_CONFIG.grabPoints;
          labels.push('空中抓板');
        }

        if (stuntScore > 0) {
          game.addBonus(stuntScore, `🔥 完美落地！${labels.join(' + ')}`, 'gold', true);
          soundManager.playCollect();
        } else if (bigAir) {
          game.addBonus(120, '🦅 断崖凌空飞跃!', 'cyan', false);
        }

        if (bigAir || stuntScore > 0) {
          skiRuntime.landingImpact = 1.0;
          emitPowderExplosion(skiRuntime.x, groundY, skiRuntime.z, 52);
          soundManager.playLandingPowder();
        }

        skiRuntime.pitchAngle = 0;
        skiRuntime.spinAngle = 0;
        skiRuntime.airFlipAccum = 0;
        skiRuntime.airSpinAccum = 0;
        skiRuntime.didGrab = false;
        skiRuntime.airTime = 0;
      }
    } else {
      skiRuntime.y = groundY;
      skiRuntime.airHeight = 0;
      skiRuntime.grabbing = false;
      skiRuntime.pitchAngle = damp(skiRuntime.pitchAngle, 0, 14, dt);
      skiRuntime.spinAngle = damp(skiRuntime.spinAngle, 0, 14, dt);
    }

    // --- 3. Chunk Recycling ---
    let highestChunkIndex = 0;
    for (const c of chunks) {
      if (c.chunkIndex > highestChunkIndex) highestChunkIndex = c.chunkIndex;
    }

    for (const c of chunks) {
      const chunkFarZ = -(c.chunkIndex + 1) * SKI_CONFIG.chunkLength;
      if (skiRuntime.z < chunkFarZ - 28) {
        const nextIdx = highestChunkIndex + 1;
        highestChunkIndex = nextIdx;
        const zCenter = -nextIdx * SKI_CONFIG.chunkLength - SKI_CONFIG.chunkLength * 0.5;
        c.mesh.position.set(0, 0, zCenter);
        updateChunkTerrain(c.mesh.geometry as THREE.PlaneGeometry, nextIdx);
        populateChunkEntities(c, nextIdx, skiRuntime.runId + 1);
      }
    }

    // --- 4. Collision, Pass-Through Bushes, Near-Miss, Ramps, Gates & Christmas Tree Checkpoints ---
    for (const c of chunks) {
      const zNear = -c.chunkIndex * SKI_CONFIG.chunkLength;
      const zFar = -(c.chunkIndex + 1) * SKI_CONFIG.chunkLength;
      if (skiRuntime.z > zNear + 8 || skiRuntime.z < zFar - 8) continue;

      // Solid Obstacles + Near Miss
      for (const obs of c.obstacles) {
        const dx = skiRuntime.x - obs.x;
        const dz = skiRuntime.z - obs.z;
        const dist = Math.hypot(dx, dz);
        const hitRadius = obs.radius + 0.52;
        const clearAbove =
          obs.type === 'rock' ? skiRuntime.airHeight > 1.35 : skiRuntime.airHeight > 4.2;

        if (dist < hitRadius && !clearAbove) {
          if (skiRuntime.invincibleTimer <= 0) {
            soundManager.playHit();
            game.takeDamage();
          }
        } else if (
          !obs.nearMissed &&
          !clearAbove &&
          dist < hitRadius + 1.55 &&
          dz < 0 &&
          skiRuntime.speed > 21
        ) {
          obs.nearMissed = true;
          game.addBonus(SKI_CONFIG.nearMissPoints, '⚡ 极限擦肩 Near Miss!', 'cyan', true);
          soundManager.playGate();
        }
      }

      // Pass-Through Alpine Bushes (Zero Damage -> Foliage Explosion + Fun Micro-Bonus!)
      for (const b of c.bushes) {
        if (b.blasted) continue;
        const dist = Math.hypot(skiRuntime.x - b.x, skiRuntime.z - b.z);
        if (dist < 1.85 && skiRuntime.airHeight < 1.2) {
          b.blasted = true;
          emitBushFoliageBurst(b.x, b.y, b.z);
          soundManager.playBushRustle();
          game.addBonus(SKI_CONFIG.bushPoints, '🌿 冲林越野!', 'emerald', false);
        }
      }

      // Collectible Stars
      for (const st of c.collectibles) {
        if (st.collected) continue;
        const dist = Math.hypot(skiRuntime.x - st.x, skiRuntime.z - st.z);
        if (dist < 2.3 && Math.abs(skiRuntime.y + 1.0 - st.y) < 3.0) {
          st.collected = true;
          soundManager.playCollect();
          game.addBonus(SKI_CONFIG.starPoints, '⭐ 收集圣诞星!', 'gold', true);
        }
      }

      // Slalom Gates
      for (const g of c.gates) {
        if (g.passed) continue;
        if (skiRuntime.z < g.z && skiRuntime.z > g.z - 5.2) {
          if (Math.abs(skiRuntime.x - g.x) < g.halfWidth) {
            g.passed = true;
            soundManager.playGate();
            game.addBonus(SKI_CONFIG.gatePoints, '🚩 穿过山脊旗门!', 'emerald', true);
          }
        }
      }

      // Snow Kickers / Jump Ramps
      for (const r of c.ramps) {
        if (r.triggered) continue;
        if (Math.abs(skiRuntime.x - r.x) < 2.6 && Math.abs(skiRuntime.z - r.z) < 3.0 && !skiRuntime.airborne) {
          r.triggered = true;
          skiRuntime.airborne = true;
          skiRuntime.vy = SKI_CONFIG.rampJumpVelocity;
          skiRuntime.airTime = 0;
          skiRuntime.airFlipAccum = 0;
          skiRuntime.airSpinAccum = 0;
          skiRuntime.didGrab = false;
          soundManager.playJump();
          game.addBonus(90, '🚀 跳台大腾空！按 W/S 空翻 · Shift 抓板', 'cyan', false);
        }
      }

      // Twin Christmas Tree Checkpoint!
      if (c.checkpoint.active && !c.checkpoint.passed && skiRuntime.z <= c.checkpoint.z) {
        c.checkpoint.passed = true;
        soundManager.playCheckpoint();
        const nextZone = SKI_ZONES[c.checkpoint.index % SKI_ZONES.length];
        game.passCheckpoint(c.checkpoint.index, nextZone.name);
      }
    }

    // --- 5. Update Carved Trails & Snow / Bush Particle Buffers ---
    trailState.sampleTimer += dt;
    if (trailState.sampleTimer > 0.028) {
      trailState.sampleTimer = 0;
      const lp = trailState.leftPts;
      const rp = trailState.rightPts;
      for (let i = TRAIL_POINTS - 1; i > 0; i--) {
        lp[i * 3] = lp[(i - 1) * 3];
        lp[i * 3 + 1] = lp[(i - 1) * 3 + 1];
        lp[i * 3 + 2] = lp[(i - 1) * 3 + 2];
        rp[i * 3] = rp[(i - 1) * 3];
        rp[i * 3 + 1] = rp[(i - 1) * 3 + 1];
        rp[i * 3 + 2] = rp[(i - 1) * 3 + 2];
      }
      const spread = game.gearType === 'snowboard' ? 0.14 : 0.3;
      const cosY = Math.cos(skiRuntime.yaw);
      const sinY = Math.sin(skiRuntime.yaw);
      const trailY = skiRuntime.airborne ? skiRuntime.y : groundY + 0.08;
      lp[0] = skiRuntime.x - spread * cosY;
      lp[1] = trailY;
      lp[2] = skiRuntime.z + spread * sinY;
      rp[0] = skiRuntime.x + spread * cosY;
      rp[1] = trailY;
      rp[2] = skiRuntime.z - spread * sinY;
      trailState.leftGeo.attributes.position.needsUpdate = true;
      trailState.rightGeo.attributes.position.needsUpdate = true;
    }

    // Carving powder spray & landing explosion updates
    if (sprayRef.current) {
      const emitCount = skiRuntime.airborne ? 0 : Math.ceil(1 + skiRuntime.carvingIntensity * 5);
      for (let e = 0; e < emitCount; e++) {
        const idx = sprayState.cursor;
        sprayState.cursor = (sprayState.cursor + 1) % SPRAY_COUNT;
        sprayState.pos[idx * 3] = skiRuntime.x + (Math.random() - 0.5) * 0.8;
        sprayState.pos[idx * 3 + 1] = groundY + 0.16;
        sprayState.pos[idx * 3 + 2] = skiRuntime.z + 0.7;
        sprayState.vel[idx * 3] = -steer * 4.6 + (Math.random() - 0.5) * 2.8;
        sprayState.vel[idx * 3 + 1] = 1.8 + Math.random() * 2.8 + skiRuntime.carvingIntensity * 2.5;
        sprayState.vel[idx * 3 + 2] = skiRuntime.speed * 0.25 + Math.random() * 2.2;
        sprayState.life[idx] = 0.45 + Math.random() * 0.35;
      }

      for (let i = 0; i < SPRAY_COUNT; i++) {
        if (sprayState.life[i] > 0) {
          sprayState.life[i] -= dt;
          sprayState.pos[i * 3] += sprayState.vel[i * 3] * dt;
          sprayState.pos[i * 3 + 1] += sprayState.vel[i * 3 + 1] * dt;
          sprayState.pos[i * 3 + 2] += sprayState.vel[i * 3 + 2] * dt;
          sprayState.vel[i * 3 + 1] -= 10.0 * dt;
        } else {
          sprayState.pos[i * 3 + 1] = -9999;
        }
      }
      sprayState.geo.attributes.position.needsUpdate = true;
    }

    // Bush foliage burst update
    if (bushBurstRef.current) {
      for (let i = 0; i < BUSH_BURST_COUNT; i++) {
        if (bushBurstState.life[i] > 0) {
          bushBurstState.life[i] -= dt;
          bushBurstState.pos[i * 3] += bushBurstState.vel[i * 3] * dt;
          bushBurstState.pos[i * 3 + 1] += bushBurstState.vel[i * 3 + 1] * dt;
          bushBurstState.pos[i * 3 + 2] += bushBurstState.vel[i * 3 + 2] * dt;
          bushBurstState.vel[i * 3 + 1] -= 11.5 * dt;
        } else {
          bushBurstState.pos[i * 3 + 1] = -9999;
        }
      }
      bushBurstState.geo.attributes.position.needsUpdate = true;
    }

    // Sync props, HUD & Web Audio ski loop
    const currentBiome = getSkiBiomeAtDistance(skiRuntime.distance);
    syncInstances(t);
    game.syncHudStats(skiRuntime.distance, skiRuntime.speed, currentBiome.zone.badge, liveTrickText);
    soundManager.updateSkiLoop(true, skiRuntime.speed, skiRuntime.carvingIntensity, skiRuntime.airborne);
  });

  return (
    <group visible={isSkiVisible}>
      {/* S-Curved Biome-Blended Mountain Chunks & Carved Trails */}
      <group ref={terrainGroupRef} />

      {/* Instanced Alpine Pines */}
      <instancedMesh ref={pineTrunkInstRef} args={[undefined, undefined, MAX_PINES]} frustumCulled={false}>
        <cylinderGeometry args={[0.2, 0.34, 2.0, 6]} />
        <meshStandardMaterial color="#4a3324" roughness={0.95} flatShading />
      </instancedMesh>
      <instancedMesh ref={pineCrownInstRef} args={[undefined, undefined, MAX_PINES]} castShadow frustumCulled={false}>
        <coneGeometry args={[1.7, 4.6, 7]} />
        <meshStandardMaterial color="#184737" roughness={0.85} flatShading />
      </instancedMesh>
      <instancedMesh ref={pineSnowInstRef} args={[undefined, undefined, MAX_PINES]} frustumCulled={false}>
        <coneGeometry args={[1.4, 2.45, 7]} />
        <meshStandardMaterial color="#f0f7ff" roughness={0.8} flatShading />
      </instancedMesh>

      {/* Instanced Granite Boulders */}
      <instancedMesh ref={rockInstRef} args={[undefined, undefined, MAX_ROCKS]} castShadow frustumCulled={false}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#586678" roughness={0.9} flatShading />
      </instancedMesh>

      {/* Instanced Pass-Through Lush Alpine Shrubs */}
      <instancedMesh ref={bushInstRef} args={[undefined, undefined, MAX_BUSHES]} frustumCulled={false}>
        <dodecahedronGeometry args={[0.92, 0]} />
        <meshStandardMaterial color="#4f7a32" roughness={0.88} flatShading />
      </instancedMesh>

      {/* Authentic Backcountry Wooden RIDGE Signs & Green Alpine Markers */}
      <instancedMesh ref={signPostInstRef} args={[undefined, undefined, MAX_SIGNS]} frustumCulled={false}>
        <cylinderGeometry args={[0.09, 0.11, 2.7, 6]} />
        <meshStandardMaterial color="#523724" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={ridgeBoardInstRef} args={[undefined, undefined, MAX_SIGNS]} frustumCulled={false}>
        <boxGeometry args={[2.25, 0.85, 0.14]} />
        <meshStandardMaterial map={ridgeSignTex} roughness={0.75} />
      </instancedMesh>
      <instancedMesh ref={greenBoardInstRef} args={[undefined, undefined, MAX_SIGNS]} frustumCulled={false}>
        <boxGeometry args={[1.1, 1.1, 0.12]} />
        <meshStandardMaterial map={greenMarkerTex} roughness={0.6} />
      </instancedMesh>

      {/* Outer Turn Orange-Red Alpine Safety Fences */}
      <instancedMesh ref={fenceInstRef} args={[undefined, undefined, MAX_FENCES]} frustumCulled={false}>
        <boxGeometry args={[7.2, 1.25, 0.18]} />
        <meshStandardMaterial color="#f95738" roughness={0.75} transparent opacity={0.88} />
      </instancedMesh>

      {/* Spinning Golden Christmas Stars (Bloom!) */}
      <instancedMesh ref={starInstRef} args={[undefined, undefined, MAX_STARS]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color={[2.3, 1.8, 0.45]} toneMapped={false} />
      </instancedMesh>

      {/* Slalom Gate Poles */}
      <instancedMesh ref={gateLeftInstRef} args={[undefined, undefined, MAX_GATES]} frustumCulled={false}>
        <cylinderGeometry args={[0.12, 0.14, 4.2, 6]} />
        <meshBasicMaterial color={[2.1, 0.38, 0.45]} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={gateRightInstRef} args={[undefined, undefined, MAX_GATES]} frustumCulled={false}>
        <cylinderGeometry args={[0.12, 0.14, 4.2, 6]} />
        <meshBasicMaterial color={[0.32, 1.75, 2.2]} toneMapped={false} />
      </instancedMesh>

      {/* Snow Kickers / Jump Ramps */}
      <instancedMesh ref={rampInstRef} args={[undefined, undefined, MAX_RAMPS]} receiveShadow frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#d2ecff" roughness={0.62} flatShading />
      </instancedMesh>

      {/* Grand Twin Christmas Tree Checkpoint Archway (Aligned to S-Curve!) */}
      <group ref={checkpointGroupRef} visible={false}>
        {[-10.5, 10.5].map((xPos, idx) => (
          <group key={idx} position={[xPos, 0, 0]}>
            <mesh position={[0, 1.0, 0]} castShadow>
              <cylinderGeometry args={[0.45, 0.65, 2.2, 7]} />
              <meshStandardMaterial color="#4a3121" flatShading />
            </mesh>
            <mesh position={[0, 3.6, 0]} castShadow>
              <coneGeometry args={[3.4, 4.8, 9]} />
              <meshStandardMaterial color="#184d3b" flatShading />
            </mesh>
            <mesh position={[0, 6.4, 0]} castShadow>
              <coneGeometry args={[2.5, 4.0, 9]} />
              <meshStandardMaterial color="#1f5e48" flatShading />
            </mesh>
            <mesh position={[0, 8.6, 0]} castShadow>
              <coneGeometry args={[1.5, 3.0, 9]} />
              <meshStandardMaterial color="#e8f4ff" flatShading />
            </mesh>
            <mesh ref={idx === 0 ? cpStarLeftRef : cpStarRightRef} position={[0, 10.4, 0]}>
              <octahedronGeometry args={[0.7, 0]} />
              <meshBasicMaterial color={[2.5, 2.0, 0.6]} toneMapped={false} />
            </mesh>
            <mesh position={[0, 4.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[2.3, 0.11, 6, 20]} />
              <meshBasicMaterial color={[2.2, 0.75, 0.4]} toneMapped={false} />
            </mesh>
            <mesh position={[0, 6.6, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[1.65, 0.1, 6, 20]} />
              <meshBasicMaterial color={[0.45, 2.0, 1.5]} toneMapped={false} />
            </mesh>
          </group>
        ))}

        {/* Luminous Arch Strand connecting the Twin Christmas Trees */}
        <mesh position={[0, 7.8, 0]}>
          <boxGeometry args={[21, 0.26, 0.26]} />
          <meshBasicMaterial color={[2.3, 1.9, 0.75]} toneMapped={false} />
        </mesh>
        <pointLight position={[0, 6.8, 0]} color="#ffd275" intensity={15} distance={38} decay={1.8} />
      </group>

      {/* Switchable Snowboard / Twin-Ski Rider with Flips & Grabs */}
      <SkierModel />

      {/* Powder Carving Spray & Explosive Landing Cloud */}
      <points ref={sprayRef} geometry={sprayState.geo} frustumCulled={false}>
        <pointsMaterial color="#ffffff" size={0.55} transparent opacity={0.9} depthWrite={false} />
      </points>

      {/* Pass-Through Bush Foliage Burst Particles */}
      <points ref={bushBurstRef} geometry={bushBurstState.geo} frustumCulled={false}>
        <pointsMaterial color="#7bc94b" size={0.52} transparent opacity={0.92} depthWrite={false} />
      </points>
    </group>
  );
}
