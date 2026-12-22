import { create } from 'zustand';
import { SKI_CONFIG, SKI_ZONES } from '../config/skiConfig';

export type AppMode =
  | 'showcase'
  | 'entering_ski'
  | 'skiing'
  | 'paused'
  | 'game_over'
  | 'exiting_ski';

export type SkiCameraView = 'third_person' | 'first_person';
export type SkiGearType = 'snowboard' | 'ski';

export interface BannerEvent {
  id: number;
  text: string;
  accent: 'gold' | 'cyan' | 'emerald' | 'rose';
}

const HIGH_SCORE_KEY = 'nordic_pine_ski_highscore_v2';

function loadHighScore(): number {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_KEY);
    return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(val: number) {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(Math.floor(val)));
  } catch {
    // ignore storage errors
  }
}

/** Mutable high-frequency ski telemetry read directly by 3D scene & camera at 60fps */
export const skiRuntime = {
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  speed: SKI_CONFIG.baseSpeed,
  speedNorm: 0,
  yaw: 0,
  roll: 0,
  airborne: false,
  airTime: 0,
  airHeight: 0,
  pitchAngle: 0,      // Frontflip / Backflip rotation
  spinAngle: 0,       // 360 / 720 spin rotation
  airFlipAccum: 0,
  airSpinAccum: 0,
  grabbing: false,
  didGrab: false,
  landingImpact: 0,   // 0..1 spring compression & camera impact shake on landing
  powderBurstFlag: 0, // Increments to trigger landing powder explosion particles
  bushBurstPos: { x: 0, y: 0, z: 0, seq: 0 },
  invincibleTimer: 0,
  carvingIntensity: 0,
  tucking: false,
  braking: false,
  runId: 0,
  distance: 0,
  bonusScore: 0,
  // Input state
  inputLeft: false,
  inputRight: false,
  inputBoost: false,
  inputBrake: false,
  inputGrab: false,
  inputJumpQueued: false,
  touchSteer: 0,
};

interface GameStoreState {
  mode: AppMode;
  cameraView: SkiCameraView;
  gearType: SkiGearType;
  score: number;
  distance: number;
  speedKmh: number;
  speedRush: number; // 0..1 intensity for radial speed lines HUD
  combo: number;
  hp: number;
  maxHp: number;
  checkpointsPassed: number;
  currentZoneBadge: string;
  activeTrickText: string | null;
  highScore: number;
  isNewRecord: boolean;
  frostFlashId: number;
  banner: BannerEvent | null;

  toggleCameraView: () => void;
  setCameraView: (view: SkiCameraView) => void;
  toggleGearType: () => void;
  setGearType: (gear: SkiGearType) => void;
  startEnteringSki: (needsFrostSweep: boolean) => void;
  beginSkiingRun: () => void;
  restartSkiingRun: () => void;
  pauseSkiing: () => void;
  resumeSkiing: () => void;
  startExitingSki: () => void;
  finishExitingSki: () => void;
  syncHudStats: (distance: number, speedMs: number, zoneBadge: string, trickText: string | null) => void;
  addBonus: (points: number, bannerText: string, accent?: BannerEvent['accent'], incrementCombo?: boolean) => void;
  passCheckpoint: (index: number, nextZoneName: string) => void;
  takeDamage: () => void;
  clearBanner: (id: number) => void;
}

let bannerSeq = 1;

export const useGameStore = create<GameStoreState>((set, get) => ({
  mode: 'showcase',
  cameraView: 'third_person', // Confirmed: start with Dynamic Close 3rd-Person, press V for 1st-Person POV
  gearType: 'snowboard',      // Confirmed: toggleable Snowboard / Ski
  score: 0,
  distance: 0,
  speedKmh: 0,
  speedRush: 0,
  combo: 1,
  hp: SKI_CONFIG.maxHp,
  maxHp: SKI_CONFIG.maxHp,
  checkpointsPassed: 0,
  currentZoneBadge: SKI_ZONES[0].badge,
  activeTrickText: null,
  highScore: loadHighScore(),
  isNewRecord: false,
  frostFlashId: 0,
  banner: null,

  toggleCameraView: () =>
    set((s) => ({
      cameraView: s.cameraView === 'third_person' ? 'first_person' : 'third_person',
    })),

  setCameraView: (cameraView) => set({ cameraView }),

  toggleGearType: () =>
    set((s) => ({
      gearType: s.gearType === 'snowboard' ? 'ski' : 'snowboard',
    })),

  setGearType: (gearType) => set({ gearType }),

  startEnteringSki: (needsFrostSweep) =>
    set((s) => ({
      mode: 'entering_ski',
      frostFlashId: needsFrostSweep ? s.frostFlashId + 1 : s.frostFlashId,
      banner: null,
    })),

  beginSkiingRun: () => {
    skiRuntime.x = 0;
    skiRuntime.y = 0;
    skiRuntime.z = 0;
    skiRuntime.vx = 0;
    skiRuntime.vy = 0;
    skiRuntime.speed = SKI_CONFIG.baseSpeed;
    skiRuntime.speedNorm = 0.25;
    skiRuntime.yaw = 0;
    skiRuntime.roll = 0;
    skiRuntime.airborne = false;
    skiRuntime.airTime = 0;
    skiRuntime.airHeight = 0;
    skiRuntime.pitchAngle = 0;
    skiRuntime.spinAngle = 0;
    skiRuntime.airFlipAccum = 0;
    skiRuntime.airSpinAccum = 0;
    skiRuntime.grabbing = false;
    skiRuntime.didGrab = false;
    skiRuntime.landingImpact = 0;
    skiRuntime.invincibleTimer = 0.9;
    skiRuntime.carvingIntensity = 0;
    skiRuntime.distance = 0;
    skiRuntime.bonusScore = 0;
    skiRuntime.runId += 1;

    set({
      mode: 'skiing',
      score: 0,
      distance: 0,
      speedKmh: Math.round(SKI_CONFIG.baseSpeed * 2.55),
      speedRush: 0,
      combo: 1,
      hp: SKI_CONFIG.maxHp,
      checkpointsPassed: 0,
      currentZoneBadge: SKI_ZONES[0].badge,
      activeTrickText: null,
      isNewRecord: false,
      banner: {
        id: ++bannerSeq,
        text: '🏔️ 极限自由速降开启！按 V 切头盔 POV · 飞崖按 W/S 空翻 · Shift 抓板',
        accent: 'cyan',
      },
    });
  },

  restartSkiingRun: () => {
    get().beginSkiingRun();
  },

  pauseSkiing: () => {
    if (get().mode === 'skiing') set({ mode: 'paused' });
  },

  resumeSkiing: () => {
    if (get().mode === 'paused') set({ mode: 'skiing' });
  },

  startExitingSki: () => set({ mode: 'exiting_ski', banner: null, activeTrickText: null, speedRush: 0 }),
  finishExitingSki: () => set({ mode: 'showcase', banner: null, activeTrickText: null, speedRush: 0 }),

  syncHudStats: (distance, speedMs, zoneBadge, trickText) => {
    const totalScore = Math.floor(distance * SKI_CONFIG.pointsPerMeter + skiRuntime.bonusScore);
    const speedKmh = Math.round(speedMs * 2.55);
    const rush = Math.max(0, Math.min(1, (speedKmh - 72) / 52));
    const prev = get();
    if (
      Math.floor(distance) !== prev.distance ||
      totalScore !== prev.score ||
      Math.abs(speedKmh - prev.speedKmh) >= 2 ||
      Math.abs(rush - prev.speedRush) >= 0.05 ||
      zoneBadge !== prev.currentZoneBadge ||
      trickText !== prev.activeTrickText
    ) {
      set({
        distance: Math.floor(distance),
        score: totalScore,
        speedKmh,
        speedRush: rush,
        currentZoneBadge: zoneBadge,
        activeTrickText: trickText,
      });
    }
  },

  addBonus: (points, bannerText, accent = 'gold', incrementCombo = true) => {
    const state = get();
    const nextCombo = incrementCombo ? Math.min(10, state.combo + 1) : state.combo;
    const gained = Math.round(points * (1 + (state.combo - 1) * 0.2));
    skiRuntime.bonusScore += gained;
    const totalScore = Math.floor(skiRuntime.distance * SKI_CONFIG.pointsPerMeter + skiRuntime.bonusScore);
    set({
      combo: nextCombo,
      score: totalScore,
      banner: {
        id: ++bannerSeq,
        text: `${bannerText} +${gained}`,
        accent,
      },
    });
  },

  passCheckpoint: (index, nextZoneName) => {
    const state = get();
    const gained = SKI_CONFIG.checkpointPoints * (1 + Math.floor(index * 0.25));
    skiRuntime.bonusScore += gained;
    const healedHp = Math.min(state.maxHp, state.hp + 1);
    const totalScore = Math.floor(skiRuntime.distance * SKI_CONFIG.pointsPerMeter + skiRuntime.bonusScore);
    set({
      checkpointsPassed: index,
      hp: healedHp,
      combo: Math.min(10, state.combo + 1),
      score: totalScore,
      banner: {
        id: ++bannerSeq,
        text: `🎄 圣诞树检查点 #${index} · 进入「${nextZoneName}」+${gained}${healedHp > state.hp ? ' · 护盾+1' : ''}`,
        accent: 'emerald',
      },
    });
  },

  takeDamage: () => {
    const state = get();
    if (state.mode !== 'skiing' || skiRuntime.invincibleTimer > 0) return;

    const nextHp = state.hp - 1;
    skiRuntime.invincibleTimer = SKI_CONFIG.invincibleDuration;
    skiRuntime.speed = Math.max(SKI_CONFIG.minSpeed, skiRuntime.speed * 0.65);

    if (nextHp <= 0) {
      const finalScore = Math.floor(skiRuntime.distance * SKI_CONFIG.pointsPerMeter + skiRuntime.bonusScore);
      const isNewRecord = finalScore > state.highScore;
      const newHigh = isNewRecord ? finalScore : state.highScore;
      if (isNewRecord) saveHighScore(newHigh);

      set({
        hp: 0,
        combo: 1,
        score: finalScore,
        highScore: newHigh,
        isNewRecord,
        activeTrickText: null,
        speedRush: 0,
        mode: 'game_over',
        banner: null,
      });
    } else {
      set({
        hp: nextHp,
        combo: 1,
        banner: {
          id: ++bannerSeq,
          text: `💥 撞击障碍！剩余护盾 ${nextHp}/${state.maxHp}`,
          accent: 'rose',
        },
      });
    }
  },

  clearBanner: (id) =>
    set((s) => (s.banner && s.banner.id === id ? { banner: null } : {})),
}));
