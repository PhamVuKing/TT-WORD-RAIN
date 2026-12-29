import type { AudioSettings } from '../types/game';

export type MusicState = 'menu' | 'normal' | 'boss' | 'freeze' | 'paused';

// D minor cyberpunk synthwave scale frequencies (Hz)
const BASS_NORMAL = [73.42, 73.42, 87.31, 73.42, 58.27, 58.27, 65.41, 65.41]; // D2 F2 Bb1 C2
const BASS_BOSS = [73.42, 73.42, 73.42, 82.41, 87.31, 73.42, 58.27, 65.41]; // tense driving line
const ARP_NORMAL = [293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 329.63, 261.63]; // Dm7/C
const ARP_BOSS = [293.66, 440.0, 311.13, 466.16, 293.66, 523.25, 440.0, 349.23]; // Phrygian edge

export class CyberAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: AudioSettings;
  private musicState: MusicState = 'menu';
  private schedulerId: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;

  constructor(initialSettings: AudioSettings) {
    this.settings = { ...initialSettings };
  }

  getSettings(): AudioSettings {
    return { ...this.settings };
  }

  unlock(): void {
    if (typeof window === 'undefined') return;

    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;

      try {
        this.ctx = new AudioCtor();
        this.masterGain = this.ctx.createGain();
        this.bgmFilter = this.ctx.createBiquadFilter();
        this.bgmGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.bgmFilter.type = 'lowpass';
        this.bgmFilter.frequency.value = 1800;
        this.bgmFilter.Q.value = 1.1;

        this.bgmGain.connect(this.bgmFilter);
        this.bgmFilter.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
        this.applyGainTargets();
        this.startScheduler();
      } catch {
        this.ctx = null;
        return;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  setSettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    this.applyGainTargets();
  }

  toggleMasterMute(): AudioSettings {
    this.settings.masterMuted = !this.settings.masterMuted;
    this.applyGainTargets();
    return this.getSettings();
  }

  toggleBgmMute(): AudioSettings {
    this.settings.bgmMuted = !this.settings.bgmMuted;
    this.applyGainTargets();
    return this.getSettings();
  }

  toggleSfxMute(): AudioSettings {
    this.settings.sfxMuted = !this.settings.sfxMuted;
    this.applyGainTargets();
    return this.getSettings();
  }

  setMusicState(state: MusicState): void {
    this.musicState = state;
    this.applyFilterState();
  }

  private applyGainTargets(): void {
    if (!this.ctx || !this.masterGain || !this.bgmGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.masterMuted ? 0 : 0.82, now, 0.02);
    this.bgmGain.gain.setTargetAtTime(this.settings.bgmMuted ? 0 : 0.24, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxMuted ? 0 : 0.65, now, 0.02);
    this.applyFilterState();
  }

  private applyFilterState(): void {
    if (!this.ctx || !this.bgmFilter || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    if (this.musicState === 'freeze' || this.musicState === 'paused') {
      this.bgmFilter.frequency.setTargetAtTime(460, now, 0.14);
      this.bgmFilter.Q.setTargetAtTime(2.6, now, 0.14);
    } else if (this.musicState === 'boss') {
      this.bgmFilter.frequency.setTargetAtTime(3400, now, 0.12);
      this.bgmFilter.Q.setTargetAtTime(1.8, now, 0.12);
    } else if (this.musicState === 'normal') {
      this.bgmFilter.frequency.setTargetAtTime(2000, now, 0.12);
      this.bgmFilter.Q.setTargetAtTime(1.1, now, 0.12);
    } else {
      // menu ambient
      this.bgmFilter.frequency.setTargetAtTime(1100, now, 0.2);
      this.bgmFilter.Q.setTargetAtTime(1.0, now, 0.2);
    }
  }

  private startScheduler(): void {
    if (this.schedulerId !== null || !this.ctx) return;
    this.nextStepTime = this.ctx.currentTime + 0.08;
    this.schedulerId = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (this.settings.masterMuted || this.settings.bgmMuted) {
        this.nextStepTime = this.ctx.currentTime + 0.1;
        return;
      }

      const lookAhead = 0.14;
      while (this.nextStepTime < this.ctx.currentTime + lookAhead) {
        this.scheduleStep(this.stepIndex, this.nextStepTime);
        const bpm =
          this.musicState === 'boss'
            ? 136
            : this.musicState === 'normal'
              ? 118
              : this.musicState === 'freeze'
                ? 98
                : 96;
        const stepDuration = 60 / bpm / 2; // 8th notes
        this.nextStepTime += stepDuration;
        this.stepIndex = (this.stepIndex + 1) % 32;
      }
    }, 35);
  }

  private scheduleStep(step: number, time: number): void {
    if (!this.ctx || !this.bgmGain) return;
    if (this.musicState === 'paused') return;

    const barStep = step % 8;
    const isBoss = this.musicState === 'boss';
    const isMenu = this.musicState === 'menu';

    // Driving synthwave bass
    if (!isMenu || barStep % 2 === 0) {
      const bassNotes = isBoss ? BASS_BOSS : BASS_NORMAL;
      const freq = bassNotes[Math.floor(step / 4) % bassNotes.length];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isBoss ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq * (barStep % 2 === 1 && !isMenu ? 2 : 1), time);
      gain.gain.setValueAtTime(isMenu ? 0.12 : 0.22, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      osc.connect(gain);
      gain.connect(this.bgmGain);
      osc.start(time);
      osc.stop(time + 0.24);
    }

    // Crisp cyberpunk arpeggio
    const arpNotes = isBoss ? ARP_BOSS : ARP_NORMAL;
    const arpFreq = arpNotes[step % arpNotes.length];
    const arpOsc = this.ctx.createOscillator();
    const arpGain = this.ctx.createGain();
    arpOsc.type = isBoss ? 'square' : 'sawtooth';
    arpOsc.frequency.setValueAtTime(arpFreq, time);
    arpGain.gain.setValueAtTime(isMenu ? 0.04 : 0.075, time);
    arpGain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
    arpOsc.connect(arpGain);
    arpGain.connect(this.bgmGain);
    arpOsc.start(time);
    arpOsc.stop(time + 0.18);

    // Kick on quarter beats
    if (!isMenu && barStep % 2 === 0) {
      const kickOsc = this.ctx.createOscillator();
      const kickGain = this.ctx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(145, time);
      kickOsc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
      kickGain.gain.setValueAtTime(isBoss ? 0.42 : 0.32, time);
      kickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
      kickOsc.connect(kickGain);
      kickGain.connect(this.bgmGain);
      kickOsc.start(time);
      kickOsc.stop(time + 0.15);
    }

    // Snare on backbeats
    if (!isMenu && (barStep === 2 || barStep === 6) && this.noiseBuffer) {
      this.playNoiseBurst(this.bgmGain, time, 0.11, 1600, isBoss ? 0.19 : 0.12);
    }

    // Hi-hat tick
    if (!isMenu && barStep % 2 === 1 && this.noiseBuffer) {
      this.playNoiseBurst(this.bgmGain, time, 0.035, 6500, isBoss ? 0.07 : 0.045);
    }
  }

  // ============== ZERO-LATENCY SFX ==============

  playKeyHit(combo: number): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const pitchBoost = Math.min(260, combo * 5);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620 + pitchBoost, now);
    osc.frequency.exponentialRampToValueAtTime(1180 + pitchBoost * 0.6, now + 0.055);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playMistype(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(115, now + 0.11);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playUnlock(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.07);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playWordComplete(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.025;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.13);
    });
    if (this.noiseBuffer) {
      this.playNoiseBurst(this.sfxGain!, now, 0.09, 2400, 0.12);
    }
  }

  playFreeze(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const freqs = [1567.98, 1318.51, 1046.5, 880];
    freqs.forEach((freq, i) => {
      const t = now + i * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, t + 0.25);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  playEmp(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    // Deep sub sweep boom
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.55);
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start(now);
    osc.stop(now + 0.62);

    // Electric discharge crackle
    if (this.noiseBuffer) {
      this.playNoiseBurst(this.sfxGain!, now, 0.32, 3200, 0.28);
    }
  }

  playHeal(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const chord = [440, 554.37, 659.25, 880];
    chord.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  playBossWarning(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.55;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.linearRampToValueAtTime(440, t + 0.24);
      osc.frequency.linearRampToValueAtTime(195, t + 0.48);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.52);
    }
  }

  playBossHit(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.22);
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start(now);
    osc.stop(now + 0.26);
    if (this.noiseBuffer) {
      this.playNoiseBurst(this.sfxGain!, now, 0.16, 1200, 0.22);
    }
  }

  playBossDefeat(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    // Explosive drop
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sawtooth';
    boom.frequency.setValueAtTime(160, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.65);
    boomGain.gain.setValueAtTime(0.36, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    boom.connect(boomGain);
    boomGain.connect(this.sfxGain!);
    boom.start(now);
    boom.stop(now + 0.72);

    if (this.noiseBuffer) {
      this.playNoiseBurst(this.sfxGain!, now, 0.45, 1800, 0.26);
    }

    // Victory fanfare
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((f, i) => {
      const t = now + 0.22 + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  playDamage(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.24);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  playGameOver(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const notes = [329.63, 293.66, 261.63, 196.0];
    notes.forEach((f, i) => {
      const t = now + i * 0.16;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.88, t + 0.22);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  playNewHighScore(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((f, i) => {
      const t = now + i * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.42);
    });
  }

  dispose(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private canPlaySfx(): boolean {
    return Boolean(
      this.ctx &&
        this.sfxGain &&
        this.ctx.state === 'running' &&
        !this.settings.masterMuted &&
        !this.settings.sfxMuted,
    );
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private playNoiseBurst(
    destination: AudioNode,
    time: number,
    duration: number,
    filterFreq: number,
    volume: number,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    source.start(time);
    source.stop(time + duration + 0.02);
  }
}
