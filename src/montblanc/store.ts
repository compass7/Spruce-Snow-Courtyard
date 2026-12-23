import { create } from 'zustand';
import {
  CameraMode,
  COURSE_LENGTH,
  GamePhase,
  LandmarkInfo,
  LightingPreset,
  MONT_BLANC_LANDMARKS,
  SUMMIT_ELEVATION,
} from './types';

export interface ActiveBanner {
  landmark: LandmarkInfo;
  shownAt: number;
}

export interface TrickToast {
  id: number;
  label: string;
  points: number;
}

interface MontBlancState {
  phase: GamePhase;
  prevPhaseBeforeAerial: GamePhase;
  cameraMode: CameraMode;
  lighting: LightingPreset;
  soundEnabled: boolean;
  musicEnabled: boolean;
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
  airTimeTotal: number;
  elapsedSec: number;
  integrity: number; // 0..3 balance gauge (restores smoothly in healing mode!)
  isAirborne: boolean;
  isCarving: boolean;
  isBraking: boolean;
  isTucking: boolean;
  runId: number;

  // Documentary milestone banner & trick feedback
  activeBanner: ActiveBanner | null;
  visitedLandmarks: Record<string, boolean>;
  trickToast: TrickToast | null;

  // Actions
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
  setSoundEnabled: (enabled: boolean) => void;
  toggleSound: () => void;
  toggleMusic: () => void;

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
  }) => void;

  addScore: (points: number, label?: string, airSec?: number, isOvertake?: boolean) => void;
  hitHazard: () => void;
  triggerLandmark: (landmark: LandmarkInfo) => void;
  clearBanner: () => void;
  clearTrickToast: () => void;
  finishDescent: () => void;
}

let toastSeq = 0;

const MB_HIGH_SCORE_KEY = 'altay_sunset_snowboard_highscore_v2';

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
  cameraMode: 'cinematic', // Insta360 X6 dynamic wide-angle follow cam!
  lighting: 'alpenglow',   // Default: Sunset Pink Alpenglow matching reference video!
  soundEnabled: true,
  musicEnabled: true,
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
  airTimeTotal: 0,
  elapsedSec: 0,
  integrity: 3,
  isAirborne: false,
  isCarving: false,
  isBraking: false,
  isTucking: false,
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
      airTimeTotal: 0,
      elapsedSec: 0,
      integrity: 3,
      isAirborne: false,
      isCarving: false,
      isBraking: false,
      isTucking: false,
      runId: s.runId + 1,
      visitedLandmarks: { 'sunset-summit': true },
      activeBanner: null,
      trickToast: null,
    }));
  },

  resetToIntro: () => {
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
      airTimeTotal: 0,
      elapsedSec: 0,
      integrity: 3,
      isAirborne: false,
      isCarving: false,
      isBraking: false,
      isTucking: false,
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
  setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
  toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
  toggleMusic: () => set((s) => ({ musicEnabled: !s.musicEnabled })),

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
      maxSpeedKmh: Math.max(s.maxSpeedKmh, data.speedKmh),
    })),

  addScore: (points, label, airSec = 0, isOvertake = false) =>
    set((s) => {
      const nextScore = s.score + Math.round(points);
      const nextHigh = Math.max(s.highScore, nextScore);
      if (nextHigh > s.highScore) saveHighScore(nextHigh);
      return {
        score: nextScore,
        highScore: nextHigh,
        airTimeTotal: s.airTimeTotal + airSec,
        overtakes: s.overtakes + (isOvertake ? 1 : 0),
        trickToast: label
          ? { id: ++toastSeq, label, points: Math.round(points) }
          : s.trickToast,
      };
    }),

  hitHazard: () =>
    set((s) => ({
      flowCombo: 1,
      trickToast: { id: ++toastSeq, label: '护网缓冲 · 稳住重心', points: 0 },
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
      const nextScore = s.score + 1500;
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
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  speed: number; // m/s
  heading: number; // radians, 0 = straight down -Z
  carveAngle: number; // -1..1 (heelside vs toeside!)
  leanRoll: number;
  isAirborne: boolean;
  isBraking: boolean;
  isTucking: boolean;
  airTime: number;
  landingImpact: number;
  hurtFlash: number;
  invulnerableTimer: number;
  spinAngle: number;
  grabAmount: number;
  inSnowMist: number; // 0..1 when gliding through backlit snow cannon plume!
  valleyShade: number; // 0..1 (Act 1/2 sunny pink -> Act 3/4 twilight lavender valley!)
}

export const liveSkier: LiveSkierState = {
  runTime: 0,
  boardYaw: -.64,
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
  grabAmount: 0,
  inSnowMist: 0,
  valleyShade: 0,
};

export const liveInput = {
  left: false,
  right: false,
  tuck: false,
  brake: false,
  jumpQueued: false,
  jumpHeld: false,
};
