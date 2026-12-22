import { useEffect } from 'react';
import {
  ArrowLeft,
  Eye,
  Flame,
  Gauge,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  TreePine,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { skiRuntime, useGameStore } from '../store/useGameStore';
import { useWorldStore } from '../store/useWorldStore';
import { SKI_CONFIG } from '../config/skiConfig';
import { soundManager } from '../audio/SoundManager';

export function SkiHUD() {
  const mode = useGameStore((s) => s.mode);
  const cameraView = useGameStore((s) => s.cameraView);
  const gearType = useGameStore((s) => s.gearType);
  const score = useGameStore((s) => s.score);
  const distance = useGameStore((s) => s.distance);
  const speedKmh = useGameStore((s) => s.speedKmh);
  const speedRush = useGameStore((s) => s.speedRush);
  const combo = useGameStore((s) => s.combo);
  const hp = useGameStore((s) => s.hp);
  const maxHp = useGameStore((s) => s.maxHp);
  const checkpointsPassed = useGameStore((s) => s.checkpointsPassed);
  const currentZoneBadge = useGameStore((s) => s.currentZoneBadge);
  const activeTrickText = useGameStore((s) => s.activeTrickText);
  const highScore = useGameStore((s) => s.highScore);
  const isNewRecord = useGameStore((s) => s.isNewRecord);
  const banner = useGameStore((s) => s.banner);

  const toggleCameraView = useGameStore((s) => s.toggleCameraView);
  const toggleGearType = useGameStore((s) => s.toggleGearType);
  const pauseSkiing = useGameStore((s) => s.pauseSkiing);
  const resumeSkiing = useGameStore((s) => s.resumeSkiing);
  const restartSkiingRun = useGameStore((s) => s.restartSkiingRun);
  const startExitingSki = useGameStore((s) => s.startExitingSki);
  const clearBanner = useGameStore((s) => s.clearBanner);

  const muted = useWorldStore((s) => s.muted);
  const toggleMuted = useWorldStore((s) => s.toggleMuted);

  useEffect(() => {
    if (!banner) return;
    const timer = window.setTimeout(() => clearBanner(banner.id), 2300);
    return () => window.clearTimeout(timer);
  }, [banner, clearBanner]);

  const nextCpRemaining = Math.max(
    0,
    Math.ceil((checkpointsPassed + 1) * SKI_CONFIG.checkpointInterval - distance),
  );

  const bannerAccentClass =
    banner?.accent === 'emerald'
      ? 'border-emerald-300/60 bg-emerald-500/25 text-emerald-100'
      : banner?.accent === 'rose'
        ? 'border-rose-300/60 bg-rose-500/25 text-rose-100'
        : banner?.accent === 'cyan'
          ? 'border-cyan-300/60 bg-cyan-500/25 text-cyan-100'
          : 'border-amber-300/60 bg-amber-500/25 text-amber-100';

  return (
    <>
      {/* Riders Republic-Style Radial Peripheral Speed Rush Lines when diving at high speed! */}
      {mode === 'skiing' && speedRush > 0.04 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-150"
          style={{
            opacity: speedRush * (cameraView === 'first_person' ? 0.82 : 0.56),
            background:
              'radial-gradient(ellipse at center, transparent 48%, rgba(210, 240, 255, 0.16) 80%, rgba(255, 255, 255, 0.34) 100%)',
          }}
        >
          <svg className="w-full h-full opacity-55" viewBox="0 0 1000 1000" preserveAspectRatio="none">
            {Array.from({ length: 28 }).map((_, i) => {
              const ang = (i / 28) * Math.PI * 2;
              const x1 = 500 + Math.cos(ang) * 355;
              const y1 = 500 + Math.sin(ang) * 355;
              const x2 = 500 + Math.cos(ang) * 690;
              const y2 = 500 + Math.sin(ang) * 690;
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="rgba(255,255,255,0.55)"
                  strokeWidth={i % 3 === 0 ? 2.4 : 1.3}
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
        </div>
      )}

      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5">
        {/* Top Ski Telemetry Bar */}
        <div className="flex items-start justify-between gap-3">
          {/* Left Stats: Score, Distance, Speed, Active Elevation Biome & Checkpoint */}
          <div className="pointer-events-auto flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="glass-panel rounded-2xl px-4 py-2.5 min-w-[140px]">
                <div className="text-[10px] uppercase tracking-wider text-sky-200/75">
                  ★ Score · 得分
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-bold text-white">
                    {score.toLocaleString()}
                  </span>
                  {combo > 1 && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/25 border border-amber-300/50 px-2 py-0.5 text-xs font-semibold text-amber-200">
                      <Flame className="w-3 h-3" />×{combo}
                    </span>
                  )}
                </div>
              </div>

              <div className="glass-panel rounded-2xl px-4 py-2.5 flex items-center gap-4">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-300/75">距离</div>
                  <div className="font-mono text-lg font-semibold text-white">{distance}m</div>
                </div>
                <div className="h-7 w-px bg-white/15" />
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-300/75 flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-cyan-300" />
                    <span>时速</span>
                  </div>
                  <div className="font-mono text-lg font-semibold text-cyan-200">
                    {speedKmh} km/h
                  </div>
                </div>
                <div className="hidden md:block h-7 w-px bg-white/15" />
                <div className="hidden md:block">
                  <div className="text-[10px] uppercase tracking-wider text-emerald-200/80 flex items-center gap-1">
                    <TreePine className="w-3 h-3 text-emerald-300" />
                    <span>圣诞树检查点 #{checkpointsPassed + 1}</span>
                  </div>
                  <div className="font-mono text-sm font-medium text-emerald-200">
                    前方 {nextCpRemaining}m
                  </div>
                </div>
              </div>
            </div>

            {/* Active Alpine Elevation Zone Pill */}
            <div className="flex items-center gap-2">
              <div className="glass-panel rounded-full px-3.5 py-1 text-[11px] font-medium text-sky-100">
                {currentZoneBadge}
              </div>
            </div>
          </div>

          {/* Right Shields + View Toggle + Snowboard/Ski Toggle + Pause / Exit */}
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <div className="glass-panel rounded-full px-3.5 py-2 flex items-center gap-1.5">
                {Array.from({ length: maxHp }).map((_, idx) => (
                  <Heart
                    key={idx}
                    className={`w-4 h-4 transition ${
                      idx < hp
                        ? 'fill-rose-400 text-rose-400 drop-shadow-[0_0_8px_rgba(251,113,133,0.7)]'
                        : 'text-white/25'
                    }`}
                  />
                ))}
              </div>

              <button
                onClick={() => {
                  soundManager.unlock();
                  soundManager.setMuted(!muted);
                  toggleMuted();
                }}
                className="glass-panel rounded-full p-2.5 text-white/85 hover:bg-white/15 transition"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              {mode === 'skiing' && (
                <button
                  onClick={pauseSkiing}
                  className="glass-panel rounded-full p-2.5 text-white/85 hover:bg-white/15 transition"
                  title="暂停 (Esc)"
                >
                  <Pause className="w-4 h-4" />
                </button>
              )}

              <button
                onClick={() => {
                  soundManager.playClick();
                  startExitingSki();
                }}
                className="glass-panel rounded-full px-3.5 py-2 text-xs text-white/90 hover:bg-white/15 transition flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>返回圣诞树</span>
              </button>
            </div>

            {/* One-Click Gear (Snowboard / Ski) & Camera POV (3rd / 1st) Switchers */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  soundManager.playClick();
                  toggleGearType();
                }}
                className="glass-panel rounded-full px-3 py-1.5 text-xs font-medium text-amber-100 hover:bg-amber-400/20 border-amber-300/40 transition flex items-center gap-1.5"
                title="切换单板 / 双板 (快捷键 B)"
              >
                <span>{gearType === 'snowboard' ? '🏂 单板' : '⛷️ 双板'}</span>
                <kbd className="text-[10px] px-1 rounded bg-white/15 text-white/80 font-mono">B</kbd>
              </button>

              <button
                onClick={() => {
                  soundManager.playClick();
                  toggleCameraView();
                }}
                className="glass-panel rounded-full px-3 py-1.5 text-xs font-medium text-cyan-100 hover:bg-cyan-400/20 border-cyan-300/45 transition flex items-center gap-1.5"
                title="切换第三人称 / 头盔第一人称 (快捷键 V)"
              >
                <Eye className="w-3.5 h-3.5 text-cyan-300" />
                <span>{cameraView === 'third_person' ? '贴身第三人称' : '头盔第一人称'}</span>
                <kbd className="text-[10px] px-1 rounded bg-white/15 text-white/80 font-mono">V</kbd>
              </button>
            </div>
          </div>
        </div>

        {/* Center-Top Event Toast & Live Airborne Stunt Callout */}
        <div className="mx-auto flex flex-col items-center gap-2 mt-2">
          {activeTrickText && mode === 'skiing' && (
            <div className="rounded-full bg-gradient-to-r from-amber-400/90 to-orange-500/90 px-5 py-1.5 text-sm font-extrabold tracking-wider text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.65)] flex items-center gap-1.5 animate-pulse">
              <Sparkles className="w-4 h-4" />
              <span>{activeTrickText}</span>
            </div>
          )}

          {banner && mode === 'skiing' && (
            <div
              key={banner.id}
              className={`backdrop-blur-md border rounded-full px-5 py-2 text-sm font-semibold shadow-xl ${bannerAccentClass}`}
            >
              {banner.text}
            </div>
          )}
        </div>

        {/* Center Modal for Pause or Game Over */}
        {(mode === 'paused' || mode === 'game_over') && (
          <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4">
            <div className="glass-panel rounded-3xl p-6 sm:p-8 max-w-md w-full text-center border-white/20">
              {mode === 'paused' ? (
                <>
                  <div className="text-3xl mb-2">⏸️</div>
                  <h2 className="text-xl font-bold text-white">极限速降已暂停</h2>
                  <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                    A/D 刻滑与转体 · W/S 冲刺刹车 &amp; 空中前/后空翻
                    <br />
                    Shift 抓板 · Space 跳跃 · V 切视角 · B 切单/双板
                  </p>
                  <div className="mt-6 flex flex-col gap-2.5">
                    <button
                      onClick={resumeSkiing}
                      className="w-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 py-3 text-sm font-semibold text-slate-950 hover:opacity-95 transition flex items-center justify-center gap-2"
                    >
                      <Play className="w-4 h-4 fill-slate-950" />
                      <span>继续速降</span>
                    </button>
                    <button
                      onClick={restartSkiingRun}
                      className="w-full rounded-full bg-white/10 hover:bg-white/15 py-2.5 text-sm text-white transition flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>重新开局</span>
                    </button>
                    <button
                      onClick={startExitingSki}
                      className="w-full rounded-full py-2.5 text-xs text-slate-300 hover:text-white transition"
                    >
                      返回圣诞树河谷
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-4xl mb-2">{isNewRecord ? '🏆' : '🏔️'}</div>
                  <h2 className="text-2xl font-bold text-white">
                    {isNewRecord ? '刷新历史新纪录！' : '本次速降结束'}
                  </h2>
                  <p className="text-xs text-sky-200/80 mt-1">
                    穿越 {checkpointsPassed} 座圣诞树检查点 · 速降 {distance} 米
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-white/8 border border-white/10 p-3.5">
                      <div className="text-[11px] text-slate-300">本次得分</div>
                      <div className="font-mono text-2xl font-bold text-white mt-0.5">
                        {score.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-amber-400/10 border border-amber-300/25 p-3.5">
                      <div className="text-[11px] text-amber-200 flex items-center justify-center gap-1">
                        <Trophy className="w-3.5 h-3.5" />
                        <span>历史最高</span>
                      </div>
                      <div className="font-mono text-2xl font-bold text-amber-200 mt-0.5">
                        {highScore.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-col gap-2.5">
                    <button
                      onClick={() => {
                        soundManager.playChime();
                        restartSkiingRun();
                      }}
                      className="w-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-400 to-emerald-400 py-3 text-sm font-semibold text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.45)] hover:opacity-95 transition flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>再来一局</span>
                    </button>
                    <button
                      onClick={() => {
                        soundManager.playClick();
                        startExitingSki();
                      }}
                      className="w-full rounded-full bg-white/10 hover:bg-white/15 py-2.5 text-sm text-white transition flex items-center justify-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>返回北欧圣诞树</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Bottom Controls Legend (Desktop) & Touch Controls (Mobile) */}
        <div className="flex items-end justify-between gap-4">
          <div className="pointer-events-auto flex sm:hidden items-center gap-2.5">
            <button
              onPointerDown={() => {
                skiRuntime.touchSteer = -1;
              }}
              onPointerUp={() => {
                skiRuntime.touchSteer = 0;
              }}
              onPointerLeave={() => {
                skiRuntime.touchSteer = 0;
              }}
              className="glass-panel rounded-2xl w-16 h-14 text-lg font-bold active:bg-sky-400/35"
            >
              ◀
            </button>
            <button
              onPointerDown={() => {
                skiRuntime.touchSteer = 1;
              }}
              onPointerUp={() => {
                skiRuntime.touchSteer = 0;
              }}
              onPointerLeave={() => {
                skiRuntime.touchSteer = 0;
              }}
              className="glass-panel rounded-2xl w-16 h-14 text-lg font-bold active:bg-sky-400/35"
            >
              ▶
            </button>
          </div>

          <div className="hidden sm:flex mx-auto glass-panel rounded-full px-4 py-1.5 text-[11px] text-slate-200/85 items-center gap-3 flex-wrap justify-center">
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-white">A / D</kbd> 刻滑 / 空中转体
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-white">W / S</kbd> 加速刹车 / 空中前·后空翻
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-white">Shift</kbd> 抓板
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-white">Space</kbd> 跳跃
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-white">V</kbd> 视角
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-white">B</kbd> 单/双板
            </span>
          </div>

          <div className="pointer-events-auto sm:hidden flex items-center gap-2">
            <button
              onPointerDown={() => {
                skiRuntime.inputBrake = true;
              }}
              onPointerUp={() => {
                skiRuntime.inputBrake = false;
              }}
              className="glass-panel rounded-2xl px-3.5 h-14 text-xs font-semibold text-amber-200 active:bg-amber-400/35"
            >
              后空翻
            </button>
            <button
              onPointerDown={() => {
                skiRuntime.inputJumpQueued = true;
              }}
              className="glass-panel rounded-2xl px-5 h-14 text-sm font-semibold text-cyan-200 active:bg-cyan-400/35"
            >
              跳跃
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
