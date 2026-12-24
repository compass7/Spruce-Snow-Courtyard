import type { LightingPreset } from '../types';
import sunset from '../assets/music/01-golden-hour.mp3';
import bluebird from '../assets/music/02-bluebird.mp3';
import night from '../assets/music/03-night-lights.mp3';

export const SKI_TRACKS = {
  alpenglow: { title: '追着晚霞', url: sunset },
  summit: { title: '借风起跳', url: bluebird },
  aurora: { title: '灯火弯道', url: night },
} satisfies Record<LightingPreset, { title: string; url: string }>;

// Keep just the current scene decoded. A separate gain keeps the music slider
// independent of the wind, carving and pickup sounds, including on mobile.
export class SkiMusic {
  private buffer?: AudioBuffer;
  private loading?: AbortController;
  private playing?: { source: AudioBufferSourceNode; gain: GainNode; startedAt: number };
  private offset = 0;
  private level = 0;

  constructor(private readonly url: string) {}

  setLevel(ctx: AudioContext, level: number, onError: () => void) {
    this.level = level;
    if (!level) {
      this.pause();
    } else if (this.playing) {
      this.playing.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.025);
    } else if (this.buffer) {
      this.start(ctx, this.buffer);
    } else if (!this.loading) {
      this.load(ctx, onError);
    }
  }

  private async load(ctx: AudioContext, onError: () => void) {
    const request = new AbortController();
    this.loading = request;
    try {
      const response = await fetch(this.url, { signal: request.signal });
      if (!response.ok) throw new Error('Music request failed');
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      // Decoding itself can't be cancelled when the player switches scenes.
      if (request.signal.aborted) return;
      this.buffer = buffer;
      if (this.level > 0) this.start(ctx, buffer);
    } catch {
      if (!request.signal.aborted) onError();
    } finally {
      if (this.loading === request) this.loading = undefined;
    }
  }

  private start(ctx: AudioContext, buffer: AudioBuffer) {
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain).connect(ctx.destination);
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.setTargetAtTime(this.level, now, 0.065);
    source.start(now, this.offset);
    this.playing = { source, gain, startedAt: now - this.offset };
  }

  private pause() {
    if (!this.playing) return;
    const { source, gain, startedAt } = this.playing;
    const now = source.context.currentTime;
    this.offset = (now - startedAt) % source.buffer!.duration;
    gain.gain.setTargetAtTime(0, now, 0.015);
    source.stop(now + 0.09);
    this.playing = undefined;
  }

  dispose() {
    this.loading?.abort();
    this.loading = undefined;
    this.pause();
    this.buffer = undefined;
    this.offset = 0;
  }
}
