import type { SurfaceType } from '../../model/world/WorldConfig.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';

export class ExplorerAudio {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private lastStepIdx = 0;
  private prevLandImpact = 0;
  private prevDoubleJump = 0;
  private slideStepTimer = 0;
  private prevWaterDepth = 0;
  private swimStrokeIdx = 0;
  private volumeMul = 0.85;
  private enabled = true;

  public setVolume(volume: number, enabled: boolean): void {
    this.volumeMul = volume;
    this.enabled = enabled;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtor = window.AudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.noiseBuf = this.buildNoiseBuffer(this.ctx);
      this.initWindBed(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  public update(snap: WorldSnapshot): void {
    if (!this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (snap.mountKind === 'foot') {
      const inWater = snap.waterDepth > 0.12 && snap.waterKind !== 'none';
      const isMarsh = snap.waterKind === 'marsh';
      if (snap.waterDepth > 0.3 && this.prevWaterDepth <= 0.3) {
        this.playWaterSplash(0.32, 0.92, true, isMarsh);
      }
      this.prevWaterDepth = snap.waterDepth;

      const stepIdx = Math.floor(snap.explorerStridePhase / Math.PI);
      if (snap.explorerGrounded && snap.speed > 0.7 && stepIdx !== this.lastStepIdx) {
        const sprintRatio = Math.min(1, snap.speed / 10);
        if (inWater) this.playWaterSplash(0.18 + sprintRatio * 0.12, stepIdx % 2 === 0 ? 0.95 : 1.08, false, isMarsh);
        else this.playStep(snap.surface, 0.2 + sprintRatio * 0.16, stepIdx % 2 === 0 ? 0.96 : 1.04);
      }
      this.lastStepIdx = stepIdx;

      if (snap.explorerPosture === 'swim') {
        const swimIdx = Math.floor(snap.explorerStridePhase / (Math.PI * 1.1));
        if (swimIdx !== this.swimStrokeIdx && snap.speed > 0.35) {
          this.playWaterSplash(0.16 + Math.min(0.14, snap.speed * 0.025), 0.86, true, isMarsh);
        }
        this.swimStrokeIdx = swimIdx;
      }

      if (snap.explorerLandImpact > 0.2 && this.prevLandImpact <= 0.2) {
        if (inWater) this.playWaterSplash(0.34 + snap.explorerLandImpact * 0.2, 0.78, true, isMarsh);
        else this.playStep(snap.surface, 0.35 + snap.explorerLandImpact * 0.25, 0.78);
      }
      this.prevLandImpact = snap.explorerLandImpact;

      if (snap.explorerDoubleJump > 0.85 && this.prevDoubleJump <= 0.85) {
        this.playStep(snap.surface, 0.22, 1.45);
      }
      this.prevDoubleJump = snap.explorerDoubleJump;

      if (snap.explorerSlide > 0.35 && snap.explorerGrounded && snap.speed > 2.5) {
        this.slideStepTimer += 1;
        if (this.slideStepTimer % 5 === 1) {
          this.playStep(snap.surface, 0.14, 0.65);
        }
      } else {
        this.slideStepTimer = 0;
      }

      if (this.windGain && this.windFilter) {
        const underwater = snap.waterKind !== 'none' && snap.camY < snap.waterSurfaceY;
        const rawWind = underwater
          ? 0.045
          : snap.flying ? Math.min(0.14, 0.02 + snap.speed * 0.0025) : Math.max(0, (snap.speed - 7.5) * 0.006);
        const windLevel = this.enabled ? rawWind * this.volumeMul : 0;
        this.windGain.gain.setTargetAtTime(windLevel, now, 0.08);
        this.windFilter.frequency.setTargetAtTime(underwater ? 145 : 280 + snap.speed * 18, now, 0.1);
      }
    } else if (this.windGain) {
      this.windGain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  private playStep(surface: SurfaceType, rawVol: number, pitchMul: number): void {
    if (!this.ctx || !this.noiseBuf || !this.enabled || this.volumeMul <= 0.01) return;
    const volume = rawVol * this.volumeMul;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = pitchMul * (0.94 + Math.random() * 0.12);

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    let dur = 0.065;

    if (surface === 'grass') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920 * pitchMul, now);
      filter.Q.value = 1.2;
      dur = 0.085;
    } else if (surface === 'sand') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2150 * pitchMul, now);
      filter.Q.value = 0.9;
      dur = 0.1;
    } else if (surface === 'mud') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(640 * pitchMul, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.1);
      filter.Q.value = 2.4;
      dur = 0.115;
    } else {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450 * pitchMul, now);
      filter.Q.value = 1.6;
      dur = 0.05;
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now, Math.random() * 0.4, dur + 0.02);

    // Subtle low body thump for weight.
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    const baseHz = surface === 'mud' ? 62 : surface === 'sand' ? 72 : 105;
    osc.frequency.setValueAtTime(baseHz * pitchMul, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.055);
    oscGain.gain.setValueAtTime(volume * 0.42, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.06);
    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  private playWaterSplash(rawVol: number, pitchMul: number, isDeep: boolean, isMarsh: boolean): void {
    if (!this.ctx || !this.noiseBuf || !this.enabled || this.volumeMul <= 0.01) return;
    const volume = rawVol * this.volumeMul;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = pitchMul * (0.9 + Math.random() * 0.18);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const baseFreq = isMarsh ? 540 : 1120;
    filter.frequency.setValueAtTime(baseFreq * pitchMul, now);
    filter.frequency.exponentialRampToValueAtTime(isDeep ? 280 : 480, now + (isDeep ? 0.24 : 0.14));
    filter.Q.value = isMarsh ? 1.8 : 0.9;
    const gain = this.ctx.createGain();
    const dur = isDeep ? 0.26 : 0.15;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now, Math.random() * 0.4, dur + 0.02);

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime((isDeep ? 175 : 260) * pitchMul, now);
    osc.frequency.exponentialRampToValueAtTime(isDeep ? 390 : 520, now + 0.075);
    oscGain.gain.setValueAtTime(volume * 0.22, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.08);
    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  private initWindBed(ctx: AudioContext): void {
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    this.windFilter = filter;
    this.windGain = gain;
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}