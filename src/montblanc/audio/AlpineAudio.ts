/**
 * Procedural Web Audio Healing Sunset Snowboard Soundscape:
 * - Soft rushing mountain sunset wind responding to board speed & airtime
 * - Silky snowboard powder carving & sideways braking hiss
 * - Gentle healing ambient synth-pad chord progression ("一首歌的时间"!)
 * - Crisp crystalline overtake, mist-crossing, jump & milestone chimes
 */
class AlpineAudioEngine {
  private ctx: AudioContext | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private carveGain: GainNode | null = null;
  private carveFilter: BiquadFilterNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private chordStep = 0;
  private initialized = false;
  private musicPlaying = false;

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.04 * white) / 1.04;
        lastOut = data[i];
        data[i] *= 2.6;
      }

      // Wind rush channel
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 300;
      windFilter.Q.value = 1.5;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.0;

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ctx.destination);
      windSrc.start();

      // Silky snowboard carving edge hiss
      const carveBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const cData = carveBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        cData[i] = (Math.random() * 2 - 1) * 0.6;
      }
      const carveSrc = ctx.createBufferSource();
      carveSrc.buffer = carveBuffer;
      carveSrc.loop = true;

      const carveFilter = ctx.createBiquadFilter();
      carveFilter.type = 'bandpass';
      carveFilter.frequency.value = 1650;
      carveFilter.Q.value = 0.85;

      const carveGain = ctx.createGain();
      carveGain.gain.value = 0.0;

      carveSrc.connect(carveFilter);
      carveFilter.connect(carveGain);
      carveGain.connect(ctx.destination);
      carveSrc.start();

      // Master bus for healing lo-fi sunset ambient chords
      const musicGain = ctx.createGain();
      musicGain.gain.value = 0.0;
      musicGain.connect(ctx.destination);

      this.windFilter = windFilter;
      this.windGain = windGain;
      this.carveFilter = carveFilter;
      this.carveGain = carveGain;
      this.musicGain = musicGain;
      this.initialized = true;
    } catch {
      // AudioContext unavailable
    }
  }

  private scheduleHealingChord() {
    if (!this.ctx || !this.musicGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Warm healing sunset maj9 chord progression (Fmaj9 -> G6 -> Em7 -> Am9)
    const chords = [
      [174.61, 220.0, 261.63, 329.63, 392.0],
      [196.0, 246.94, 293.66, 329.63, 440.0],
      [164.81, 196.0, 246.94, 293.66, 392.0],
      [220.0, 261.63, 329.63, 392.0, 493.88],
    ];
    const notes = chords[this.chordStep % chords.length];
    this.chordStep++;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, now);

      const peak = idx === 0 ? 0.09 : 0.042;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.85);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.7);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain!);
      osc.start(now + idx * 0.06);
      osc.stop(now + 3.85);
    });
  }

  private setMusicRunning(shouldRun: boolean) {
    if (shouldRun === this.musicPlaying) return;
    this.musicPlaying = shouldRun;
    if (shouldRun) {
      this.scheduleHealingChord();
      this.musicTimer = window.setInterval(() => this.scheduleHealingChord(), 3400);
    } else if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  update(
    speedMs: number,
    carveAmount: number,
    isAirborne: boolean,
    isBraking: boolean,
    enabled: boolean,
    musicEnabled = false,
  ) {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.windGain ||
      !this.windFilter ||
      !this.carveGain ||
      !this.carveFilter ||
      !this.musicGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    if (!enabled) {
      this.windGain.gain.setTargetAtTime(0, now, 0.12);
      this.carveGain.gain.setTargetAtTime(0, now, 0.12);
      this.musicGain.gain.setTargetAtTime(0, now, 0.2);
      this.setMusicRunning(false);
      return;
    }

    const speedNorm = Math.min(1, speedMs / 28);
    const targetWindGain = 0.025 + speedNorm * 0.12 + (isAirborne ? 0.04 : 0);
    const targetWindFreq = 250 + speedNorm * 620 + (isAirborne ? 160 : 0);

    this.windGain.gain.setTargetAtTime(targetWindGain, now, 0.1);
    this.windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.1);

    const edgeFactor = isAirborne
      ? 0
      : Math.min(1, (carveAmount * 0.85 + (isBraking ? 0.95 : 0.16)) * speedNorm);
    this.carveGain.gain.setTargetAtTime(edgeFactor * 0.15, now, 0.08);
    this.carveFilter.frequency.setTargetAtTime(
      isBraking ? 2250 : 1400 + carveAmount * 900,
      now,
      0.08,
    );

    const playMusic = enabled && musicEnabled && speedMs > 1.0;
    this.musicGain.gain.setTargetAtTime(playMusic ? 0.55 : 0.0, now, 0.35);
    this.setMusicRunning(playMusic);
  }

  playJump() {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playLanding(impact = 0.6) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    g.gain.setValueAtTime(Math.min(0.16, 0.06 + impact * 0.09), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playLandmarkChime() {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [587.33, 880.0, 1174.66];
    freqs.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      g.gain.setValueAtTime(0.0001, now + i * 0.08);
      g.gain.linearRampToValueAtTime(0.075, now + i * 0.08 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.55);
      osc.connect(g);
      g.connect(this.ctx!.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.6);
    });
  }
}

export const alpineAudio = new AlpineAudioEngine();
