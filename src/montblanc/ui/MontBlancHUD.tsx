import { useEffect, type ReactNode } from 'react';
import {
  ArrowLeft,
  Camera,
  Flame,
  Music,
  Pause,
  Play,
  RotateCcw,
  Route,
  Sparkles,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  COURSE_LENGTH,
  LIGHTING_PRESETS,
  LightingPreset,
  MONT_BLANC_LANDMARKS,
} from '../types';
import { liveInput, useMontBlancStore } from '../store';
import { alpineAudio } from '../audio/AlpineAudio';
import { useAppModeStore } from '../../store/useAppModeStore';
import { useWorldStore } from '../../store/useWorldStore';
import { soundManager } from '../../audio/SoundManager';

const CAMERA_LABELS = {
  cinematic: '全景跟拍',
  chase: '低角贴雪',
  pov: '第一视角',
} as const;

function formatTime(sec: number) {
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  const tenths = Math.floor((sec * 10) % 10);
  return `${mins}:${String(rem).padStart(2, '0')}.${tenths}`;
}

/**
 * Dreamy Sunset Alpenglow Glass HUD for "日落金山 · 治愈系单板雪山速通"
 * Lightweight, serene, rose-gold & twilight-lavender frosted glass aesthetic
 * keeping the golden sunset sun & rosy snow piste completely unobstructed!
 */
export function MontBlancHUD({ orientationButton }: { orientationButton: ReactNode }) {
  const phase = useMontBlancStore((s) => s.phase);
  const cameraMode = useMontBlancStore((s) => s.cameraMode);
  const lighting = useMontBlancStore((s) => s.lighting);
  const soundEnabled = useMontBlancStore((s) => s.soundEnabled);
  const musicEnabled = useMontBlancStore((s) => s.musicEnabled);
  const aerialFocusZ = useMontBlancStore((s) => s.aerialFocusZ);

  const altitudeM = useMontBlancStore((s) => s.altitudeM);
  const distanceM = useMontBlancStore((s) => s.distanceM);
  const speedKmh = useMontBlancStore((s) => s.speedKmh);
  const maxSpeedKmh = useMontBlancStore((s) => s.maxSpeedKmh);
  const score = useMontBlancStore((s) => s.score);
  const highScore = useMontBlancStore((s) => s.highScore);
  const flowCombo = useMontBlancStore((s) => s.flowCombo);
  const overtakes = useMontBlancStore((s) => s.overtakes);
  const elapsedSec = useMontBlancStore((s) => s.elapsedSec);
  const activeBanner = useMontBlancStore((s) => s.activeBanner);
  const trickToast = useMontBlancStore((s) => s.trickToast);

  const startFromIntro = useMontBlancStore((s) => s.startFromIntro);
  const restartRun = useMontBlancStore((s) => s.restartRun);
  const togglePause = useMontBlancStore((s) => s.togglePause);
  const toggleAerialView = useMontBlancStore((s) => s.toggleAerialView);
  const setAerialFocusZ = useMontBlancStore((s) => s.setAerialFocusZ);
  const cycleCameraMode = useMontBlancStore((s) => s.cycleCameraMode);
  const setLighting = useMontBlancStore((s) => s.setLighting);
  const cycleLighting = useMontBlancStore((s) => s.cycleLighting);
  const toggleSound = useMontBlancStore((s) => s.toggleSound);
  const toggleMusic = useMontBlancStore((s) => s.toggleMusic);
  const clearBanner = useMontBlancStore((s) => s.clearBanner);
  const clearTrickToast = useMontBlancStore((s) => s.clearTrickToast);

  const transitionPhase = useAppModeStore((s) => s.transitionPhase);
  const switchToShowcase = useAppModeStore((s) => s.switchToShowcase);
  const isTransitioning = transitionPhase !== 'idle';

  const handleToggleSound = () => {
    alpineAudio.unlock();
    const nextEnabled = !soundEnabled;
    toggleSound();
    useWorldStore.getState().setMuted(!nextEnabled);
    soundManager.setMuted(!nextEnabled);
  };

  useEffect(() => {
    if (!activeBanner || phase === 'intro') return;
    const t = window.setTimeout(() => clearBanner(), 3600);
    return () => window.clearTimeout(t);
  }, [activeBanner, phase, clearBanner]);

  useEffect(() => {
    if (!trickToast) return;
    const t = window.setTimeout(() => clearTrickToast(), 2100);
    return () => window.clearTimeout(t);
  }, [trickToast, clearTrickToast]);

  // Keyboard Controls (A/D or Arrows Carve, W/Up Tuck, S/Down Brake, Space Jump, C Cam, L Light, M Map, R Restart, Esc Pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const appMode = useAppModeStore.getState();
      if (appMode.activeScene !== 'ski' || appMode.transitionPhase !== 'idle') return;

      alpineAudio.unlock();
      const state = useMontBlancStore.getState();

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') liveInput.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') liveInput.right = true;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') liveInput.tuck = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') liveInput.brake = true;
      if (e.code === 'Space') {
        e.preventDefault();
        if (state.phase === 'intro') {
          state.startFromIntro();
        } else if (state.phase === 'playing') {
          if (!liveInput.jumpHeld) liveInput.jumpQueued = true;
          liveInput.jumpHeld = true;
        }
      }
      if (e.code === 'KeyC' && !e.repeat) state.cycleCameraMode();
      if (e.code === 'KeyL' && !e.repeat) state.cycleLighting();
      if (e.code === 'KeyM' && !e.repeat) state.toggleAerialView();
      if (e.code === 'KeyR' && !e.repeat && state.phase !== 'intro') state.restartRun();
      if (e.code === 'Escape' && !e.repeat) {
        if (state.phase === 'aerial') state.toggleAerialView();
        else state.togglePause();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') liveInput.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') liveInput.right = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') liveInput.tuck = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') liveInput.brake = false;
      if (e.code === 'Space') liveInput.jumpHeld = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const progressPct = Math.min(100, (distanceM / COURSE_LENGTH) * 100);

  return (
    <div
      className={`world-hud pointer-events-none absolute inset-0 z-20 flex flex-col justify-between transition-[opacity,transform] duration-500 ${
        transitionPhase === 'out' ? 'opacity-0 scale-[0.985]' : 'opacity-100 scale-100'
      }`}
    >
      {/* =====================================================================
          TOP BAR: Back to Christmas Courtyard + Live Telemetry + Quick Controls
         ===================================================================== */}
      <div className="ski-header flex items-start justify-between gap-3">
        {/* Left: Back Button & Live Sunset Run Telemetry */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                soundManager.playClick();
                switchToShowcase();
              }}
              disabled={isTransitioning}
              className="rounded-full bg-[#1a1830]/65 backdrop-blur-md border border-rose-200/25 px-3.5 py-2 text-xs font-medium text-rose-50 hover:bg-[#2a2448]/80 transition flex items-center gap-1.5 shadow-lg"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-amber-200" />
              <span>返回云杉雪院</span>
            </button>
            {orientationButton}

            {phase === 'playing' && (
              <div className="ski-speed rounded-full bg-[#1a1830]/60 backdrop-blur-md border border-white/15 px-3.5 py-1.5 flex items-center gap-3 text-xs text-white">
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-base font-bold text-amber-200">{speedKmh}</span>
                  <span className="text-[10px] text-rose-100/70">km/h</span>
                </div>
                <span className="text-white/20">|</span>
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-sm font-semibold text-sky-200">{altitudeM}</span>
                  <span className="text-[10px] text-rose-100/70">m</span>
                </div>
                <span className="text-white/20">|</span>
                <div className="flex items-center gap-1 text-rose-200">
                  <Flame className="w-3.5 h-3.5 text-amber-300" />
                  <span className="font-mono font-semibold">×{flowCombo}</span>
                </div>
              </div>
            )}
          </div>

          {phase === 'playing' && (
            <div className="ski-progress rounded-2xl bg-[#1a1830]/55 backdrop-blur-md border border-white/15 px-3.5 py-2 max-w-[260px]">
              <div className="flex items-center justify-between text-[11px] text-rose-100/90 mb-1">
                <span>日落速通进度</span>
                <span className="font-mono text-amber-200">
                  {distanceM}m / {COURSE_LENGTH}m
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 via-rose-300 to-indigo-300 transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-white/80">
                <span className="flex items-center gap-1">
                  <Trophy className="w-3 h-3 text-amber-300" />
                  <span className="font-mono font-semibold text-white">{score.toLocaleString()}</span>
                </span>
                <span className="font-mono text-rose-100/75">{formatTime(elapsedSec)}</span>
              </div>
            </div>
          )}
        </div>

        {/* Right: Camera, Sunset Lighting, Aerial Map, Music & Audio Pills */}
        <div className="ski-actions pointer-events-auto flex flex-wrap justify-end items-center gap-1.5">
          <button
            onClick={cycleCameraMode}
            className="rounded-full bg-[#1a1830]/60 backdrop-blur-md border border-white/15 px-3 py-1.5 text-xs text-white/90 hover:bg-white/15 transition flex items-center gap-1.5"
            title="切换镜头视角 (C)"
          >
            <Camera className="w-3.5 h-3.5 text-amber-200" />
            <span>{CAMERA_LABELS[cameraMode]}</span>
          </button>

          <button
            onClick={cycleLighting}
            className="rounded-full bg-[#1a1830]/60 backdrop-blur-md border border-white/15 px-3 py-1.5 text-xs text-white/90 hover:bg-white/15 transition flex items-center gap-1.5"
            title="切换光影氛围 (L)"
          >
            <Sun className="w-3.5 h-3.5 text-rose-300" />
            <span>{LIGHTING_PRESETS[lighting].label}</span>
          </button>

          <button
            onClick={() => toggleAerialView()}
            className={`rounded-full backdrop-blur-md border px-3 py-1.5 text-xs transition flex items-center gap-1.5 ${
              phase === 'aerial'
                ? 'bg-rose-400/30 border-rose-300/60 text-white'
                : 'bg-[#1a1830]/60 border-white/15 text-white/90 hover:bg-white/15'
            }`}
            title="空中俯瞰整条日落雪道 (M)"
          >
            <Route className="w-3.5 h-3.5 text-sky-200" />
            <span>路线俯瞰</span>
          </button>

          <button
            onClick={() => {
              alpineAudio.unlock();
              toggleMusic();
            }}
            className={`rounded-full backdrop-blur-md border p-2 transition ${
              musicEnabled
                ? 'bg-amber-400/20 border-amber-300/45 text-amber-200'
                : 'bg-[#1a1830]/60 border-white/15 text-white/60 hover:bg-white/15'
            }`}
            title={musicEnabled ? '关闭治愈氛围旋律' : '开启治愈氛围旋律'}
          >
            <Music className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleToggleSound}
            className="rounded-full bg-[#1a1830]/60 backdrop-blur-md border border-white/15 p-2 text-white/85 hover:bg-white/15 transition"
            title={soundEnabled ? '静音' : '开启音效'}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          {phase === 'playing' && (
            <>
              <button
                onClick={togglePause}
                className="rounded-full bg-[#1a1830]/60 backdrop-blur-md border border-white/15 p-2 text-white/85 hover:bg-white/15 transition"
                title="暂停 (Esc)"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={restartRun}
                className="rounded-full bg-[#1a1830]/60 backdrop-blur-md border border-white/15 p-2 text-white/85 hover:bg-white/15 transition"
                title="重新开滑 (R)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* =====================================================================
          CENTER OVERLAYS: Milestone Banner / Trick Toast / Intro / Pause / Finish
         ===================================================================== */}
      <div className="ski-center flex-1 flex flex-col items-center justify-center relative">
        {/* Act Milestone Banner */}
        {phase === 'playing' && activeBanner && (
          <div className="absolute top-6 rounded-2xl bg-[#1a1830]/65 backdrop-blur-md border border-rose-200/30 px-6 py-3 text-center shadow-2xl animate-fade-in">
            <div className="text-[10px] uppercase tracking-[0.28em] text-amber-200/90">
              {activeBanner.landmark.alpineName} · {activeBanner.landmark.elevationM}M
            </div>
            <div className="text-lg font-semibold text-white tracking-wider mt-0.5">
              {activeBanner.landmark.chineseName}
            </div>
            <div className="text-xs text-rose-100/80 mt-0.5">{activeBanner.landmark.subtitle}</div>
          </div>
        )}

        {/* Overtake / Mist / Trick Toast */}
        {phase === 'playing' && trickToast && (
          <div className="absolute top-24 rounded-full bg-gradient-to-r from-amber-500/30 via-rose-400/30 to-indigo-400/30 backdrop-blur-md border border-amber-200/40 px-4 py-1.5 text-xs font-medium text-amber-100 flex items-center gap-1.5 shadow-lg">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>{trickToast.label}</span>
            {trickToast.points > 0 && (
              <span className="font-mono font-bold text-amber-200">+{trickToast.points}</span>
            )}
          </div>
        )}

        {/* INTRO LAUNCH CARD (Positioned cleanly at lower-right so the Cat-Ear Snowboarder, Cream Board & Golden Sunset shine 100% unobstructed!) */}
        {phase === 'intro' && (
          <div className="ski-intro pointer-events-auto mt-auto ml-auto mb-2 mr-1 rounded-3xl bg-[#19162e]/62 backdrop-blur-xl border border-rose-200/25 px-6 py-4 max-w-md w-full text-left shadow-[0_16px_60px_rgba(12,10,30,0.5)]">
            <div className="text-[10px] uppercase tracking-[0.28em] text-amber-200/90">
              ALTAY SUNSET SNOWBOARD · 2,600M
            </div>
            <h2 className="mt-1 text-xl sm:text-2xl font-semibold tracking-wide text-white">
              一首歌的时间 · 落日雪山速通
            </h2>
            <p className="mt-1.5 text-xs text-rose-100/85 leading-relaxed">
              迎着金色落日与玫瑰粉雪道畅滑，穿越逆光造雪雾幕、超车同道雪友，滑入蓝紫暮光缆车峡谷与日照金山。
            </p>

            <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1">
                {(['alpenglow', 'summit', 'aurora'] as LightingPreset[]).map((key) => (
                  <button
                    key={key}
                    onClick={() => setLighting(key)}
                    className={`rounded-full px-2.5 py-1 text-[11px] border transition ${
                      lighting === key
                        ? 'bg-gradient-to-r from-amber-300/30 to-rose-300/30 border-amber-200/60 text-white font-medium'
                        : 'bg-white/5 border-white/15 text-rose-100/75 hover:bg-white/10'
                    }`}
                  >
                    {LIGHTING_PRESETS[key].label}
                  </button>
                ))}
              </div>

              <button
                onClick={() => {
                  alpineAudio.unlock();
                  startFromIntro();
                }}
                className="rounded-full bg-gradient-to-r from-amber-300 via-rose-300 to-pink-300 px-6 py-2 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(251,146,160,0.55)] hover:scale-[1.03] active:scale-[0.98] transition flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-slate-950" />
                <span>开始落日速通</span>
              </button>
            </div>

            <div className="mt-2.5 text-[10px] text-rose-100/70 flex flex-wrap gap-x-2.5 gap-y-0.5">
              <span>A/D 换刃</span>
              <span>·</span>
              <span>W 冲刺</span>
              <span>·</span>
              <span>S 推坡</span>
              <span>·</span>
              <span>Space 腾空</span>
              <span>·</span>
              <span>C 镜头</span>
            </div>
          </div>
        )}

        {/* PAUSED MODAL */}
        {phase === 'paused' && (
          <div className="pointer-events-auto rounded-3xl bg-[#19162e]/80 backdrop-blur-xl border border-rose-200/25 px-8 py-6 text-center shadow-2xl">
            <h3 className="text-xl font-semibold text-white tracking-wider">已暂停滑行</h3>
            <p className="text-xs text-rose-100/75 mt-1">
              当前里程 {distanceM}m · 得分 {score.toLocaleString()}
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                onClick={togglePause}
                className="rounded-full bg-gradient-to-r from-amber-300 to-rose-300 px-6 py-2 text-sm font-semibold text-slate-950 hover:scale-[1.03] transition"
              >
                继续速通
              </button>
              <button
                onClick={restartRun}
                className="rounded-full bg-white/10 border border-white/20 px-5 py-2 text-sm text-white hover:bg-white/20 transition"
              >
                重新开始
              </button>
            </div>
          </div>
        )}

        {/* FINISH SUMMARY CARD */}
        {phase === 'finished' && (
          <div className="pointer-events-auto rounded-3xl bg-[#19162e]/82 backdrop-blur-xl border border-amber-200/35 px-8 py-6 max-w-md w-full text-center shadow-2xl">
            <div className="text-xs uppercase tracking-[0.26em] text-amber-200">
              SUNSET STATION · 2,600M COMPLETE
            </div>
            <h3 className="mt-1.5 text-2xl font-bold text-white">日落雪山速通圆满抵达</h3>
            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5">
                <div className="text-[10px] text-rose-100/70">总得分</div>
                <div className="font-mono text-lg font-bold text-amber-200 mt-0.5">
                  {score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5">
                <div className="text-[10px] text-rose-100/70">最高时速</div>
                <div className="font-mono text-lg font-bold text-sky-200 mt-0.5">{maxSpeedKmh} km/h</div>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5">
                <div className="text-[10px] text-rose-100/70">丝滑超车</div>
                <div className="font-mono text-lg font-bold text-rose-200 mt-0.5">{overtakes} 次</div>
              </div>
            </div>
            <div className="mt-2.5 text-xs text-rose-100/75">
              用时 {formatTime(elapsedSec)} · 历史最高分 {highScore.toLocaleString()}
            </div>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                onClick={restartRun}
                className="rounded-full bg-gradient-to-r from-amber-300 via-rose-300 to-pink-300 px-6 py-2.5 text-sm font-bold text-slate-950 hover:scale-[1.03] transition"
              >
                再滑一趟日落
              </button>
              <button
                onClick={() => switchToShowcase()}
                className="rounded-full bg-white/10 border border-white/20 px-5 py-2.5 text-sm text-white hover:bg-white/20 transition"
              >
                回到圣诞庭院
              </button>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          BOTTOM BAR: Aerial Route Scrubber OR Subtle Playing Hint / Touch Controls
         ===================================================================== */}
      {phase === 'aerial' && (
        <div className="pointer-events-auto mx-auto w-full max-w-xl rounded-2xl bg-[#19162e]/75 backdrop-blur-xl border border-rose-200/25 px-5 py-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-rose-100">
            <span className="font-medium">俯瞰 2,600m 日落速通雪道（拖动预览山顶落日 → 缆车峡谷 → 驿站）</span>
            <button
              onClick={() => toggleAerialView()}
              className="rounded-full bg-white/15 px-3 py-0.5 text-[11px] text-white hover:bg-white/25"
            >
              退出俯瞰
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={COURSE_LENGTH}
            step={15}
            value={Math.round(-aerialFocusZ)}
            onChange={(e) => setAerialFocusZ(-parseFloat(e.target.value))}
            className="nordic-slider w-full"
          />
          <div className="flex justify-between text-[10px] text-rose-100/70">
            {MONT_BLANC_LANDMARKS.map((lm) => (
              <button
                key={lm.id}
                onClick={() => setAerialFocusZ(-lm.distanceZ)}
                className="hover:text-amber-200 transition"
              >
                {lm.chineseName}
              </button>
            ))}
          </div>
        </div>
      )}

      {phase === 'playing' && (
        <div className="ski-touch pointer-events-auto hidden items-end justify-between gap-2">
          <div className="flex gap-2">
            <button
              onPointerDown={() => (liveInput.left = true)}
              onPointerUp={() => (liveInput.left = false)}
              onPointerLeave={() => (liveInput.left = false)}
              className="rounded-2xl bg-[#1a1830]/70 border border-white/20 px-5 py-3 text-sm font-semibold text-white active:bg-rose-400/40"
            >
              左刃
            </button>
            <button
              onPointerDown={() => (liveInput.right = true)}
              onPointerUp={() => (liveInput.right = false)}
              onPointerLeave={() => (liveInput.right = false)}
              className="rounded-2xl bg-[#1a1830]/70 border border-white/20 px-5 py-3 text-sm font-semibold text-white active:bg-rose-400/40"
            >
              右刃
            </button>
          </div>
          <div className="flex gap-2">
            <button
              onPointerDown={() => (liveInput.brake = true)}
              onPointerUp={() => (liveInput.brake = false)}
              onPointerLeave={() => (liveInput.brake = false)}
              className="rounded-2xl bg-[#1a1830]/70 border border-white/20 px-4 py-3 text-xs text-rose-100"
            >
              推坡
            </button>
            <button
              onPointerDown={() => {
                liveInput.jumpQueued = true;
                liveInput.jumpHeld = true;
              }}
              onPointerUp={() => (liveInput.jumpHeld = false)}
              onPointerLeave={() => (liveInput.jumpHeld = false)}
              className="rounded-2xl bg-amber-400/35 border border-amber-200/50 px-5 py-3 text-sm font-semibold text-amber-100"
            >
              腾空
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
