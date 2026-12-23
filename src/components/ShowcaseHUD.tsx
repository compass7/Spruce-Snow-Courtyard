import { useState, type ReactNode } from 'react';
import {
  Camera,
  ChevronDown,
  CloudSnow,
  DoorOpen,
  DoorClosed,
  Eye,
  EyeOff,
  Home,
  Lamp,
  Moon,
  Mountain,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunset,
  TreePine,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TIME_SHORTCUTS } from '../config/dayNight';
import {
  type CameraPreset,
  type QualityTier,
  type SnowIntensity,
  useWorldStore,
} from '../store/useWorldStore';
import { useAppModeStore } from '../store/useAppModeStore';
import { useMontBlancStore } from '../montblanc/store';
import { formatTimeOfDay } from '../utils/math';
import { soundManager } from '../audio/SoundManager';

const CAMERA_PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'courtyard', label: '庭院主视角' },
  { id: 'tree', label: '圣诞树与雪亭' },
  { id: 'overview', label: '雪院全景' },
  { id: 'aurora', label: '极光仰望' },
];

const SNOW_LEVELS: { id: SnowIntensity; label: string }[] = [
  { id: 'calm', label: '静雪' },
  { id: 'snow', label: '飘雪' },
  { id: 'blizzard', label: '鹅毛大雪' },
];

const QUALITY_LABELS: Record<QualityTier, string> = {
  high: '高画质',
  medium: '中画质',
  low: '流畅',
};

function getTimeMoodLabel(hour: number): string {
  if (hour >= 18.6 && hour < 21.4) return '雪夜';
  if (hour >= 16.0 && hour < 18.6) return '黄昏余晖';
  if (hour >= 9.0 && hour < 16.0) return '晴雪白昼';
  if (hour >= 5.2 && hour < 9.0) return '冬日晨曦';
  return '极光深夜';
}

const CONTROL_BUTTON =
  'glass-panel rounded-full px-1.5 sm:px-3 py-1 text-[11px] whitespace-nowrap transition flex items-center justify-center gap-1';

function GateButton({ label, open, onToggle }: { label: string; open: boolean; onToggle: () => void }) {
  const Icon = open ? DoorOpen : DoorClosed;
  return (
    <button
      onClick={() => {
        soundManager.playClick();
        onToggle();
      }}
      title={`${open ? '关闭' : '打开'}${label}`}
      aria-pressed={open}
      className={`${CONTROL_BUTTON} text-slate-200/90 hover:bg-white/15`}
    >
      <Icon className="w-3 h-3" />
      <span>{label}: {open ? '开' : '关'}</span>
    </button>
  );
}

export function ShowcaseHUD({ orientationButton }: { orientationButton: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const timeOfDay = useWorldStore((s) => s.timeOfDay);
  const autoTime = useWorldStore((s) => s.autoTime);
  const snowIntensity = useWorldStore((s) => s.snowIntensity);
  const treeLightMode = useWorldStore((s) => s.treeLightMode);
  const treeLit = useWorldStore((s) => s.treeLit);
  const cabinLit = useWorldStore((s) => s.cabinLit);
  const frontGateOpen = useWorldStore((s) => s.frontGateOpen);
  const rearGateOpen = useWorldStore((s) => s.rearGateOpen);
  const pergolaGateOpen = useWorldStore((s) => s.pergolaGateOpen);
  const cameraPreset = useWorldStore((s) => s.cameraPreset);
  const quality = useWorldStore((s) => s.quality);
  const muted = useWorldStore((s) => s.muted);
  const hudHidden = useWorldStore((s) => s.hudHidden);

  const setTimeOfDay = useWorldStore((s) => s.setTimeOfDay);
  const toggleAutoTime = useWorldStore((s) => s.toggleAutoTime);
  const setSnowIntensity = useWorldStore((s) => s.setSnowIntensity);
  const cycleTreeLightMode = useWorldStore((s) => s.cycleTreeLightMode);
  const toggleCabinLit = useWorldStore((s) => s.toggleCabinLit);
  const toggleFrontGate = useWorldStore((s) => s.toggleFrontGate);
  const toggleRearGate = useWorldStore((s) => s.toggleRearGate);
  const togglePergolaGate = useWorldStore((s) => s.togglePergolaGate);
  const triggerTreeShake = useWorldStore((s) => s.triggerTreeShake);
  const selectCameraPreset = useWorldStore((s) => s.selectCameraPreset);
  const setQuality = useWorldStore((s) => s.setQuality);
  const toggleMuted = useWorldStore((s) => s.toggleMuted);
  const toggleHudHidden = useWorldStore((s) => s.toggleHudHidden);

  const highScore = useMontBlancStore((s) => s.highScore);
  const transitionPhase = useAppModeStore((s) => s.transitionPhase);
  const switchToSki = useAppModeStore((s) => s.switchToSki);

  const isTransitioning = transitionPhase !== 'idle';

  const handleEnterSki = () => {
    switchToSki();
  };

  const handleToggleMute = () => {
    soundManager.unlock();
    const nextMuted = !muted;
    soundManager.setMuted(nextMuted);
    toggleMuted();
    useMontBlancStore.getState().setSoundEnabled(!nextMuted);
  };

  const cycleQuality = () => {
    const order: QualityTier[] = ['high', 'medium', 'low'];
    setQuality(order[(order.indexOf(quality) + 1) % order.length]);
    soundManager.playClick();
  };

  if (hudHidden) {
    return (
      <button
        onClick={toggleHudHidden}
        className="restore-hud absolute z-30 glass-panel rounded-full px-3.5 py-2 text-xs text-white/90 hover:bg-white/15 transition flex items-center gap-1.5"
        title="显示控制面板"
      >
        <Eye className="w-4 h-4" />
        <span>显示界面</span>
      </button>
    );
  }

  return (
    <div
      className={`world-hud pointer-events-none absolute inset-0 z-20 flex flex-col justify-between transition-[opacity,transform] duration-500 ease-out ${
        transitionPhase === 'out'
          ? 'opacity-0 scale-[0.985]'
          : 'opacity-100 scale-100'
      }`}
    >
      {/* Title, global actions and the two rows of village controls */}
      <div className="village-header grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 sm:gap-2.5">
        {/* Left Title Badge */}
        <div className="village-title pointer-events-auto glass-panel rounded-2xl px-2 py-2 sm:px-4 sm:py-3 max-w-xs justify-self-start md:row-span-2">
          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline text-lg">🎄</span>
            <div>
              <h1 className="text-sm sm:text-base font-semibold tracking-wide text-white leading-tight">
                云杉雪院
              </h1>
              <p className="text-[11px] text-sky-200/85 mt-0.5 flex items-center gap-1.5">
                <span>❄️ {getTimeMoodLabel(timeOfDay)}</span>
                <span>·</span>
                <span className="font-mono text-amber-200/95">{formatTimeOfDay(timeOfDay)}</span>
              </p>
            </div>
          </div>
          <p className="hidden md:block text-[11px] text-slate-300/75 mt-2 leading-relaxed">
            拖拽旋转雪村视角 · 点击圣诞树切换灯效与落雪 · 点击雪亭开关暖灯
          </p>
        </div>

        {/* Right Primary Actions */}
        <div className="village-actions pointer-events-auto flex items-center gap-1 sm:gap-2 justify-self-end">
          {/* Prominent Ski Mode Launch Button */}
          <button
            onClick={handleEnterSki}
            disabled={isTransitioning}
            className="group relative overflow-hidden rounded-full bg-gradient-to-r from-sky-400 via-cyan-400 to-emerald-400 px-2 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 shadow-[0_0_28px_rgba(56,189,248,0.5)] hover:shadow-[0_0_36px_rgba(52,211,153,0.72)] hover:scale-[1.03] active:scale-[0.98] disabled:opacity-60 transition flex items-center gap-2"
          >
            <Mountain className="hidden min-[360px]:block w-4 h-4 stroke-[2.4]" />
            <span className="whitespace-nowrap">
              <span className="hidden sm:inline">进入</span>滑雪模式
            </span>
          </button>
          {orientationButton}
          <button
            className="village-toggle hidden glass-panel rounded-full text-xs text-white items-center gap-1 px-3"
            aria-controls="village-controls"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            视角与操作
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
          <button
            onClick={handleToggleMute}
            className="glass-panel rounded-full p-2 sm:p-2.5 text-white/85 hover:text-white hover:bg-white/15 transition"
            title={muted ? '开启环境音效' : '静音'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={cycleQuality}
            className="hidden sm:flex glass-panel rounded-full px-3 py-2 text-xs text-white/85 hover:bg-white/15 transition items-center gap-1.5"
            title="切换渲染画质"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{QUALITY_LABELS[quality]}</span>
          </button>
          <button
            onClick={toggleHudHidden}
            className="glass-panel rounded-full p-2 sm:p-2.5 text-white/85 hover:text-white hover:bg-white/15 transition"
            title="隐藏 UI（纯净雪夜壁纸模式）"
          >
            <EyeOff className="w-4 h-4" />
          </button>
        </div>

        <div id="village-controls" className={`village-controls ${expanded ? 'expanded' : ''} col-span-full md:col-start-2 justify-self-end flex flex-col items-end gap-2.5`}>
          <div className="pointer-events-auto grid gap-1 sm:gap-1.5 max-[439px]:[&_svg]:hidden">
            <div role="group" aria-label="雪村视角" className="grid grid-flow-col gap-1 sm:gap-1.5">
              {CAMERA_PRESETS.map((p) => (
                <button
                  key={p.id}
                  aria-pressed={cameraPreset === p.id}
                  onClick={() => {
                    soundManager.playClick();
                    selectCameraPreset(p.id);
                  }}
                  className={`${CONTROL_BUTTON} ${
                    cameraPreset === p.id
                      ? 'bg-sky-400/25 border-sky-300/60 text-white font-medium'
                      : 'text-slate-200/80 hover:bg-white/15'
                  }`}
                >
                  {p.id === 'tree' ? (
                    <TreePine className="w-3 h-3" />
                  ) : p.id === 'courtyard' ? (
                    <Home className="w-3 h-3" />
                  ) : (
                    <Camera className="w-3 h-3" />
                  )}
                  <span>{p.label}</span>
                </button>
              ))}
            </div>

            <div
              role="group"
              aria-label="雪村操作"
              className="grid grid-flow-col gap-0.5 min-[360px]:gap-1 sm:gap-1.5 max-[359px]:[&_button]:text-[10px] max-sm:[&_button]:px-1"
            >
              <button
                onClick={() => {
                  soundManager.playChime();
                  cycleTreeLightMode();
                  triggerTreeShake();
                }}
                aria-pressed={treeLit}
                className={`${CONTROL_BUTTON} ${
                  treeLit
                    ? 'text-amber-200 hover:bg-amber-400/20 border-amber-300/35'
                    : 'text-slate-300/75 hover:bg-white/15'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>
                  树灯:{' '}
                  {!treeLit
                    ? '关'
                    : treeLightMode === 'warm'
                      ? '暖金'
                      : treeLightMode === 'twinkle'
                        ? '星闪'
                        : '七彩'}
                </span>
              </button>

              <button
                onClick={() => {
                  soundManager.playClick();
                  toggleCabinLit();
                }}
                aria-pressed={cabinLit}
                className={`${CONTROL_BUTTON} ${
                  cabinLit
                    ? 'text-amber-200 border-amber-300/35 hover:bg-amber-400/20'
                    : 'text-slate-300/75 hover:bg-white/15'
                }`}
              >
                <Lamp className="w-3 h-3" />
                <span>庭院灯: {cabinLit ? '开' : '关'}</span>
              </button>

              <GateButton label="前门" open={frontGateOpen} onToggle={toggleFrontGate} />
              <GateButton label="后门" open={rearGateOpen} onToggle={toggleRearGate} />
              <GateButton label="木棚右门" open={pergolaGateOpen} onToggle={togglePergolaGate} />
            </div>
          </div>

          {highScore > 0 && (
            <div className="glass-panel rounded-full px-3 py-1 text-[11px] text-amber-200/90">
              🏆 滑雪最高分：{highScore.toLocaleString()}
            </div>
          )}
        </div>
      </div>

      {/* Ultra-Compact Bottom Floating Bar (keeps the foreground shoveled snow path 100% unobstructed!) */}
      <div className="weather-bar pointer-events-auto mx-auto w-full max-w-3xl glass-panel rounded-full px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5">
        {/* Snowfall Intensity Pills */}
        <div className="flex items-center gap-0.5 bg-white/5 p-0.5 rounded-full border border-white/10">
          <span className="pl-2 pr-1 text-sky-200/80 flex items-center">
            <CloudSnow className="w-3.5 h-3.5" />
          </span>
          {SNOW_LEVELS.map((lv) => {
            const active = snowIntensity === lv.id;
            return (
              <button
                key={lv.id}
                onClick={() => {
                  soundManager.playClick();
                  setSnowIntensity(lv.id);
                }}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-200/85 hover:bg-white/10'
                }`}
              >
                {lv.label}
              </button>
            );
          })}
        </div>

        {/* Compact 24h Scrub Bar */}
        <div className="time-scrubber flex items-center gap-2 flex-1 min-w-[160px]">
          <button
            onClick={() => {
              soundManager.playClick();
              toggleAutoTime();
            }}
            className={`rounded-full p-1 border transition ${
              autoTime
                ? 'bg-sky-400/25 border-sky-300/50 text-sky-200'
                : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
            }`}
            title={autoTime ? '暂停昼夜流逝（灯光随昼夜自动开关中）' : '开启昼夜自动流逝（灯光随昼夜自动开关）'}
          >
            {autoTime ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          </button>

          <input
            type="range"
            min={0}
            max={23.98}
            step={0.05}
            value={timeOfDay}
            onChange={(e) => {
              if (autoTime) toggleAutoTime();
              setTimeOfDay(parseFloat(e.target.value));
            }}
            className="nordic-slider flex-1 min-w-0"
            aria-label="昼夜时间轴"
          />

          <span className="font-mono text-[11px] text-sky-100 w-10 text-right">
            {formatTimeOfDay(timeOfDay)}
          </span>
        </div>

        {/* Time Shortcuts */}
        <div className="time-shortcuts flex items-center gap-1">
          {TIME_SHORTCUTS.map((sc) => {
            const Icon =
              sc.icon === 'bluehour'
                ? Sparkles
                : sc.icon === 'sunset'
                  ? Sunset
                  : sc.icon === 'sun'
                    ? Sun
                    : Moon;
            const isNear = Math.abs(timeOfDay - sc.hour) < 0.45;
            return (
              <button
                key={sc.label}
                onClick={() => {
                  soundManager.playClick();
                  setTimeOfDay(sc.hour);
                }}
                className={`rounded-full px-2 py-0.5 text-[11px] border transition flex items-center gap-1 ${
                  isNear
                    ? 'bg-amber-400/20 border-amber-300/50 text-amber-100'
                    : 'text-slate-200/85 hover:bg-white/15 border-white/10'
                }`}
              >
                <Icon className="w-3 h-3 text-sky-300" />
                <span>{sc.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
