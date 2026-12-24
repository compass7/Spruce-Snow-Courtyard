import { create } from 'zustand';
import { getCourseCenterX, getTerrainHeight } from './terrain';
import {
  CameraMode,
  COURSE_LENGTH,
  DEFAULT_SKI_CHARACTER_ID,
  GamePhase,
  Gear,
  GiftKind,
  LandmarkInfo,
  LightingPreset,
  MONT_BLANC_LANDMARKS,
  SKI_CHARACTERS,
  SkiCharacterId,
  SUMMIT_ELEVATION,
  ToastTone,
} from './types';

export interface ActiveBanner {
  landmark: LandmarkInfo;
  shownAt: number;
}

export interface TrickToast {
  id: number;
  label: string;
  points: number;
  tone: ToastTone;
}

type RiderEquipment = Record<SkiCharacterId, { gear: Gear }>;

interface MontBlancState {
  phase: GamePhase;
  prevPhaseBeforeAerial: GamePhase;
  cameraMode: CameraMode;
  lighting: LightingPreset;
  selectedCharacterId: SkiCharacterId;
  equipment: RiderEquipment;
  soundEnabled: boolean;
  showAerialRoute: boolean;
  aerialFocusZ: number;

  // Live snowboard telemetry
  altitudeM: number;
  distanceM: number;
  speedKmh: number;
  maxSpeedKmh: number;
  windKmh: number;
  headingDeg: number;
  score: number;
  highScore: number;
  flowCombo: number;
  overtakes: number;
  giftsCollected: number;
  rampsHit: number;
  collisions: number;
  airTimeTotal: number;
  elapsedSec: number;
  integrity: number;
  isAirborne: boolean;
  isCarving: boolean;
  isBraking: boolean;
  isTucking: boolean;
  boostTimer: number;
  magnetTimer: number;
  hasShield: boolean;
  hitFlashId: number;
  runId: number;

  activeBanner: ActiveBanner | null;
  visitedLandmarks: Record<string, boolean>;
  trickToast: TrickToast | null;

  startFromIntro: () => void;
  restartRun: () => void;
  resetToIntro: () => void;
  setPhase: (phase: GamePhase) => void;
  togglePause: () => void;
  toggleAerialView: (focusDistanceZ?: number) => void;
  setAerialFocusZ: (z: number) => void;
  toggleAerialRoute: () => void;
  cycleCameraMode: () => void;
  setCameraMode: (mode: CameraMode) => void;
  cycleLighting: () => void;
  setLighting: (preset: LightingPreset) => void;
  setSelectedCharacter: (id: SkiCharacterId) => void;
  setGear: (gear: Gear) => void;
  setSoundEnabled: (enabled: boolean) => void;
  toggleSound: () => void;

  updateTelemetry: (data: {
    altitudeM: number;
    distanceM: number;
    speedKmh: number;
    windKmh: number;
    headingDeg: number;
    elapsedSec: number;
    isAirborne: boolean;
    isCarving: boolean;
    isBraking: boolean;
    isTucking: boolean;
    flowCombo?: number;
    boostTimer?: number;
    magnetTimer?: number;
    hasShield?: boolean;
  }) => void;

  addScore: (
    points: number,
    label?: string,
    airSec?: number,
    isOvertake?: boolean,
    tone?: ToastTone,
  ) => void;
  collectGift: (points: number, label: string, kind: GiftKind) => void;
  recordRampLaunch: () => void;
  collideWithPerson: (penaltyPoints: number, label: string) => void;
  absorbShieldHit: (label: string) => void;
  hitHazard: () => void;
  triggerLandmark: (landmark: LandmarkInfo) => void;
  clearBanner: () => void;
  clearTrickToast: () => void;
  finishDescent: () => void;
}

let toastSeq = 0;

const MB_HIGH_SCORE_KEY = 'altay_sunset_snowboard_highscore_v2';
const MB_CHARACTER_KEY = 'altay_sunset_ski_character_v1';

const MB_EQUIPMENT_KEY = 'altay_sunset_ski_equipment_v1';

export function activeEquipment(state: MontBlancState) {
  return state.equipment[state.selectedCharacterId];
}

function loadEquipment(): RiderEquipment {
  let saved: Partial<RiderEquipment> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(MB_EQUIPMENT_KEY) ?? 'null');
  } catch {
    // Storage can be unavailable or contain an incomplete save.
  }
  const equipment = {} as RiderEquipment;
  for (const { id, defaultGear } of SKI_CHARACTERS) {
    const gear = saved?.[id]?.gear;
    equipment[id] = { gear: gear === 'snowboard' || gear === 'skis' ? gear : defaultGear };
  }
  return equipment;
}

function updateEquipment(state: MontBlancState, gear: Gear) {
  const equipment = { ...state.equipment, [state.selectedCharacterId]: { gear } };
  try {
    localStorage.setItem(MB_EQUIPMENT_KEY, JSON.stringify(equipment));
  } catch {
    // Keep the in-memory preferences even if the browser blocks local storage.
  }
  return { equipment };
}

function loadSelectedCharacter(): SkiCharacterId {
  try {
    const raw = localStorage.getItem(MB_CHARACTER_KEY) as SkiCharacterId | null;
    if (raw && SKI_CHARACTERS.some((c) => c.id === raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SKI_CHARACTER_ID;
}

function saveSelectedCharacter(id: SkiCharacterId) {
  try {
    localStorage.setItem(MB_CHARACTER_KEY, id);
  } catch {
    // ignore storage errors
  }
}

function loadHighScore(): number {
  try {
    const raw = localStorage.getItem(MB_HIGH_SCORE_KEY);
    return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(val: number) {
  try {
    localStorage.setItem(MB_HIGH_SCORE_KEY, String(Math.floor(val)));
  } catch {
    // ignore storage errors
  }
}

export const useMontBlancStore = create<MontBlancState>((set, get) => ({
  phase: 'intro',
  prevPhaseBeforeAerial: 'intro',
  cameraMode: 'cinematic',
  lighting: 'alpenglow',
  selectedCharacterId: loadSelectedCharacter(),
  equipment: loadEquipment(),
  soundEnabled: true,
  showAerialRoute: true,
  aerialFocusZ: -120,

  altitudeM: SUMMIT_ELEVATION,
  distanceM: 0,
  speedKmh: 0,
  maxSpeedKmh: 0,
  windKmh: 12,
  headingDeg: 0,
  score: 0,
  highScore: loadHighScore(),
  flowCombo: 1,
  overtakes: 0,
  giftsCollected: 0,
  rampsHit: 0,
  collisions: 0,
  airTimeTotal: 0,
  elapsedSec: 0,
  integrity: 3,
  isAirborne: false,
  isCarving: false,
  isBraking: false,
  isTucking: false,
  boostTimer: 0,
  magnetTimer: 0,
  hasShield: false,
  hitFlashId: 0,
  runId: 1,

  activeBanner: {
    landmark: MONT_BLANC_LANDMARKS[0],
    shownAt: Date.now(),
  },
  visitedLandmarks: { 'sunset-summit': true },
  trickToast: null,

  startFromIntro: () => {
    set({
      phase: 'playing',
      activeBanner: null,
    });
  },

  restartRun: () => {
    // Synchronously rewind liveSkier (x, y, z) before phase flips to 'playing' so
    // AlpineCamera and useFrame never see a 1-frame teleport or re-trigger finishDescent().
    const startZ = -8;
    const startX = getCourseCenterX(startZ);
    const startY = getTerrainHeight(startX, startZ);
    liveSkier.x = startX;
    liveSkier.y = startY;
    liveSkier.z = startZ;
    liveSkier.speed = 0;
    liveSkier.heading = 0;
    liveSkier.carveAngle = 0;
    liveSkier.runTime = 0;
    set((s) => ({
      phase: 'playing',
      altitudeM: SUMMIT_ELEVATION,
      distanceM: 0,
      speedKmh: 0,
      maxSpeedKmh: 0,
      windKmh: 12,
      headingDeg: 0,
      score: 0,
      flowCombo: 1,
      overtakes: 0,
      giftsCollected: 0,
      rampsHit: 0,
      collisions: 0,
      airTimeTotal: 0,
      elapsedSec: 0,
      integrity: 3,
      isAirborne: false,
      isCarving: false,
      isBraking: false,
      isTucking: false,
      boostTimer: 0,
      magnetTimer: 0,
      hasShield: false,
      runId: s.runId + 1,
      visitedLandmarks: { 'sunset-summit': true },
      activeBanner: null,
      trickToast: null,
    }));
  },

  resetToIntro: () => {
    const startZ = -8;
    const startX = getCourseCenterX(startZ);
    const startY = getTerrainHeight(startX, startZ);
    liveSkier.x = startX;
    liveSkier.y = startY;
    liveSkier.z = startZ;
    liveSkier.speed = 0;
    liveSkier.heading = 0;
    liveSkier.carveAngle = 0;
    liveSkier.runTime = 0;
    set((s) => ({
      phase: 'intro',
      prevPhaseBeforeAerial: 'intro',
      altitudeM: SUMMIT_ELEVATION,
      distanceM: 0,
      speedKmh: 0,
      maxSpeedKmh: 0,
      windKmh: 12,
      headingDeg: 0,
      score: 0,
      flowCombo: 1,
      overtakes: 0,
      giftsCollected: 0,
      rampsHit: 0,
      collisions: 0,
      airTimeTotal: 0,
      elapsedSec: 0,
      integrity: 3,
      isAirborne: false,
      isCarving: false,
      isBraking: false,
      isTucking: false,
      boostTimer: 0,
      magnetTimer: 0,
      hasShield: false,
      runId: s.runId + 1,
      visitedLandmarks: { 'sunset-summit': true },
      activeBanner: {
        landmark: MONT_BLANC_LANDMARKS[0],
        shownAt: Date.now(),
      },
      trickToast: null,
    }));
  },

  setPhase: (phase) => set({ phase }),

  togglePause: () => {
    const p = get().phase;
    if (p === 'playing') set({ phase: 'paused' });
    else if (p === 'paused') set({ phase: 'playing' });
  },

  toggleAerialView: (focusDistanceZ) => {
    const s = get();
    if (s.phase === 'aerial') {
      set({ phase: s.prevPhaseBeforeAerial });
    } else {
      const targetZ =
        typeof focusDistanceZ === 'number'
          ? -focusDistanceZ
          : Math.min(-40, liveSkier.z - 65);
      set({
        prevPhaseBeforeAerial: s.phase === 'paused' ? 'playing' : s.phase,
        phase: 'aerial',
        aerialFocusZ: targetZ,
      });
    }
  },

  setAerialFocusZ: (z) => set({ aerialFocusZ: z }),
  toggleAerialRoute: () => set((s) => ({ showAerialRoute: !s.showAerialRoute })),

  cycleCameraMode: () => {
    const order: CameraMode[] = ['cinematic', 'chase', 'pov'];
    const cur = get().cameraMode;
    set({ cameraMode: order[(order.indexOf(cur) + 1) % order.length] });
  },

  setCameraMode: (cameraMode) => set({ cameraMode }),

  cycleLighting: () => {
    const order: LightingPreset[] = ['alpenglow', 'summit', 'aurora'];
    const cur = get().lighting;
    set({ lighting: order[(order.indexOf(cur) + 1) % order.length] });
  },

  setLighting: (lighting) => set({ lighting }),
  setSelectedCharacter: (selectedCharacterId) => {
    saveSelectedCharacter(selectedCharacterId);
    set({ selectedCharacterId });
  },
  setGear: (gear) => {
    const state = get();
    if (state.phase === 'intro') set(updateEquipment(state, gear));
  },
  setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
  toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),

  updateTelemetry: (data) =>
    set((s) => ({
      altitudeM: data.altitudeM,
      distanceM: data.distanceM,
      speedKmh: data.speedKmh,
      windKmh: data.windKmh,
      headingDeg: data.headingDeg,
      elapsedSec: data.elapsedSec,
      isAirborne: data.isAirborne,
      isCarving: data.isCarving,
      isBraking: data.isBraking,
      isTucking: data.isTucking,
      flowCombo: data.flowCombo ?? s.flowCombo,
      boostTimer: data.boostTimer ?? s.boostTimer,
      magnetTimer: data.magnetTimer ?? s.magnetTimer,
      hasShield: data.hasShield ?? s.hasShield,
      maxSpeedKmh: Math.max(s.maxSpeedKmh, data.speedKmh),
    })),

  addScore: (points, label, airSec = 0, isOvertake = false, tone = 'gold') =>
    set((s) => {
      const nextScore = Math.max(0, s.score + Math.round(points));
      const nextHigh = Math.max(s.highScore, nextScore);
      if (nextHigh > s.highScore) saveHighScore(nextHigh);
      return {
        score: nextScore,
        highScore: nextHigh,
        airTimeTotal: s.airTimeTotal + airSec,
        overtakes: s.overtakes + (isOvertake ? 1 : 0),
        trickToast: label
          ? { id: ++toastSeq, label, points: Math.round(points), tone }
          : s.trickToast,
      };
    }),

  collectGift: (points, label, kind) =>
    set((s) => {
      const nextScore = s.score + Math.round(points);
      const nextHigh = Math.max(s.highScore, nextScore);
      if (nextHigh > s.highScore) saveHighScore(nextHigh);
      const tone: ToastTone =
        kind === 'boost' || kind === 'magnet'
          ? 'cyan'
          : kind === 'shield'
            ? 'emerald'
            : 'gold';
      return {
        score: nextScore,
        highScore: nextHigh,
        giftsCollected: s.giftsCollected + 1,
        boostTimer: kind === 'boost' ? liveSkier.boostTimer : s.boostTimer,
        magnetTimer: kind === 'magnet' ? liveSkier.magnetTimer : s.magnetTimer,
        hasShield: kind === 'shield' ? true : s.hasShield,
        trickToast: { id: ++toastSeq, label, points: Math.round(points), tone },
      };
    }),

  recordRampLaunch: () =>
    set((s) => ({
      rampsHit: s.rampsHit + 1,
    })),

  collideWithPerson: (penaltyPoints, label) =>
    set((s) => {
      const deduction = Math.abs(Math.round(penaltyPoints));
      const nextScore = Math.max(0, s.score - deduction);
      return {
        score: nextScore,
        flowCombo: 1,
        collisions: s.collisions + 1,
        hitFlashId: s.hitFlashId + 1,
        trickToast: {
          id: ++toastSeq,
          label,
          points: -deduction,
          tone: 'rose',
        },
      };
    }),

  absorbShieldHit: (label) =>
    set(() => ({
      hasShield: false,
      trickToast: {
        id: ++toastSeq,
        label,
        points: 0,
        tone: 'emerald',
      },
    })),

  hitHazard: () =>
    set(() => ({
      flowCombo: 1,
      trickToast: { id: ++toastSeq, label: '护网缓冲 · 稳住重心', points: 0, tone: 'gold' },
    })),

  triggerLandmark: (landmark) =>
    set((s) => {
      if (s.visitedLandmarks[landmark.id]) return s;
      const nextScore = s.score + 350;
      const nextHigh = Math.max(s.highScore, nextScore);
      if (nextHigh > s.highScore) saveHighScore(nextHigh);
      return {
        visitedLandmarks: { ...s.visitedLandmarks, [landmark.id]: true },
        activeBanner: { landmark, shownAt: Date.now() },
        score: nextScore,
        highScore: nextHigh,
      };
    }),

  clearBanner: () => set({ activeBanner: null }),
  clearTrickToast: () => set({ trickToast: null }),

  finishDescent: () =>
    set((s) => {
      const cleanBonus = s.collisions === 0 ? 500 : 0;
      const nextScore = s.score + 1500 + cleanBonus;
      const nextHigh = Math.max(s.highScore, nextScore);
      if (nextHigh > s.highScore) saveHighScore(nextHigh);
      return {
        phase: 'finished',
        distanceM: COURSE_LENGTH,
        altitudeM: MONT_BLANC_LANDMARKS[MONT_BLANC_LANDMARKS.length - 1].elevationM,
        activeBanner: {
          landmark: MONT_BLANC_LANDMARKS[MONT_BLANC_LANDMARKS.length - 1],
          shownAt: Date.now(),
        },
        score: nextScore,
        highScore: nextHigh,
      };
    }),
}));

export interface LiveSkierState {
  runTime: number;
  boardYaw: number;
  carveRate: number;
  tuckVisual: number;
  boostVisual: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  speed: number;
  heading: number;
  carveAngle: number;
  leanRoll: number;
  isAirborne: boolean;
  isBraking: boolean;
  isTucking: boolean;
  airTime: number;
  landingImpact: number;
  hurtFlash: number;
  invulnerableTimer: number;
  spinAngle: number;
  spinRate: number;
  airSpinAccum: number;
  grabAmount: number;
  didGrabInAir: boolean;
  launchedFromRamp: boolean;
  rampTier: 'none' | 'medium' | 'big';
  onRamp: boolean;
  boostTimer: number;
  magnetTimer: number;
  hasShield: boolean;
  stumbleTimer: number;
  cameraShake: number;
  pushVx: number;
  inSnowMist: number;
  valleyShade: number;
  collectedGiftIds: Set<string>;
  giftBurstEvent: { seq: number; x: number; y: number; z: number; color: string };
}

export const liveSkier: LiveSkierState = {
  runTime: 0,
  boardYaw: 0,
  carveRate: 0,
  tuckVisual: 0,
  boostVisual: 0,
  x: 0,
  y: 620,
  z: -6,
  vx: 0,
  vy: 0,
  vz: -4,
  speed: 0,
  heading: 0,
  carveAngle: 0,
  leanRoll: 0,
  isAirborne: false,
  isBraking: false,
  isTucking: false,
  airTime: 0,
  landingImpact: 0,
  hurtFlash: 0,
  invulnerableTimer: 0,
  spinAngle: 0,
  spinRate: 0,
  airSpinAccum: 0,
  grabAmount: 0,
  didGrabInAir: false,
  launchedFromRamp: false,
  rampTier: 'none',
  onRamp: false,
  boostTimer: 0,
  magnetTimer: 0,
  hasShield: false,
  stumbleTimer: 0,
  cameraShake: 0,
  pushVx: 0,
  inSnowMist: 0,
  valleyShade: 0,
  collectedGiftIds: new Set<string>(),
  giftBurstEvent: { seq: 0, x: 0, y: 0, z: 0, color: '#fbbf24' },
};

export const liveInput = {
  left: false,
  right: false,
  tuck: false,
  brake: false,
  jumpQueued: false,
  jumpHeld: false,
};
