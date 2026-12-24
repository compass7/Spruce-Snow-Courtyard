import { memo, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Camera,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  EyeOff,
  Flame,
  Gift,
  Magnet,
  Pause,
  Play,
  RotateCcw,
  Route,
  Shield,
  Sparkles,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  COURSE_LENGTH,
  gearLabels,
  getSkiCharacter,
  LIGHTING_PRESETS,
  LightingPreset,
  MONT_BLANC_LANDMARKS,
  SKI_CHARACTERS,
} from '../types';
import { activeEquipment, liveInput, useMontBlancStore } from '../store';
import { SkiMusicControl } from './SkiMusicControl';
import { alpineAudio } from '../audio/AlpineAudio';
import { useAppModeStore } from '../../store/useAppModeStore';
import { useWorldStore } from '../../store/useWorldStore';
import { soundManager } from '../../audio/SoundManager';
import ridersPhoto from '../assets/riders.jpg';

// The same cast photograph supplies all four portraits. Keep framing tied to the look, not grid order.
const portraitPosition = {
  cat: '9.3% 15%',
  comet: '35% 12%',
  pine: '60.6% 10%',
  race: '86.4% 7%',
};

const CAMERA_LABELS = {
  cinematic: '全景跟拍',
  chase: '低角贴雪',
  pov: '第一视角',
} as const;

interface IntroCardTheme {
  card: string;
  eyebrow: string;
  title: string;
  description: string;
  sectionLabel: string;
  sectionSub: string;
  charActive: string;
  charInactive: string;
  charBadgeActive: string;
  charBadgeInactive: string;
  pillActive: string;
  pillInactive: string;
  cta: string;
  ctaIcon: string;
  hints: string;
  hintDot: string;
}

const INTRO_CARD_THEMES: Record<LightingPreset, IntroCardTheme> = {
  alpenglow: {
    card: 'bg-[#1c1630]/75 border-rose-200/30 shadow-[0_18px_52px_rgba(16,10,32,0.52)]',
    eyebrow: 'text-amber-200/95',
    title: 'text-white',
    description: 'text-rose-100/90',
    sectionLabel: 'text-amber-200/90',
    sectionSub: 'text-rose-100/75',
    charActive:
      'bg-gradient-to-br from-amber-300/30 via-rose-300/25 to-pink-300/25 border-amber-200/75 text-white shadow-[0_4px_14px_rgba(251,191,36,0.22)]',
    charInactive:
      'bg-white/[0.07] border-white/15 text-rose-100/85 hover:bg-white/15 hover:border-white/30 hover:text-white',
    charBadgeActive: 'bg-amber-200/25 text-amber-100 border-amber-200/45',
    charBadgeInactive: 'bg-white/10 text-rose-100/70 border-white/10',
    pillActive:
      'bg-gradient-to-r from-amber-300/35 to-rose-300/35 border-amber-200/70 text-white font-medium shadow-[0_2px_12px_rgba(251,191,36,0.2)]',
    pillInactive: 'bg-white/10 border-white/20 text-rose-100/85 hover:bg-white/15 hover:text-white',
    cta: 'bg-gradient-to-r from-amber-300 via-rose-300 to-pink-300 text-slate-950 shadow-[0_0_24px_rgba(251,146,160,0.55)]',
    ctaIcon: 'fill-slate-950',
    hints: 'text-rose-100/80',
    hintDot: 'text-rose-200/45',
  },
  summit: {
    card: 'bg-[#f4f9ff]/85 border-sky-900/15 ring-1 ring-inset ring-white/80 shadow-[0_18px_48px_rgba(15,48,92,0.18)]',
    eyebrow: 'text-sky-700 font-semibold',
    title: 'text-slate-900',
    description: 'text-slate-700',
    sectionLabel: 'text-sky-800',
    sectionSub: 'text-slate-600',
    charActive:
      'bg-gradient-to-br from-sky-600 to-blue-600 border-sky-600 text-white shadow-[0_4px_14px_rgba(2,132,199,0.3)]',
    charInactive:
      'bg-sky-950/[0.04] border-sky-900/15 text-slate-700 hover:bg-sky-950/10 hover:border-sky-900/25 hover:text-slate-950',
    charBadgeActive: 'bg-white/20 text-white border-white/30',
    charBadgeInactive: 'bg-sky-950/10 text-slate-600 border-sky-900/10',
    pillActive:
      'bg-gradient-to-r from-sky-600 to-blue-600 border-sky-600 text-white font-medium shadow-[0_4px_12px_rgba(2,132,199,0.32)]',
    pillInactive: 'bg-sky-950/5 border-sky-900/15 text-slate-700 hover:bg-sky-950/10 hover:text-slate-950',
    cta: 'bg-gradient-to-r from-sky-500 via-blue-500 to-cyan-500 text-white shadow-[0_8px_24px_rgba(14,165,233,0.42)]',
    ctaIcon: 'fill-white',
    hints: 'text-slate-600 font-medium',
    hintDot: 'text-slate-400',
  },
  aurora: {
    card: 'bg-[#091530]/80 border-sky-300/25 shadow-[0_18px_56px_rgba(4,10,28,0.65)]',
    eyebrow: 'text-cyan-300/95',
    title: 'text-slate-50',
    description: 'text-sky-100/85',
    sectionLabel: 'text-cyan-200/90',
    sectionSub: 'text-sky-200/75',
    charActive:
      'bg-gradient-to-br from-cyan-400/30 to-indigo-400/35 border-cyan-300/70 text-white shadow-[0_4px_14px_rgba(56,189,248,0.28)]',
    charInactive:
      'bg-white/[0.05] border-sky-200/15 text-sky-100/80 hover:bg-white/15 hover:border-sky-200/35 hover:text-white',
    charBadgeActive: 'bg-cyan-300/20 text-cyan-100 border-cyan-200/40',
    charBadgeInactive: 'bg-white/10 text-sky-200/70 border-white/10',
    pillActive:
      'bg-gradient-to-r from-cyan-400/30 to-indigo-400/35 border-cyan-300/65 text-white font-medium shadow-[0_2px_14px_rgba(56,189,248,0.28)]',
    pillInactive: 'bg-white/5 border-sky-200/20 text-sky-100/80 hover:bg-white/15 hover:text-white',
    cta: 'bg-gradient-to-r from-cyan-300 via-sky-300 to-indigo-300 text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.48)]',
    ctaIcon: 'fill-slate-950',
    hints: 'text-sky-200/75',
    hintDot: 'text-sky-300/40',
  },
};

function formatTime(sec: number) {
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  const tenths = Math.floor((sec * 10) % 10);
  return `${mins}:${String(rem).padStart(2, '0')}.${tenths}`;
}

interface FinishSparkleSpec {
  left: string;
  delay: string;
  duration: string;
  drift: string;
  size: number;
  color: string;
  isStar: boolean;
}

const FINISH_SPARKLES: FinishSparkleSpec[] = [
  { left: '6%', delay: '0s', duration: '4.4s', drift: '18px', size: 10, color: '#fde68a', isStar: true },
  { left: '13%', delay: '0.4s', duration: '5.1s', drift: '-14px', size: 8, color: '#fda4af', isStar: false },
  { left: '20%', delay: '0.15s', duration: '4.8s', drift: '22px', size: 11, color: '#fef08a', isStar: true },
  { left: '27%', delay: '0.9s', duration: '5.4s', drift: '-18px', size: 7, color: '#7dd3fc', isStar: false },
  { left: '34%', delay: '0.25s', duration: '4.6s', drift: '15px', size: 9, color: '#6ee7b7', isStar: false },
  { left: '41%', delay: '0.7s', duration: '5.2s', drift: '-12px', size: 12, color: '#fde68a', isStar: true },
  { left: '49%', delay: '0.1s', duration: '4.5s', drift: '16px', size: 8, color: '#fb7185', isStar: false },
  { left: '56%', delay: '0.55s', duration: '5.0s', drift: '-20px', size: 11, color: '#fef3c7', isStar: true },
  { left: '63%', delay: '0.3s', duration: '4.7s', drift: '14px', size: 7, color: '#67e8f9', isStar: false },
  { left: '70%', delay: '0.85s', duration: '5.3s', drift: '-16px', size: 10, color: '#fde68a', isStar: true },
  { left: '78%', delay: '0.2s', duration: '4.9s', drift: '20px', size: 8, color: '#fda4af', isStar: false },
  { left: '85%', delay: '0.65s', duration: '4.6s', drift: '-14px', size: 11, color: '#6ee7b7', isStar: true },
  { left: '92%', delay: '0.35s', duration: '5.2s', drift: '12px', size: 9, color: '#fde68a', isStar: false },
  { left: '16%', delay: '1.6s', duration: '5.0s', drift: '16px', size: 7, color: '#fff1f2', isStar: false },
  { left: '37%', delay: '1.9s', duration: '4.7s', drift: '-15px', size: 10, color: '#fcd34d', isStar: true },
  { left: '60%', delay: '1.4s', duration: '5.1s', drift: '18px', size: 8, color: '#fb7185', isStar: false },
  { left: '82%', delay: '1.8s', duration: '4.8s', drift: '-18px', size: 10, color: '#fde68a', isStar: true },
];

/**
 * Isolated 14Hz telemetry pill: updates only speed/altitude/combo without re-rendering
 * the entire MontBlancHUD tree or forcing compositor backdrop-blur invalidations.
 */
const LiveSpeedPill = memo(function LiveSpeedPill() {
  const speedKmh = useMontBlancStore((s) => s.speedKmh);
  const altitudeM = useMontBlancStore((s) => s.altitudeM);
  const flowCombo = useMontBlancStore((s) => s.flowCombo);

  return (
    <div className="ski-speed rounded-full bg-[#1a1830]/78 border border-white/15 px-3.5 py-1.5 flex items-center gap-3 text-xs text-white">
      <div className="flex items-baseline gap-1">
        <span className="font-mono text-base font-bold text-amber-200 tabular-nums">{speedKmh}</span>
        <span className="text-[10px] text-rose-100/70">km/h</span>
      </div>
      <span className="text-white/20">|</span>
      <div className="flex items-baseline gap-1">
        <span className="font-mono text-sm font-semibold text-sky-200 tabular-nums">{altitudeM}</span>
        <span className="text-[10px] text-rose-100/70">m</span>
      </div>
      <span className="text-white/20">|</span>
      <div className="flex items-center gap-1 text-rose-200">
        <Flame className="w-3.5 h-3.5 text-amber-300" />
        <span className="font-mono font-semibold">×{flowCombo}</span>
      </div>
    </div>
  );
});

const LiveProgressPanel = memo(function LiveProgressPanel() {
  const distanceM = useMontBlancStore((s) => s.distanceM);
  const score = useMontBlancStore((s) => s.score);
  const giftsCollected = useMontBlancStore((s) => s.giftsCollected);
  const elapsedSec = useMontBlancStore((s) => s.elapsedSec);
  const boostTimer = useMontBlancStore((s) => s.boostTimer);
  const magnetTimer = useMontBlancStore((s) => s.magnetTimer);
  const hasShield = useMontBlancStore((s) => s.hasShield);

  const progressPct = Math.min(100, (distanceM / COURSE_LENGTH) * 100);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="ski-progress rounded-2xl bg-[#1a1830]/74 border border-white/15 px-3.5 py-2 max-w-[270px]">
        <div className="flex items-center justify-between text-[11px] text-rose-100/90 mb-1">
          <span>雪道滑行进度</span>
          <span className="font-mono text-amber-200 tabular-nums">
            {distanceM}m / {COURSE_LENGTH}m
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-300 via-rose-300 to-indigo-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-white/80 gap-2">
          <span className="flex items-center gap-1">
            <Trophy className="w-3 h-3 text-amber-300" />
            <span className="font-mono font-semibold text-white tabular-nums">{score.toLocaleString()}</span>
          </span>
          <span className="flex items-center gap-1 text-amber-200/95" title="已收集圣诞礼包">
            <Gift className="w-3 h-3 text-rose-300" />
            <span className="font-mono font-semibold tabular-nums">{giftsCollected}</span>
          </span>
          <span className="font-mono text-rose-100/75 tabular-nums">{formatTime(elapsedSec)}</span>
        </div>
      </div>

      {(boostTimer > 0 || magnetTimer > 0 || hasShield) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {boostTimer > 0 && (
            <div className="rounded-full bg-cyan-500/30 border border-cyan-300/55 px-2.5 py-0.5 text-[11px] font-medium text-cyan-100 flex items-center gap-1 shadow">
              <Zap className="w-3 h-3 text-cyan-300" />
              <span className="tabular-nums">冲刺 {boostTimer.toFixed(1)}s</span>
            </div>
          )}
          {magnetTimer > 0 && (
            <div className="rounded-full bg-purple-500/30 border border-purple-300/55 px-2.5 py-0.5 text-[11px] font-medium text-purple-100 flex items-center gap-1 shadow">
              <Magnet className="w-3 h-3 text-purple-300" />
              <span className="tabular-nums">磁铁 {magnetTimer.toFixed(1)}s</span>
            </div>
          )}
          {hasShield && (
            <div className="rounded-full bg-emerald-500/30 border border-emerald-300/55 px-2.5 py-0.5 text-[11px] font-medium text-emerald-100 flex items-center gap-1 shadow">
              <Shield className="w-3 h-3 text-emerald-300" />
              <span>避撞护盾</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

const BoostEdgeGlow = memo(function BoostEdgeGlow() {
  const boostActive = useMontBlancStore((s) => s.boostTimer > 0);
  if (!boostActive) return null;
  return (
    <div
      className="pointer-events-none fixed inset-0 z-10"
      style={{
        background:
          'radial-gradient(ellipse at center, transparent 60%, rgba(34, 211, 238, 0.14) 86%, rgba(125, 211, 252, 0.3) 100%)',
      }}
    />
  );
});

const PausedModal = memo(function PausedModal({
  onResume,
  onRestart,
  onBackToIntro,
}: {
  onResume: () => void;
  onRestart: () => void;
  onBackToIntro: () => void;
}) {
  const distanceM = useMontBlancStore((s) => s.distanceM);
  const score = useMontBlancStore((s) => s.score);

  return (
    <div className="pointer-events-auto rounded-3xl bg-[#19162e]/85 backdrop-blur-xl border border-rose-200/25 px-8 py-6 text-center shadow-2xl">
      <h3 className="text-xl font-semibold text-white tracking-wider">已暂停滑行</h3>
      <p className="text-xs text-rose-100/75 mt-1">
        当前里程 {distanceM}m · 得分 {score.toLocaleString()}
      </p>
      <div className="mt-5 flex items-center justify-center gap-2.5 flex-wrap">
        <button
          onClick={onResume}
          className="rounded-full bg-gradient-to-r from-amber-300 to-rose-300 px-6 py-2 text-sm font-semibold text-slate-950 hover:scale-[1.03] transition"
        >
          继续畅滑
        </button>
        <button
          onClick={onRestart}
          className="rounded-full bg-white/10 border border-white/20 px-4 py-2 text-sm text-white hover:bg-white/20 transition"
        >
          重新开始
        </button>
        <button
          onClick={onBackToIntro}
          className="rounded-full bg-white/10 border border-white/20 px-4 py-2 text-sm text-amber-100 hover:bg-white/20 transition"
        >
          返回选角
        </button>
      </div>
    </div>
  );
});

const FinishSummaryCard = memo(function FinishSummaryCard({
  onRestart,
  onHideCard,
  onReturnShowcase,
}: {
  onRestart: () => void;
  onHideCard: () => void;
  onReturnShowcase: () => void;
}) {
  const score = useMontBlancStore((s) => s.score);
  const highScore = useMontBlancStore((s) => s.highScore);
  const maxSpeedKmh = useMontBlancStore((s) => s.maxSpeedKmh);
  const giftsCollected = useMontBlancStore((s) => s.giftsCollected);
  const rampsHit = useMontBlancStore((s) => s.rampsHit);
  const overtakes = useMontBlancStore((s) => s.overtakes);
  const collisions = useMontBlancStore((s) => s.collisions);
  const elapsedSec = useMontBlancStore((s) => s.elapsedSec);
  const selectedCharacterId = useMontBlancStore((s) => s.selectedCharacterId);
  const character = getSkiCharacter(selectedCharacterId);
  const { gear } = useMontBlancStore(activeEquipment);

  const finishRank =
    collisions === 0 && score >= 9500
      ? { grade: 'S+', title: '零碰撞日落雪神', badgeClass: 'bg-amber-400/25 border-amber-300/60 text-amber-200' }
      : score >= 7500
        ? { grade: 'S', title: '日落速通王者', badgeClass: 'bg-rose-400/25 border-rose-300/60 text-rose-200' }
        : score >= 4500
          ? { grade: 'A', title: '高山追光滑手', badgeClass: 'bg-sky-400/25 border-sky-300/60 text-sky-200' }
          : { grade: 'B', title: '落日悠然畅滑', badgeClass: 'bg-white/15 border-white/25 text-slate-200' };

  return (
    <div className="ski-finish-card animate-finish-card-in pointer-events-auto rounded-3xl bg-[#19162e]/85 backdrop-blur-xl border border-amber-200/40 px-7 py-5 sm:py-6 max-w-md w-full text-center shadow-[0_20px_60px_rgba(12,8,28,0.65)]">
      <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.26em] text-amber-200/90">
        <span>✦</span>
        <span>NEBULA CHRISTMAS STATION · 2,600M</span>
        <span>✦</span>
      </div>
      <div className="merry-christmas-title mt-1 font-serif italic font-bold tracking-wide text-3xl sm:text-4xl leading-tight">
        Merry Christmas
      </div>
      <h3 className="mt-1 text-base sm:text-lg font-semibold text-white/95">抵达星云圣诞驿站</h3>

      <div className="mt-2.5 flex items-center justify-center gap-2 flex-wrap">
        <span
          className={`rounded-full border px-3 py-0.5 text-xs font-bold tracking-wide ${finishRank.badgeClass}`}
        >
          评级 {finishRank.grade} · {finishRank.title}
        </span>
        {collisions === 0 && (
          <span className="rounded-full bg-emerald-500/20 border border-emerald-300/50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
            零碰撞奖励 +500
          </span>
        )}
      </div>

      <div className="ski-finish-grid mt-3.5 grid grid-cols-3 gap-2 text-center">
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
          <div className="text-[10px] text-rose-100/70">收集礼包</div>
          <div className="font-mono text-lg font-bold text-amber-300 mt-0.5">{giftsCollected} 个</div>
        </div>
        <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5">
          <div className="text-[10px] text-rose-100/70">飞坡腾空</div>
          <div className="font-mono text-base font-bold text-cyan-200 mt-0.5">{rampsHit} 次</div>
        </div>
        <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5">
          <div className="text-[10px] text-rose-100/70">丝滑超车</div>
          <div className="font-mono text-base font-bold text-rose-200 mt-0.5">{overtakes} 次</div>
        </div>
        <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5">
          <div className="text-[10px] text-rose-100/70">碰撞次数</div>
          <div
            className={`font-mono text-base font-bold mt-0.5 ${
              collisions === 0 ? 'text-emerald-300' : 'text-rose-400'
            }`}
          >
            {collisions} 次
          </div>
        </div>
      </div>
      <div className="ski-finish-meta mt-2.5 text-xs text-rose-100/75">
        {character.name}（{gearLabels[gear]}） · 用时 {formatTime(elapsedSec)} · 历史最高分 {highScore.toLocaleString()}
      </div>
      <div className="ski-finish-actions mt-4 sm:mt-5 flex items-center justify-center gap-2.5 flex-wrap">
        <button
          onClick={onRestart}
          className="rounded-full bg-gradient-to-r from-amber-300 via-rose-300 to-pink-300 px-5 py-2.5 text-sm font-bold text-slate-950 hover:scale-[1.03] transition"
        >
          再滑一趟
        </button>
        <button
          onClick={onHideCard}
          className="rounded-full bg-white/10 border border-white/20 px-4 py-2.5 text-sm text-amber-100 hover:bg-white/20 transition flex items-center gap-1.5"
        >
          <EyeOff className="w-3.5 h-3.5" />
          <span>欣赏终点站</span>
        </button>
        <button
          onClick={onReturnShowcase}
          className="rounded-full bg-white/10 border border-white/20 px-4 py-2.5 text-sm text-white hover:bg-white/20 transition"
        >
          回到雪院
        </button>
      </div>
    </div>
  );
});

/**
 * Dreamy Sunset Alpenglow Glass HUD for "日落金山 · 治愈系单板雪山速通"
 * Lightweight, serene, rose-gold & twilight-lavender frosted glass aesthetic
 * keeping the golden sunset sun & rosy snow piste completely unobstructed!
 */
const touchIcons = {
  left: ChevronsLeft,
  right: ChevronsRight,
  brake: ArrowDownToLine,
  jumpHeld: ArrowUpFromLine,
};

function SkiTouchButton({ action, label }: { action: keyof typeof touchIcons; label: string }) {
  const Icon = touchIcons[action];
  const pointer = useRef<number | null>(null);
  const [pressed, setPressed] = useState(false);

  function press(event: PointerEvent<HTMLButtonElement>) {
    if (pointer.current !== null || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = event.pointerId;
    if (action === 'jumpHeld') liveInput.jumpQueued = true;
    liveInput[action] = true;
    setPressed(true);
  }

  function release(event: PointerEvent<HTMLButtonElement>) {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    liveInput[action] = false;
    setPressed(false);
  }

  // Pausing or switching apps can remove a held control before pointerup arrives.
  useEffect(() => {
    const reset = () => {
      if (pointer.current === null) return;
      pointer.current = null;
      liveInput[action] = false;
      if (action === 'jumpHeld') liveInput.jumpQueued = false;
      setPressed(false);
    };
    window.addEventListener('blur', reset);
    return () => {
      window.removeEventListener('blur', reset);
      reset();
    };
  }, [action]);

  return (
    <button
      type="button"
      className="ski-touch-button"
      data-action={action}
      data-pressed={pressed}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Icon aria-hidden="true" strokeWidth={2.6} />
      {label}
    </button>
  );
}

export function MontBlancHUD({ orientationButton }: { orientationButton: ReactNode }) {
  const [finishCardHidden, setFinishCardHidden] = useState(false);
  const [finishSummaryReady, setFinishSummaryReady] = useState(false);
  const [showHitFlash, setShowHitFlash] = useState(false);
  const phase = useMontBlancStore((s) => s.phase);
  const cameraMode = useMontBlancStore((s) => s.cameraMode);
  const lighting = useMontBlancStore((s) => s.lighting);
  const selectedCharacterId = useMontBlancStore((s) => s.selectedCharacterId);
  const { gear } = useMontBlancStore(activeEquipment);
  const isSnowboard = gear === 'snowboard';
  const setGear = useMontBlancStore((s) => s.setGear);
  const soundEnabled = useMontBlancStore((s) => s.soundEnabled);
  const aerialFocusZ = useMontBlancStore((s) => s.aerialFocusZ);
  const hitFlashId = useMontBlancStore((s) => s.hitFlashId);
  const activeBanner = useMontBlancStore((s) => s.activeBanner);
  const trickToast = useMontBlancStore((s) => s.trickToast);

  const startFromIntro = useMontBlancStore((s) => s.startFromIntro);
  const restartRun = useMontBlancStore((s) => s.restartRun);
  const resetToIntro = useMontBlancStore((s) => s.resetToIntro);
  const togglePause = useMontBlancStore((s) => s.togglePause);
  const toggleAerialView = useMontBlancStore((s) => s.toggleAerialView);
  const setAerialFocusZ = useMontBlancStore((s) => s.setAerialFocusZ);
  const cycleCameraMode = useMontBlancStore((s) => s.cycleCameraMode);
  const setLighting = useMontBlancStore((s) => s.setLighting);
  const setSelectedCharacter = useMontBlancStore((s) => s.setSelectedCharacter);
  const cycleLighting = useMontBlancStore((s) => s.cycleLighting);
  const toggleSound = useMontBlancStore((s) => s.toggleSound);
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
    if (phase !== 'finished') {
      if (finishCardHidden) setFinishCardHidden(false);
      if (finishSummaryReady) setFinishSummaryReady(false);
      return;
    }
    // Brief unobstructed celebration beat so fireworks + "Merry Christmas" shine first
    setFinishSummaryReady(false);
    const t = window.setTimeout(() => setFinishSummaryReady(true), 1850);
    return () => window.clearTimeout(t);
  }, [phase]);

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

  useEffect(() => {
    if (hitFlashId === 0 || phase !== 'playing') {
      setShowHitFlash(false);
      return;
    }
    setShowHitFlash(true);
    const t = window.setTimeout(() => setShowHitFlash(false), 660);
    return () => window.clearTimeout(t);
  }, [hitFlashId, phase]);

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

  const introTheme = INTRO_CARD_THEMES[lighting];
  const selectedCharacter = getSkiCharacter(selectedCharacterId);

  const toastToneClass =
    trickToast?.tone === 'rose'
      ? 'from-rose-600/70 via-red-500/65 to-rose-700/70 border-rose-300/65 text-rose-50'
      : trickToast?.tone === 'cyan'
        ? 'from-cyan-500/40 via-sky-400/35 to-indigo-400/40 border-cyan-200/55 text-cyan-50'
        : trickToast?.tone === 'emerald'
          ? 'from-emerald-500/40 via-teal-400/35 to-emerald-600/40 border-emerald-200/55 text-emerald-50'
          : 'from-amber-500/35 via-rose-400/35 to-indigo-400/35 border-amber-200/45 text-amber-100';

  return (
    <div
      className={`world-hud pointer-events-none absolute inset-0 z-20 flex flex-col justify-between transition-[opacity,transform] duration-500 ${
        transitionPhase === 'out' ? 'opacity-0 scale-[0.985]' : 'opacity-100 scale-100'
      }`}
    >
      {/* Collision Red Edge Vignette Flash (auto-unmounts after 660ms) */}
      {phase === 'playing' && showHitFlash && (
        <div
          key={`hit-${hitFlashId}`}
          className="animate-hit-flash pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              'radial-gradient(ellipse at center, transparent 52%, rgba(244, 63, 94, 0.28) 82%, rgba(225, 29, 72, 0.56) 100%)',
          }}
        />
      )}

      {/* Subtle Active Boost Edge Glow */}
      {phase === 'playing' && <BoostEdgeGlow />}

      {/* Celebratory Finish Starlight Halo & Floating Holiday Sparkles */}
      {phase === 'finished' && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          <div
            className="animate-finish-burst absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 50% 34%, rgba(253, 224, 138, 0.36) 0%, rgba(251, 146, 170, 0.18) 38%, transparent 72%)',
            }}
          />
          {FINISH_SPARKLES.map((sp, i) => (
            <span
              key={i}
              className="finish-sparkle-flake absolute -top-4 select-none"
              style={
                {
                  left: sp.left,
                  animationDelay: sp.delay,
                  animationDuration: sp.duration,
                  '--flake-drift': sp.drift,
                  color: sp.color,
                  fontSize: `${sp.size}px`,
                } as React.CSSProperties
              }
            >
              {sp.isStar ? '✦' : '●'}
            </span>
          ))}
        </div>
      )}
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
              className="rounded-full whitespace-nowrap bg-[#1a1830]/65 backdrop-blur-md border border-rose-200/25 px-3.5 py-2 text-xs font-medium text-rose-50 hover:bg-[#2a2448]/80 transition flex items-center gap-1.5 shadow-lg"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-amber-200" />
              <span>返回云杉雪院</span>
            </button>
            {orientationButton}

            {phase === 'playing' && <LiveSpeedPill />}
          </div>

          {phase === 'playing' && <LiveProgressPanel />}
        </div>

        {/* Right: Camera, Sunset Lighting, Aerial Map, Music & Audio Pills */}
        <div className="ski-actions relative pointer-events-auto flex flex-wrap justify-end items-center gap-1.5">
          <button
            onClick={cycleCameraMode}
            className="rounded-full bg-[#1a1830]/75 border border-white/15 px-3 py-1.5 text-xs text-white/90 hover:bg-white/15 transition flex items-center gap-1.5"
            title="切换镜头视角 (C)"
          >
            <Camera className="w-3.5 h-3.5 text-amber-200" />
            <span>{CAMERA_LABELS[cameraMode]}</span>
          </button>

          <button
            onClick={cycleLighting}
            className="rounded-full bg-[#1a1830]/75 border border-white/15 px-3 py-1.5 text-xs text-white/90 hover:bg-white/15 transition flex items-center gap-1.5"
            title="切换光影氛围 (L)"
          >
            <Sun className="w-3.5 h-3.5 text-rose-300" />
            <span>{LIGHTING_PRESETS[lighting].label}</span>
          </button>

          <button
            onClick={() => toggleAerialView()}
            className={`rounded-full border px-3 py-1.5 text-xs transition flex items-center gap-1.5 ${
              phase === 'aerial'
                ? 'bg-rose-400/35 border-rose-300/60 text-white'
                : 'bg-[#1a1830]/75 border-white/15 text-white/90 hover:bg-white/15'
            }`}
            title="空中俯瞰整条日落雪道 (M)"
          >
            <Route className="w-3.5 h-3.5 text-sky-200" />
            <span>路线俯瞰</span>
          </button>

          <SkiMusicControl />

          <button
            onClick={handleToggleSound}
            className="rounded-full bg-[#1a1830]/75 border border-white/15 p-2 text-white/85 hover:bg-white/15 transition"
            title={soundEnabled ? '静音' : '开启声音'}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          {phase === 'playing' && (
            <>
              <button
                onClick={togglePause}
                className="rounded-full bg-[#1a1830]/75 border border-white/15 p-2 text-white/85 hover:bg-white/15 transition"
                title="暂停 (Esc)"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={restartRun}
                className="rounded-full bg-[#1a1830]/75 border border-white/15 p-2 text-white/85 hover:bg-white/15 transition"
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
        {/* Stacked Act Milestone Banner & Action Toast (lifted high & compact on mobile) */}
        {phase === 'playing' && (activeBanner || trickToast) && (
          <div className="ski-notice-stack pointer-events-none absolute inset-x-0 top-4 z-20 flex flex-col items-center gap-1.5">
            {activeBanner && (
              <div
                key={activeBanner.shownAt}
                className="ski-landmark-banner rounded-2xl bg-[#1a1830]/65 backdrop-blur-md border border-rose-200/30 px-6 py-3 text-center shadow-2xl animate-banner-in"
              >
                <div className="ski-landmark-eyebrow text-[10px] uppercase tracking-[0.28em] text-amber-200/90">
                  {activeBanner.landmark.alpineName} · {activeBanner.landmark.elevationM}M
                </div>
                <div className="ski-landmark-title text-lg font-semibold text-white tracking-wider mt-0.5">
                  {activeBanner.landmark.chineseName}
                </div>
                <div className="ski-landmark-sub text-xs text-rose-100/80 mt-0.5">
                  {activeBanner.landmark.subtitle}
                </div>
              </div>
            )}

            {trickToast && (
              <div
                key={trickToast.id}
                className={`ski-trick-toast rounded-full bg-gradient-to-r backdrop-blur-md border px-4 py-1.5 text-xs font-semibold flex items-center gap-1.5 shadow-lg ${toastToneClass}`}
              >
                {trickToast.tone === 'rose' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-200" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-amber-200" />
                )}
                <span>{trickToast.label}</span>
                {trickToast.points > 0 && (
                  <span className="font-mono font-bold text-amber-200">+{trickToast.points}</span>
                )}
                {trickToast.points < 0 && (
                  <span className="font-mono font-bold text-rose-100">{trickToast.points}</span>
                )}
              </div>
            )}
          </div>
        )}

        {/* INTRO LAUNCH CARD (Positioned cleanly at lower-right so the Selected Skier & Golden Sunset shine 100% unobstructed!) */}
        {phase === 'intro' && (
          <div
            className={`ski-intro pointer-events-auto mt-auto ml-auto mb-2 mr-1 rounded-3xl backdrop-blur-xl border px-5 sm:px-6 py-4 max-w-md w-full text-left transition-colors duration-300 ${introTheme.card}`}
          >
            <div className={`text-[10px] uppercase tracking-[0.28em] transition-colors duration-300 ${introTheme.eyebrow}`}>
              ALTAY SOLO FREERIDE · 2,600M
            </div>
            <h2 className={`mt-1 text-xl sm:text-2xl font-semibold tracking-wide transition-colors duration-300 ${introTheme.title}`}>
              一首歌的时间 · 落日雪山畅滑
            </h2>
            <p className={`mt-1.5 text-xs leading-relaxed transition-colors duration-300 ${introTheme.description}`}>
              单人自由滑雪，选好你的雪场角色即可出发。飞坡腾空、收集圣诞与特效礼包（加速/磁铁/护盾），灵活避让中段雪友与行人。
            </p>

            {/* 4-Character Solo Rider Selector */}
            <div className="ski-char-picker mt-3">
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className={`font-medium transition-colors duration-300 ${introTheme.sectionLabel}`}>
                  选择滑雪角色
                </span>
                <span className={`font-medium transition-colors duration-300 ${introTheme.sectionSub}`}>
                  {selectedCharacter.name} · {selectedCharacter.tagline}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {SKI_CHARACTERS.map((char) => {
                  const active = char.id === selectedCharacterId;
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => {
                        soundManager.playClick();
                        setSelectedCharacter(char.id);
                      }}
                      aria-pressed={active}
                      aria-label={`${char.name} · MBTI ${char.mbti}`}
                      className={`ski-char-btn relative min-w-0 overflow-hidden rounded-xl border flex flex-col items-center gap-1 p-1 transition ${
                        active ? introTheme.charActive : introTheme.charInactive
                      }`}
                    >
                      <span
                        className="ski-portrait w-full block rounded-lg"
                        aria-hidden="true"
                        style={{
                          backgroundImage: `url(${ridersPhoto})`,
                          backgroundColor: char.jacketColor,
                          backgroundPosition: portraitPosition[char.look],
                        }}
                      />
                      <span className="ski-char-label flex items-center justify-center gap-1 whitespace-nowrap">
                        <span className="text-xs font-semibold leading-tight">{char.name}</span>
                        <span
                          title={`MBTI · ${char.mbti}`}
                          className={`rounded-full border px-1 py-px text-[10px] font-semibold leading-tight ${
                            active ? introTheme.charBadgeActive : introTheme.charBadgeInactive
                          }`}
                        >
                          {char.mbti}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="ski-equipment">
              <div className="ski-options" role="group" aria-label="雪具">
                {(['snowboard', 'skis'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={gear === value}
                    onClick={() => setGear(value)}
                    className={gear === value ? introTheme.pillActive : introTheme.pillInactive}
                  >
                    {gearLabels[value]}
                  </button>
                ))}
              </div>
              <span className={`justify-self-end text-[11px] ${introTheme.sectionSub}`}>
                {isSnowboard ? '右脚在前 · 侧身滑行' : '双板平行 · 配备雪杖'}
              </span>
            </div>

            <div className="ski-start-row mt-3 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1">
                {(['alpenglow', 'summit', 'aurora'] as LightingPreset[]).map((key) => (
                  <button
                    key={key}
                    onClick={() => setLighting(key)}
                    className={`rounded-full px-2.5 py-1 text-[11px] border transition ${
                      lighting === key ? introTheme.pillActive : introTheme.pillInactive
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
                className={`rounded-full px-6 py-2 text-xs sm:text-sm font-bold hover:scale-[1.03] active:scale-[0.98] transition flex items-center gap-1.5 ${introTheme.cta}`}
              >
                <Play className={`w-3.5 h-3.5 ${introTheme.ctaIcon}`} />
                <span>开始落日畅滑</span>
              </button>
            </div>

            <div className={`mt-2.5 text-[10px] flex flex-wrap gap-x-2.5 gap-y-0.5 transition-colors duration-300 ${introTheme.hints}`}>
              <span>{isSnowboard ? 'A/D 换刃' : 'A/D 转向'}·空中转体</span>
              <span className={introTheme.hintDot}>·</span>
              <span>W 冲刺</span>
              <span className={introTheme.hintDot}>·</span>
              <span>{isSnowboard ? 'S 推坡' : 'S 刹车'}</span>
              <span className={introTheme.hintDot}>·</span>
              <span>{isSnowboard ? 'Space 腾空/抓板' : 'Space 腾空'}</span>
              <span className={introTheme.hintDot}>·</span>
              <span>C 镜头</span>
            </div>
          </div>
        )}

        {/* PAUSED MODAL */}
        {phase === 'paused' && (
          <PausedModal onResume={togglePause} onRestart={restartRun} onBackToIntro={resetToIntro} />
        )}

        {/* HERO "MERRY CHRISTMAS" CELEBRATION BANNER (on finish arrival & while admiring finish station) */}
        {phase === 'finished' && (!finishSummaryReady || finishCardHidden) && (
          <div
            className={`ski-merry-hero pointer-events-none flex flex-col items-center text-center ${
              finishCardHidden ? 'mb-auto mt-3 sm:mt-5' : 'mb-auto mt-10 sm:mt-14 animate-merry-entrance'
            }`}
          >
            <div className="inline-flex items-center gap-2 rounded-full bg-[#19162e]/55 backdrop-blur-md border border-amber-200/35 px-3.5 py-1 text-[10px] uppercase tracking-[0.28em] text-amber-200 shadow-lg">
              <span>✦</span>
              <span>2,600M FINISH · NEBULA STATION</span>
              <span>✦</span>
            </div>
            <div className="merry-christmas-title mt-2 font-serif italic font-bold tracking-wide text-4xl sm:text-6xl leading-tight">
              Merry Christmas
            </div>
            <div className="mt-1 text-xs sm:text-sm text-rose-50/90 drop-shadow-[0_2px_10px_rgba(15,10,30,0.85)] tracking-widest">
              抵达星云圣诞驿站 · 愿冬日星光与你同行
            </div>
          </div>
        )}

        {/* FINISH SUMMARY CARD */}
        {phase === 'finished' && finishSummaryReady && !finishCardHidden && (
          <FinishSummaryCard
            onRestart={restartRun}
            onHideCard={() => setFinishCardHidden(true)}
            onReturnShowcase={() => switchToShowcase()}
          />
        )}

        {phase === 'finished' && finishSummaryReady && finishCardHidden && (
          <div className="pointer-events-auto mt-auto ml-auto mb-2 mr-1 flex items-center gap-2">
            <button
              onClick={() => setFinishCardHidden(false)}
              className="rounded-full bg-[#19162e]/80 backdrop-blur-md border border-amber-200/35 px-4 py-2 text-xs font-medium text-amber-100 hover:bg-[#2a2448]/85 transition flex items-center gap-1.5 shadow-lg"
            >
              <Eye className="w-3.5 h-3.5 text-amber-200" />
              <span>显示完赛成绩</span>
            </button>
            <button
              onClick={restartRun}
              className="rounded-full bg-gradient-to-r from-amber-300 via-rose-300 to-pink-300 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg hover:scale-[1.03] transition"
            >
              再滑一趟
            </button>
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
        <div className="ski-touch hidden justify-between" role="group" aria-label="滑行操作">
          <div className="ski-touch-group">
            <SkiTouchButton action="left" label={isSnowboard ? '左刃' : '左转'} />
            <SkiTouchButton action="right" label={isSnowboard ? '右刃' : '右转'} />
          </div>
          <div className="ski-touch-group">
            <SkiTouchButton action="brake" label={isSnowboard ? '推坡' : '刹车'} />
            <SkiTouchButton action="jumpHeld" label="腾空" />
          </div>
        </div>
      )}
    </div>
  );
}
