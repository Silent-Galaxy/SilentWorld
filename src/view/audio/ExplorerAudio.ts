import type { SurfaceType } from '../../model/world/WorldConfig.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { WaterAudioHelper } from './WaterAudioHelper.ts';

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
  private treadTimer = 0;
  private readonly waterAudio = new WaterAudioHelper();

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
      this.waterAudio.init(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  public update(snap: WorldSnapshot): void {
    if (!this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const volMul = this.enabled ? this.volumeMul : 0;
    const underwater = snap.waterKind !== 'none' && snap.camY < snap.waterSurfaceY - 0.02;
    if (snap.mountKind === 'foot') {
      const inWater = snap.waterKind !== 'none' && (snap.waterDepth > 0.005 || snap.y <= snap.waterSurfaceY + 0.04);
      const isMarsh = snap.waterKind === 'marsh';
      this.waterAudio.updateAmbient(this.ctx, inWater, underwater, snap.speed, snap.waterDepth, isMarsh, volMul);
      if (snap.waterDepth > 0.24 && this.prevWaterDepth <= 0.24 && volMul > 0.01) {
        this.waterAudio.playPlungeSplash(this.ctx, 0.28 * volMul, underwater, isMarsh);
      }
      this.prevWaterDepth = snap.waterDepth;

      const stepIdx = Math.floor(snap.explorerStridePhase / Math.PI);
      if (snap.explorerGrounded && snap.speed > 0.55 && stepIdx !== this.lastStepIdx && snap.explorerPosture !== 'swim') {
        const sprintRatio = Math.min(1, snap.speed / 10);
        if (inWater) {
          if (volMul > 0.01) this.waterAudio.playWadeStep(this.ctx, (0.18 + sprintRatio * 0.12) * volMul, snap.waterDepth, sprintRatio, isMarsh);
        } else {
          this.playStep(snap.surface, 0.2 + sprintRatio * 0.16, stepIdx % 2 === 0 ? 0.96 : 1.04);
        }
      }
      this.lastStepIdx = stepIdx;

      if (snap.explorerPosture === 'swim' && volMul > 0.01) {
        const swimIdx = Math.floor(snap.explorerStridePhase / (Math.PI * 1.75));
        if (snap.speed > 0.38) {
          this.treadTimer = 0;
          if (swimIdx !== this.swimStrokeIdx) {
            this.waterAudio.playSwimStroke(this.ctx, (0.15 + Math.min(0.11, snap.speed * 0.02)) * volMul, underwater, isMarsh, false);
          }
        } else {
          this.treadTimer += 0.016;
          if (this.treadTimer >= 1.65) {
            this.treadTimer = 0;
            this.waterAudio.playSwimStroke(this.ctx, 0.11 * volMul, underwater, isMarsh, true);
          }
        }
        this.swimStrokeIdx = swimIdx;
      } else {
        this.treadTimer = 0;
      }

      if (snap.explorerLandImpact > 0.2 && this.prevLandImpact <= 0.2) {
        if (inWater) {
          if (volMul > 0.01) this.waterAudio.playPlungeSplash(this.ctx, (0.26 + snap.explorerLandImpact * 0.2) * volMul, underwater, isMarsh);
        } else {
          this.playStep(snap.surface, 0.35 + snap.explorerLandImpact * 0.25, 0.78);
        }
      }
      this.prevLandImpact = snap.explorerLandImpact;

      if (snap.explorerDoubleJump > 0.85 && this.prevDoubleJump <= 0.85 && !inWater) {
        this.playStep(snap.surface, 0.22, 1.45);
      }
      this.prevDoubleJump = snap.explorerDoubleJump;

      if (snap.explorerSlide > 0.35 && snap.explorerGrounded && snap.speed > 2.5 && !inWater) {
        this.slideStepTimer += 1;
        if (this.slideStepTimer % 5 === 1) this.playStep(snap.surface, 0.14, 0.65);
      } else {
        this.slideStepTimer = 0;
      }

      if (this.windGain && this.windFilter) {
        const rawWind = underwater ? 0 : snap.flying ? Math.min(0.14, 0.02 + snap.speed * 0.0025) : Math.max(0, (snap.speed - 7.5) * 0.006);
        this.windGain.gain.setTargetAtTime(rawWind * volMul, now, 0.08);
        this.windFilter.frequency.setTargetAtTime(280 + snap.speed * 18, now, 0.1);
      }
    } else {
      this.waterAudio.updateAmbient(this.ctx, false, false, 0, 0, false, 0);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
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