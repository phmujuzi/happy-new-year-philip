/**
 * Procedural Web Audio API sound synthesizer for the New Year 2027 animation.
 * Includes a light celebratory music loop with ducking, balloon squeaks, footsteps,
 * pop, air hiss, pumps, chimes, and layered fireworks.
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicRunning = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.88, this.ctx.currentTime, 0.025);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.88;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.22;
      this.musicGain.connect(this.masterGain);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.5);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    try {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      g.gain.value = 0.0001;
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(this.ctx.currentTime);
      osc.stop(this.ctx.currentTime + 0.02);
    } catch {
      // ignore
    }
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private ready(): boolean {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return false;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return true;
  }

  /**
   * Light celebratory chord-arpeggio loop (bright Cmaj9 -> Am9 -> Fmaj9 -> G6 feel).
   */
  public startCelebrationLoop(level = 0.22): void {
    if (!this.ctx || !this.musicGain) return;
    this.setMusicLevel(level, 0.25);
    if (this.musicRunning) return;
    this.musicRunning = true;
    this.musicStep = 0;

    // Bright upbeat arpeggio pattern (Hz)
    const chords = [
      [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
      [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
      [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
      [196.0, 246.94, 293.66, 329.63, 392.0],  // G6
    ];

    const playStep = () => {
      if (!this.musicRunning || !this.ctx || !this.musicGain || this.muted) return;
      if (this.ctx.state === 'suspended') return;

      const now = this.ctx.currentTime;
      const bar = Math.floor(this.musicStep / 8) % chords.length;
      const stepInBar = this.musicStep % 8;
      const chord = chords[bar];

      // Warm electric-chime arpeggio pluck
      const noteFreq = chord[stepInBar % chord.length] * (stepInBar >= 5 ? 2 : 1);
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(noteFreq, now);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1650, now);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.45);

      // Soft warm bass root on beat 1 and 5
      if (stepInBar === 0 || stepInBar === 4) {
        const bass = this.ctx.createOscillator();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(chord[0] * 0.5, now);

        const bg = this.ctx.createGain();
        bg.gain.setValueAtTime(0.001, now);
        bg.gain.linearRampToValueAtTime(stepInBar === 0 ? 0.24 : 0.14, now + 0.03);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

        bass.connect(bg);
        bg.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 0.66);
      }

      // Delicate shaker tick on off-beats
      if (stepInBar % 2 === 1 && this.noiseBuffer) {
        const s = this.ctx.createBufferSource();
        s.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(5200, now);
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.045, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        s.connect(hp);
        hp.connect(sg);
        sg.connect(this.musicGain);
        s.start(now);
        s.stop(now + 0.045);
      }

      this.musicStep++;
    };

    playStep();
    this.musicTimer = window.setInterval(playStep, 265); // ~113 BPM 8th-note sparkle
  }

  /** Smoothly duck or swell the background celebratory loop */
  public setMusicLevel(level: number, rampSec = 0.22): void {
    if (!this.ctx || !this.musicGain) return;
    this.musicGain.gain.setTargetAtTime(level, this.ctx.currentTime, Math.max(0.02, rampSec / 3));
  }

  public stopCelebrationLoop(): void {
    this.musicRunning = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  /** Playful foil balloon rub/squeak when tapping any digit */
  public playBalloonSqueak(pitchOffset = 0): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const base = 680 + pitchOffset * 90;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.065);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.14);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(base * 1.4, now);
    bp.Q.value = 3.2;

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playWhoosh(pitch = 1): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320 * pitch, now);
    filter.frequency.exponentialRampToValueAtTime(980 * pitch, now + 0.09);
    filter.frequency.exponentialRampToValueAtTime(260 * pitch, now + 0.22);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain!);
    src.start(now);
    src.stop(now + 0.25);
  }

  public playFootstep(stepIndex: number): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const pitchVar = stepIndex % 2 === 0 ? 1.0 : 1.14;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 * pitchVar, now);
    osc.frequency.exponentialRampToValueAtTime(48 * pitchVar, now + 0.065);

    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.24, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(thumpGain);
    thumpGain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.08);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650 * pitchVar, now);
    filter.Q.value = 1.8;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.09, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain!);
    noise.start(now);
    noise.stop(now + 0.06);
  }

  public playAnticipation(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.36);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  public playPop(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(420, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(1.0, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(this.masterGain!);
    noise.start(now);
    noise.stop(now + 0.2);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.19);

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.82, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(oGain);
    oGain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.24);

    const snap = ctx.createOscillator();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(1040, now);
    snap.frequency.exponentialRampToValueAtTime(160, now + 0.048);

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.42, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    snap.connect(sGain);
    sGain.connect(this.masterGain!);
    snap.start(now);
    snap.stop(now + 0.065);
  }

  public playAirHiss(duration = 0.78): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2800, now);
    filter.frequency.exponentialRampToValueAtTime(1400, now + duration * 0.55);
    filter.frequency.exponentialRampToValueAtTime(620, now + duration);
    filter.Q.setValueAtTime(3.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain!);
    noise.start(now);
    noise.stop(now + duration + 0.05);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(1180, now + duration * 0.6);
    osc.frequency.exponentialRampToValueAtTime(320, now + duration);

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 34;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 75;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const oFilter = ctx.createBiquadFilter();
    oFilter.type = 'bandpass';
    oFilter.frequency.value = 950;
    oFilter.Q.value = 2.0;

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.001, now + 0.04);
    oGain.gain.linearRampToValueAtTime(0.08, now + 0.14);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(oFilter);
    oFilter.connect(oGain);
    oGain.connect(this.masterGain!);
    lfo.start(now + 0.04);
    osc.start(now + 0.04);
    lfo.stop(now + duration + 0.04);
    osc.stop(now + duration + 0.04);
  }

  public playPump(pumpNumber: 1 | 2 | 3): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const pitchBoost = 1 + (pumpNumber - 1) * 0.16;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420 * pitchBoost, now);
    bp.frequency.exponentialRampToValueAtTime(1680 * pitchBoost, now + 0.22);
    bp.frequency.exponentialRampToValueAtTime(750 * pitchBoost, now + 0.38);
    bp.Q.value = 1.9;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.36, now + 0.08);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain!);
    noise.start(now);
    noise.stop(now + 0.42);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 * pitchBoost, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(340 * pitchBoost, now + 0.24);
    osc.frequency.exponentialRampToValueAtTime(280 * pitchBoost, now + 0.34);

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.001, now + 0.04);
    oGain.gain.linearRampToValueAtTime(0.20, now + 0.12);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(oGain);
    oGain.connect(this.masterGain!);
    osc.start(now + 0.04);
    osc.stop(now + 0.38);
  }

  public playLockChime(): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.045;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.65);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.68);
    });
  }

  public playJump(high = false): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(high ? 210 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(high ? 520 : 440, now + 0.16);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playFirework(scale = 1): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const whistle = ctx.createOscillator();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(520 + Math.random() * 180, now);
    whistle.frequency.exponentialRampToValueAtTime(1450 + Math.random() * 350, now + 0.18);

    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(0.04, now + 0.05);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    whistle.connect(wGain);
    wGain.connect(this.masterGain!);
    whistle.start(now);
    whistle.stop(now + 0.21);

    const boomTime = now + 0.17;
    const boomOsc = ctx.createOscillator();
    boomOsc.type = 'sine';
    boomOsc.frequency.setValueAtTime(140 * scale, boomTime);
    boomOsc.frequency.exponentialRampToValueAtTime(34, boomTime + 0.34);

    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.42 * Math.min(1, scale), boomTime);
    bGain.gain.exponentialRampToValueAtTime(0.001, boomTime + 0.38);

    boomOsc.connect(bGain);
    bGain.connect(this.masterGain!);
    boomOsc.start(boomTime);
    boomOsc.stop(boomTime + 0.4);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, boomTime);
    lp.frequency.exponentialRampToValueAtTime(380, boomTime + 0.52);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28 * Math.min(1, scale), boomTime);
    nGain.gain.exponentialRampToValueAtTime(0.001, boomTime + 0.55);

    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.masterGain!);
    noise.start(boomTime);
    noise.stop(boomTime + 0.58);

    for (let i = 0; i < 6; i++) {
      const cTime = boomTime + 0.08 + Math.random() * 0.48;
      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2800 + Math.random() * 2500, cTime);

      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.11, cTime);
      cGain.gain.exponentialRampToValueAtTime(0.001, cTime + 0.035);

      crack.connect(hp);
      hp.connect(cGain);
      cGain.connect(this.masterGain!);
      crack.start(cTime);
      crack.stop(cTime + 0.04);
    }
  }
}

export const sound = new SoundEngine();
