import { useEffect, useMemo, useRef, useState } from 'react';
import { Music, Volume2, VolumeX, X } from 'lucide-react';
import { alpineAudio } from '../audio/AlpineAudio';
import { SKI_TRACKS, SkiMusic } from '../audio/SkiMusic';
import { useMontBlancStore } from '../store';

const volumeKey = 'altay_ski_music_volume_v1';
const defaultVolume = 25;

function loadVolume() {
  try {
    const value = localStorage.getItem(volumeKey);
    if (value && Number.isInteger(+value) && +value >= 0 && +value <= 100) return +value;
  } catch {
    // Storage is optional.
  }
  return defaultVolume;
}

export function SkiMusicControl() {
  const lighting = useMontBlancStore((s) => s.lighting);
  const phase = useMontBlancStore((s) => s.phase);
  const runId = useMontBlancStore((s) => s.runId);
  const soundEnabled = useMontBlancStore((s) => s.soundEnabled);
  const [volume, setVolume] = useState(loadVolume);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const lastVolume = useRef(volume || defaultVolume);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const track = SKI_TRACKS[lighting];
  const player = useMemo(() => new SkiMusic(track.url), [track, runId]);
  const active = phase === 'playing' && soundEnabled;

  useEffect(() => {
    setFailed(false);
    return () => player.dispose();
  }, [player]);

  useEffect(() => {
    function sync() {
      const ctx = alpineAudio.context;
      if (!ctx) return;
      const level = active && !document.hidden ? volume / 100 : 0;
      if (level) setFailed(false);
      player.setLevel(ctx, level, () => setFailed(true));
    }
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [player, volume, active]);

  useEffect(() => setOpen(false), [phase]);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.code !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  function changeVolume(next: number) {
    alpineAudio.unlock();
    if (next > 0) lastVolume.current = next;
    setVolume(next);
    try {
      localStorage.setItem(volumeKey, String(next));
    } catch {
      // Keep the current session's volume.
    }
  }

  return (
    <div className="flex items-center" ref={root}>
      <button
        ref={trigger}
        type="button"
        title={`音乐音量 · ${track.title} · ${volume}%`}
        aria-label="音乐音量"
        aria-expanded={open}
        onClick={() => {
          alpineAudio.unlock();
          setOpen(!open);
        }}
        className={`rounded-full border p-2 transition ${volume && soundEnabled
          ? 'bg-[#342339]/80 border-amber-200/60 text-amber-200'
          : 'bg-[#1a1830]/75 border-white/15 text-white/60'}`}
      >
        <Music className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div
          className="ski-music-panel absolute right-0 top-full mt-2 z-30 rounded-2xl border border-white/20 bg-[#211b35]/95 shadow-xl text-white"
          role="group"
          aria-label="滑雪配乐"
          onKeyDown={(event) => {
            if (event.code === 'Space' || event.code.startsWith('Arrow')) event.stopPropagation();
          }}
        >
          <div className="flex items-center gap-2 pl-3 text-sm font-semibold">
            <Music size={15} className="text-amber-200" />
            {track.title}
            <button type="button" aria-label="收起音量面板" className="ml-auto" onClick={() => setOpen(false)}>
              <X size={16} />
            </button>
          </div>
          <div className="flex items-center gap-2 pr-3">
            <button type="button" aria-label={volume ? '关闭配乐' : '开启配乐'}
              onClick={() => changeVolume(volume ? 0 : lastVolume.current)}>
              {volume ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
            <input type="range" aria-label="配乐音量" aria-valuetext={`${volume}%`} min="0" max="100"
              value={volume} onChange={(event) => changeVolume(event.currentTarget.valueAsNumber)} />
            <output className="w-9 text-right text-xs font-semibold tabular-nums text-amber-100">{volume}%</output>
          </div>
          {(failed || !soundEnabled) && (
            <p className="pb-2 pl-3 text-xs text-rose-200">
              {failed ? '配乐加载失败，请重新开启配乐' : '已全局静音，点顶部扬声器恢复'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
