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
    accelBoost = 0,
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

    const speedNorm = Math.min(1.2, speedMs / 26);
    const targetWindGain = 0.025 + speedNorm * 0.115 + accelBoost * 0.055 + (isAirborne ? 0.04 : 0);
    const targetWindFreq = 250 + speedNorm * 620 + accelBoost * 340 + (isAirborne ? 160 : 0);

    this.windGain.gain.setTargetAtTime(targetWindGain, now, 0.1);
    this.windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.1);

    const edgeFactor = isAirborne
      ? 0
      : Math.min(1, (carveAmount * 0.85 + (isBraking ? 0.95 : 0.16 + accelBoost * 0.18)) * speedNorm);
    this.carveGain.gain.setTargetAtTime(edgeFactor * 0.15, now, 0.08);
    this.carveFilter.frequency.setTargetAtTime(
      isBraking ? 2250 : 1400 + carveAmount * 900 + accelBoost * 450,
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

  playRampLaunch(isBig = false) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isBig ? 220 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(isBig ? 740 : 610, now + 0.24);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isBig ? 0.12 : 0.09, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.32);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  playGiftPickup(isSpecial = false) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = isSpecial ? [783.99, 1046.5, 1318.51, 1567.98] : [880.0, 1318.51];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = isSpecial ? 'triangle' : 'sine';
      const t0 = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(isSpecial ? 0.085 : 0.07, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (isSpecial ? 0.42 : 0.28));
      osc.connect(g);
      g.connect(this.ctx!.destination);
      osc.start(t0);
      osc.stop(t0 + 0.45);
    });
  }

  playCollision() {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'sawtooth';
    thud.frequency.setValueAtTime(135, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    tg.gain.setValueAtTime(0.14, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    thud.connect(tg);
    tg.connect(this.ctx.destination);
    thud.start(now);
    thud.stop(now + 0.26);

    const warn = this.ctx.createOscillator();
    const wg = this.ctx.createGain();
    warn.type = 'triangle';
    warn.frequency.setValueAtTime(340, now + 0.03);
    warn.frequency.exponentialRampToValueAtTime(190, now + 0.22);
    wg.gain.setValueAtTime(0.075, now + 0.03);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    warn.connect(wg);
    wg.connect(this.ctx.destination);
    warn.start(now + 0.03);
    warn.stop(now + 0.25);
  }

  playShieldBlock() {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [659.25, 987.77, 1318.51];
    freqs.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      const t0 = now + i * 0.04;
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.08, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
      osc.connect(g);
      g.connect(this.ctx!.destination);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  /** Joyful Christmas bell fanfare + soft firework pop shimmer when crossing the finish line. */
  playFinishCelebration(enabled = true) {
    if (!enabled || !this.initialized || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Festive ascending Christmas bell motif (G4 -> C5 -> E5 -> G5 -> B5 -> C6 -> E6)
    const melody = [
      { f: 392.0, t: 0.0, d: 0.65, amp: 0.065 },
      { f: 523.25, t: 0.09, d: 0.7, amp: 0.075 },
      { f: 659.25, t: 0.18, d: 0.75, amp: 0.08 },
      { f: 783.99, t: 0.28, d: 0.85, amp: 0.085 },
      { f: 1046.5, t: 0.4, d: 1.15, amp: 0.09 },
      { f: 1318.51, t: 0.54, d: 1.25, amp: 0.075 },
      { f: 1567.98, t: 0.7, d: 1.4, amp: 0.06 },
    ];

    melody.forEach((note) => {
      const t0 = now + note.t;
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      harmonic.type = 'triangle';
      osc.frequency.setValueAtTime(note.f, t0);
      harmonic.frequency.setValueAtTime(note.f * 2, t0);

      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(0.24, t0);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(note.amp, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + note.d);

      osc.connect(g);
      harmonic.connect(hGain);
      hGain.connect(g);
      g.connect(ctx.destination);

      osc.start(t0);
      harmonic.start(t0);
      osc.stop(t0 + note.d + 0.05);
      harmonic.stop(t0 + note.d + 0.05);
    });

    // Two soft distant firework burst pops
    [0.06, 0.44].forEach((offset) => {
      const t0 = now + offset;
      const len = Math.floor(ctx.sampleRate * 0.45);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 2.6);
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(920, t0);
      bp.frequency.exponentialRampToValueAtTime(240, t0 + 0.42);
      bp.Q.value = 0.85;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.44);

      src.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      src.start(t0);
    });
  }
}

export const alpineAudio = new AlpineAudioEngine();
