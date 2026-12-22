/**
 * Lightweight procedural Web Audio synthesizer for Nordic wind,
 * dynamic speed-reactive ski carving, holiday chimes, and game SFX.
 * Requires zero external MP3 downloads and unlocks gracefully on first interaction.
 */
class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private skiGain: GainNode | null = null;
  private skiFilter: BiquadFilterNode | null = null;
  private muted = false;
  private ambientActive = true;
  private initialized = false;

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.45;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Shared white-noise buffer for wind & snow carving
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // 1. Soft Nordic alpine wind bed
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.6;
      const windGain = ctx.createGain();
      windGain.gain.value = this.ambientActive ? 0.04 : 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // 2. Dynamic ski-on-powder scrape sound
      const skiSrc = ctx.createBufferSource();
      skiSrc.buffer = noiseBuffer;
      skiSrc.loop = true;
      const skiFilter = ctx.createBiquadFilter();
      skiFilter.type = 'bandpass';
      skiFilter.frequency.value = 1100;
      skiFilter.Q.value = 0.9;
      const skiGain = ctx.createGain();
      skiGain.gain.value = 0;
      skiSrc.connect(skiFilter);
      skiFilter.connect(skiGain);
      skiGain.connect(master);
      skiSrc.start();
      this.skiFilter = skiFilter;
      this.skiGain = skiGain;

      this.initialized = true;
    } catch {
      // Audio unavailable
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.08);
    }
  }

  public setShowcaseAmbient(active: boolean) {
    this.ambientActive = active;
    if (!this.initialized || !this.ctx || !this.windGain || !this.skiGain) return;
    const now = this.ctx.currentTime;
    this.skiGain.gain.setTargetAtTime(0, now, 0.12);
    this.windGain.gain.setTargetAtTime(active ? 0.04 : 0, now, active ? 0.28 : 0.16);
  }

  public updateSkiLoop(active: boolean, speedMs: number, carving: number, airborne: boolean) {
    if (!this.initialized || !this.ctx || !this.skiGain || !this.skiFilter || !this.windGain || !this.windFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active) {
      this.skiGain.gain.setTargetAtTime(0, now, 0.12);
      this.windGain.gain.setTargetAtTime(0.035, now, 0.25);
      this.windFilter.frequency.setTargetAtTime(320, now, 0.25);
      return;
    }

    const speedNorm = Math.min(1, Math.max(0, (speedMs - 10) / 38));
    // Wind rushes past faster at higher speeds
    this.windGain.gain.setTargetAtTime(0.04 + speedNorm * 0.14, now, 0.1);
    this.windFilter.frequency.setTargetAtTime(340 + speedNorm * 720, now, 0.1);

    // Powder carving hiss cuts out cleanly while airborne
    const targetSkiGain = airborne ? 0 : 0.03 + speedNorm * 0.08 + carving * 0.14;
    this.skiGain.gain.setTargetAtTime(targetSkiGain, now, 0.05);
    this.skiFilter.frequency.setTargetAtTime(850 + speedNorm * 950 + carving * 1100, now, 0.06);
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'sine', volume = 0.18, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick() {
    this.playTone(540, 0.08, 'triangle', 0.12);
  }

  public playChime() {
    // Twinkling Christmas bell triad
    this.playTone(880, 0.35, 'sine', 0.14, 0);
    this.playTone(1108.7, 0.38, 'sine', 0.12, 0.06);
    this.playTone(1318.5, 0.45, 'sine', 0.14, 0.12);
  }

  public playCollect() {
    this.playTone(784, 0.18, 'sine', 0.16, 0);
    this.playTone(1174.6, 0.25, 'triangle', 0.16, 0.05);
  }

  public playGate() {
    this.playTone(587.3, 0.16, 'triangle', 0.15, 0);
    this.playTone(880, 0.22, 'sine', 0.16, 0.04);
  }

  public playCheckpoint() {
    // Festive celebratory 4-note Christmas arpeggio!
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => this.playTone(n, 0.42, 'triangle', 0.18, idx * 0.075));
  }

  public playJump() {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.18);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playHit() {
    this.playTone(130, 0.26, 'sawtooth', 0.22, 0);
    this.playTone(85, 0.32, 'triangle', 0.25, 0.04);
  }

  public playLandingPowder() {
    // Deep, crisp snow-crunch cushion on big cliff landings
    this.playTone(145, 0.16, 'sine', 0.22, 0);
    this.playTone(95, 0.2, 'triangle', 0.18, 0.03);
  }

  public playBushRustle() {
    // Playful upbeat rustle chime when blasting straight through trailside shrubs!
    this.playTone(460, 0.11, 'triangle', 0.12, 0);
    this.playTone(620, 0.12, 'sine', 0.1, 0.04);
  }
}

export const soundManager = new SoundManager();
