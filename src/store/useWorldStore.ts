import * as THREE from 'three';
import { create } from 'zustand';
import { SEASON_PRESETS, type SeasonId } from '../config/seasons';
import { createEmptySampledDayNight, type SampledDayNight } from '../config/dayNight';

export type TreeLightMode = 'warm' | 'twinkle' | 'rainbow';
export type CameraPreset = 'courtyard' | 'tree' | 'overview' | 'aurora';
export type SnowIntensity = 'calm' | 'snow' | 'blizzard';
export type QualityTier = 'high' | 'medium' | 'low';

/**
 * Shared mutable runtime object updated inside R3F's useFrame.
 * Keeps 60fps animations, shaders, and lights 100% free of React re-renders.
 */
export const envRuntime = {
  snowCoverage: 1.0,
  iceFreeze: 1.0,
  deciduousScale: 0.45,
  christmasDecorFactor: 1.0,
  auroraMultiplier: 1.0,
  fogDensityMultiplier: 1.0,
  grassColor: new THREE.Color(SEASON_PRESETS.winter.grassColor),
  meadowAccent: new THREE.Color(SEASON_PRESETS.winter.meadowAccent),
  rockColor: new THREE.Color(SEASON_PRESETS.winter.rockColor),
  pineColor: new THREE.Color(SEASON_PRESETS.winter.pineColor),
  deciduousPrimary: new THREE.Color(SEASON_PRESETS.winter.deciduousPrimary),
  deciduousSecondary: new THREE.Color(SEASON_PRESETS.winter.deciduousSecondary),
  waterColor: new THREE.Color(SEASON_PRESETS.winter.waterColor),
  iceColor: new THREE.Color(SEASON_PRESETS.winter.iceColor),
  dayNight: createEmptySampledDayNight() as SampledDayNight,
  targetTime: 19.75,    // Opens on the signature Blue Hour snow courtyard!
  effectiveTime: 19.75,
  frostOverride: 0.0,
  treeShakeTimer: 0.0,
};

interface WorldStoreState {
  season: SeasonId;
  savedSeasonBeforeSki: SeasonId | null;
  timeOfDay: number;       // Target 0..24
  autoTime: boolean;
  autoSeason: boolean;
  snowIntensity: SnowIntensity;
  treeLightMode: TreeLightMode;
  cabinLit: boolean;       // Controls Gazebo + Courtyard warm amber lights
  snowmanLanternLit: boolean;
  frontGateOpen: boolean;
  rearGateOpen: boolean;
  pergolaGateOpen: boolean;
  cameraPreset: CameraPreset;
  cameraPresetSeq: number;
  quality: QualityTier;
  muted: boolean;
  hudHidden: boolean;
  treeShakeCount: number;

  setSeason: (season: SeasonId) => void;
  setTimeOfDay: (hour: number) => void;
  syncTimeDisplay: (hour: number) => void;
  toggleAutoTime: () => void;
  toggleAutoSeason: () => void;
  setSnowIntensity: (intensity: SnowIntensity) => void;
  cycleTreeLightMode: () => void;
  toggleCabinLit: () => void;
  toggleSnowmanLantern: () => void;
  toggleFrontGate: () => void;
  toggleRearGate: () => void;
  togglePergolaGate: () => void;
  triggerTreeShake: () => void;
  selectCameraPreset: (preset: CameraPreset) => void;
  setQuality: (q: QualityTier) => void;
  setMuted: (muted: boolean) => void;
  toggleMuted: () => void;
  toggleHudHidden: () => void;
  saveSeasonForSki: () => void;
  restoreSeasonAfterSki: () => void;
}

const LIGHT_MODES: TreeLightMode[] = ['warm', 'twinkle', 'rainbow'];

export const useWorldStore = create<WorldStoreState>((set, get) => ({
  season: 'winter',
  savedSeasonBeforeSki: null,
  timeOfDay: 19.75, // 19:45 Blue Hour Snow Courtyard
  autoTime: false,
  autoSeason: false,
  snowIntensity: 'blizzard', // Heavy magical snowflakes matching the reference video
  treeLightMode: 'warm',     // Warm golden micro-LED fairy lights by default
  cabinLit: true,
  snowmanLanternLit: true,
  frontGateOpen: true,
  rearGateOpen: true,
  pergolaGateOpen: true,
  cameraPreset: 'courtyard', // Classic wooden gate opening view
  cameraPresetSeq: 0,
  quality: 'high',
  muted: false,
  hudHidden: false,
  treeShakeCount: 0,

  setSeason: (season) => set({ season }),
  setTimeOfDay: (hour) => {
    const wrapped = ((hour % 24) + 24) % 24;
    envRuntime.targetTime = wrapped;
    set({ timeOfDay: wrapped });
  },
  syncTimeDisplay: (hour) => {
    const wrapped = ((hour % 24) + 24) % 24;
    set({ timeOfDay: wrapped });
  },
  toggleAutoTime: () => set((s) => ({ autoTime: !s.autoTime })),
  toggleAutoSeason: () => set((s) => ({ autoSeason: !s.autoSeason })),
  setSnowIntensity: (snowIntensity) => set({ snowIntensity }),
  cycleTreeLightMode: () =>
    set((s) => {
      const idx = LIGHT_MODES.indexOf(s.treeLightMode);
      return { treeLightMode: LIGHT_MODES[(idx + 1) % LIGHT_MODES.length] };
    }),
  toggleCabinLit: () => set((s) => ({ cabinLit: !s.cabinLit })),
  toggleSnowmanLantern: () => set((s) => ({ snowmanLanternLit: !s.snowmanLanternLit })),
  toggleFrontGate: () => set((s) => ({ frontGateOpen: !s.frontGateOpen })),
  toggleRearGate: () => set((s) => ({ rearGateOpen: !s.rearGateOpen })),
  togglePergolaGate: () => set((s) => ({ pergolaGateOpen: !s.pergolaGateOpen })),
  triggerTreeShake: () => {
    envRuntime.treeShakeTimer = 1.0;
    set((s) => ({ treeShakeCount: s.treeShakeCount + 1 }));
  },
  selectCameraPreset: (preset) =>
    set((s) => ({ cameraPreset: preset, cameraPresetSeq: s.cameraPresetSeq + 1 })),
  setQuality: (quality) => set({ quality }),
  setMuted: (muted) => set({ muted }),
  toggleMuted: () => set((s) => ({ muted: !s.muted })),
  toggleHudHidden: () => set((s) => ({ hudHidden: !s.hudHidden })),
  saveSeasonForSki: () => {
    const current = get().season;
    set({ savedSeasonBeforeSki: current });
  },
  restoreSeasonAfterSki: () => {
    const saved = get().savedSeasonBeforeSki;
    if (saved) {
      set({ season: saved, savedSeasonBeforeSki: null });
    }
  },
}));
