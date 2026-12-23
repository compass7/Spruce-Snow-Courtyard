import { create } from 'zustand';
import { envRuntime, requestShadowUpdate, useWorldStore } from './useWorldStore';
import { liveInput, useMontBlancStore } from '../montblanc/store';
import { soundManager } from '../audio/SoundManager';
import { alpineAudio } from '../montblanc/audio/AlpineAudio';

export type ActiveWorld = 'showcase' | 'ski';
export type TransitionPhase = 'idle' | 'out' | 'in';

/**
 * High-frequency mutable runtime state read directly in R3F useFrame loops
 * so 60fps camera glides, fog ramps, and shader/light gating trigger zero React re-renders.
 */
export const transitionRuntime: {
  activeScene: ActiveWorld;
  targetScene: ActiveWorld;
  phase: TransitionPhase;
  progress: number; // 0..1 within current 'out' or 'in' phase
  justSwapped: boolean; // true on first frame after midpoint world swap for arrival camera setup
  warmedUp: boolean;
} = {
  activeScene: 'showcase',
  targetScene: 'showcase',
  phase: 'idle',
  progress: 0,
  justSwapped: false,
  warmedUp: false,
};

interface AppModeState {
  activeScene: ActiveWorld;
  targetScene: ActiveWorld;
  transitionPhase: TransitionPhase;
  needsFrostSweep: boolean;

  switchToSki: () => void;
  switchToShowcase: () => void;
  completeMidpointSwap: () => void;
  completeTransition: () => void;
}

function clearSkiInputs() {
  liveInput.left = false;
  liveInput.right = false;
  liveInput.tuck = false;
  liveInput.brake = false;
  liveInput.jumpQueued = false;
  liveInput.jumpHeld = false;
}

export const useAppModeStore = create<AppModeState>((set, get) => ({
  activeScene: 'showcase',
  targetScene: 'showcase',
  transitionPhase: 'idle',
  needsFrostSweep: false,

  switchToSki: () => {
    const state = get();
    if (state.transitionPhase !== 'idle' || state.activeScene === 'ski') return;

    const world = useWorldStore.getState();
    const needsFrost = world.season !== 'winter';
    world.saveSeasonForSki();

    // Unlock both Web Audio contexts cleanly inside user gesture
    soundManager.unlock();
    alpineAudio.unlock();
    soundManager.playChime();
    soundManager.setShowcaseAmbient(false);

    // Sync mute preference into ski game
    useMontBlancStore.getState().setSoundEnabled(!world.muted);

    clearSkiInputs();

    transitionRuntime.targetScene = 'ski';
    transitionRuntime.phase = 'out';
    transitionRuntime.progress = 0;
    transitionRuntime.justSwapped = false;

    set({
      targetScene: 'ski',
      transitionPhase: 'out',
      needsFrostSweep: needsFrost,
    });
  },

  switchToShowcase: () => {
    const state = get();
    if (state.transitionPhase !== 'idle' || state.activeScene === 'showcase') return;

    const mb = useMontBlancStore.getState();
    soundManager.unlock();
    alpineAudio.unlock();

    // Freeze skier inputs & fade ski audio smoothly to zero
    clearSkiInputs();
    alpineAudio.update(0, 0, false, false, false);

    // Pause active run gently during departure crane-out
    if (mb.phase === 'playing') {
      mb.setPhase('paused');
    }

    // Keep mute preference consistent back in Showcase
    const shouldBeMuted = !mb.soundEnabled;
    if (useWorldStore.getState().muted !== shouldBeMuted) {
      useWorldStore.getState().setMuted(shouldBeMuted);
    }
    soundManager.setMuted(shouldBeMuted);

    transitionRuntime.targetScene = 'showcase';
    transitionRuntime.phase = 'out';
    transitionRuntime.progress = 0;
    transitionRuntime.justSwapped = false;

    set({
      targetScene: 'showcase',
      transitionPhase: 'out',
      needsFrostSweep: false,
    });
  },

  completeMidpointSwap: () => {
    const { targetScene } = get();

    if (targetScene === 'ski') {
      // Prepare fresh summit intro vista so the user arrives overlooking Matterhorn & Summit Tree
      useMontBlancStore.getState().resetToIntro();
      clearSkiInputs();
      envRuntime.frostOverride = 1.0;
    } else {
      // Restore Showcase season & gently dissolve frost override as mist clears
      useWorldStore.getState().restoreSeasonAfterSki();
      useMontBlancStore.getState().resetToIntro();
      requestShadowUpdate(4);
      soundManager.setShowcaseAmbient(true);
      soundManager.playChime();
    }

    transitionRuntime.activeScene = targetScene;
    transitionRuntime.phase = 'in';
    transitionRuntime.progress = 0;
    transitionRuntime.justSwapped = true;

    set({
      activeScene: targetScene,
      transitionPhase: 'in',
    });
  },

  completeTransition: () => {
    transitionRuntime.phase = 'idle';
    transitionRuntime.progress = 0;
    transitionRuntime.justSwapped = false;

    set({
      transitionPhase: 'idle',
      needsFrostSweep: false,
    });
  },
}));
