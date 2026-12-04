import type { SettingsState, WeatherId } from '../engine/types';

// D Major Pentatonic / Lydian cozy frequencies (Hz)
const COZY_SCALE_HZ = [
  293.66, // D4
  329.63, // E4
  369.99, // F#4
  440.0,  // A4
  493.88, // B4
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  880.0,  // A5
];

export class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  private initialized = false;
  private suspendedByBg = false;
  private musicTimerId: number | null = null;
  private weather: WeatherId = 'misty_rain';
  private feverLevel = 0;
  private settings: SettingsState = {
    musicVolume: 0.55,
    ambienceVolume: 0.7,
    sfxVolume: 0.75,
    hapticsEnabled: true,
    reducedMotion: false,
    buyMode: 1,
  };

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended' && !this.suspendedByBg) {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.85;
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.settings.musicVolume;
    this.musicGain.connect(this.masterGain);

    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = this.settings.ambienceVolume;
    this.ambienceGain.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.settings.sfxVolume;
    this.sfxGain.connect(this.masterGain);

    this.startRainAmbience();
    this.scheduleNextMelodyNote();
    this.initialized = true;
  }

  public updateSettings(next: SettingsState): void {
    this.settings = next;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.musicGain?.gain.setTargetAtTime(next.musicVolume * 0.42, now, 0.12);
    this.ambienceGain?.gain.setTargetAtTime(next.ambienceVolume * 0.35, now, 0.15);
    this.sfxGain?.gain.setTargetAtTime(next.sfxVolume * 0.55, now, 0.08);
  }

  public setWorldMood(weather: WeatherId, feverLevel: number): void {
    this.weather = weather;
    this.feverLevel = feverLevel;
    if (!this.ctx || !this.rainGain || !this.rainFilter) return;
    const now = this.ctx.currentTime;
    const rainAmt =
      weather === 'misty_rain'
        ? 0.24
        : weather === 'crescent_glow'
        ? 0.09
        : 0.05;
    const freq =
      weather === 'misty_rain' ? 1150 : weather === 'firefly_thaw' ? 650 : 880;
    this.rainGain.gain.setTargetAtTime(rainAmt, now, 0.6);
    this.rainFilter.frequency.setTargetAtTime(freq, now, 0.6);
  }

  public setBackgroundPaused(paused: boolean): void {
    this.suspendedByBg = paused;
    if (!this.ctx) return;
    if (paused && this.ctx.state === 'running') {
      void this.ctx.suspend();
    } else if (!paused && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private startRainAmbience(): void {
    if (!this.ctx || !this.ambienceGain) return;
    // Generate seamless 3-second soft pink noise buffer for soothing rain & wind
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.035;
      b6 = white * 0.115926;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = 'lowpass';
    this.rainFilter.frequency.value = 1100;
    this.rainFilter.Q.value = 0.6;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.2;

    src.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.ambienceGain);
    src.start();
  }

  private scheduleNextMelodyNote(): void {
    const baseInterval = this.feverLevel > 0 ? 1550 : 2650;
    const jitter = Math.random() * 1400;
    this.musicTimerId = window.setTimeout(() => {
      if (
        this.ctx &&
        this.ctx.state === 'running' &&
        this.musicGain &&
        this.settings.musicVolume > 0.01
      ) {
        this.playKalimbaNote();
      }
      this.scheduleNextMelodyNote();
    }, baseInterval + jitter);
  }

  private playKalimbaNote(): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const maxIdx = this.feverLevel >= 3 ? COZY_SCALE_HZ.length : 7;
    const baseOffset = this.weather === 'starfall_night' ? 2 : 0;
    const idx = Math.min(
      COZY_SCALE_HZ.length - 1,
      baseOffset + Math.floor(Math.random() * Math.max(1, maxIdx - baseOffset))
    );
    const freq = COZY_SCALE_HZ[idx];

    const osc = this.ctx.createOscillator();
    const harmonic = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * 2, now);

    const hGain = this.ctx.createGain();
    hGain.gain.setValueAtTime(0.14, now);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.16, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 2.4);

    osc.connect(env);
    harmonic.connect(hGain);
    hGain.connect(env);
    env.connect(this.musicGain);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 2.5);
    harmonic.stop(now + 2.5);
  }

  public playMoteChime(feverStack: number, isGolden = false): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const idx = Math.min(COZY_SCALE_HZ.length - 1, Math.max(0, feverStack));
    const baseFreq = COZY_SCALE_HZ[idx] * (isGolden ? 1.5 : 1);

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.03, now + 0.18);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(isGolden ? 0.28 : 0.2, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0008, now + (isGolden ? 0.75 : 0.45));

    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  public playUpgradeWood(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(495, now + 0.09);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.18, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playMilestoneSparkle(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.sfxVolume <= 0.01) return;
    const notes = [440, 587.33, 739.99, 880];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = this.ctx.currentTime + i * 0.065;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);
      env.gain.setValueAtTime(0.001, start);
      env.gain.linearRampToValueAtTime(0.17, start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0008, start + 0.65);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  }

  public playCritterChirp(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    [0, 0.1].forEach((offset, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      const f = i === 0 ? 640 : 790;
      osc.frequency.setValueAtTime(f, now + offset);
      osc.frequency.exponentialRampToValueAtTime(f * 1.25, now + offset + 0.08);
      env.gain.setValueAtTime(0.001, now + offset);
      env.gain.linearRampToValueAtTime(0.15, now + offset + 0.012);
      env.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    });
  }

  public playTravelerBell(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    [659.25, 987.77].forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.12);
      env.gain.setValueAtTime(0.001, now + idx * 0.12);
      env.gain.linearRampToValueAtTime(0.2, now + idx * 0.12 + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.12 + 0.9);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.95);
    });
  }

  public playLanternAscension(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.settings.sfxVolume <= 0.01) return;
    const chord = [293.66, 440, 587.33, 739.99, 880, 1174.66];
    chord.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = this.ctx.currentTime + i * 0.09;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.18, t + 0.05);
      env.gain.exponentialRampToValueAtTime(0.0008, t + 1.8);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.9);
    });
  }

  public dispose(): void {
    if (this.musicTimerId !== null) {
      window.clearTimeout(this.musicTimerId);
      this.musicTimerId = null;
    }
    void this.ctx?.close();
    this.ctx = null;
    this.initialized = false;
  }
}

export const audioEngine = new CozyAudioEngine();
