import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { buildPinkNoiseBuffer } from './WaterAudioHelper.ts';

export class VehicleAudio {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private gain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private lastHoofStep = -1;
  private lastChompStep = -1;
  private wasPostEat = false;
  private volumeMul = 0.85;
  private enabled = true;

  public setVolume(volume: number, enabled: boolean): void {
    this.volumeMul = volume;
    this.enabled = enabled;
  }

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.osc = this.ctx.createOscillator();
      this.filter = this.ctx.createBiquadFilter();
      this.gain = this.ctx.createGain();

      this.osc.type = 'sawtooth';
      this.osc.frequency.value = 48;
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 180;
      this.gain.gain.value = 0;

      this.osc.connect(this.filter);
      this.filter.connect(this.gain);
      this.gain.connect(this.ctx.destination);
      this.osc.start();
      this.noiseBuf = buildPinkNoiseBuffer(this.ctx);
    } catch {
      // Ignore audio block in restricted environments.
    }
  }

  public update(snap: WorldSnapshot): void {
    if (!this.ctx || !this.osc || !this.filter || !this.gain) return;
    const now = this.ctx.currentTime;
    const vm = this.enabled ? this.volumeMul : 0;
    if (vm <= 0.01) {
      this.gain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }
    if (snap.mountKind === 'car' && snap.activeVehicle) {
      const freq = 42 + (snap.activeVehicle.rpm / 6000) * 95;
      this.osc.type = 'sawtooth';
      this.osc.frequency.setTargetAtTime(freq, now, 0.05);
      this.filter.frequency.setTargetAtTime(210 + snap.activeVehicle.kmh * 3, now, 0.05);
      this.gain.gain.setTargetAtTime(0.045 * vm, now, 0.08);
    } else if (snap.mountKind === 'heli' && snap.heli) {
      const pulse = 14 + snap.heli.rotorRpm * 24;
      this.osc.type = 'triangle';
      this.osc.frequency.setTargetAtTime(pulse, now, 0.08);
      this.filter.frequency.setTargetAtTime(160, now, 0.08);
      this.gain.gain.setTargetAtTime((0.03 + snap.heli.rotorRpm * 0.04) * vm, now, 0.1);
    } else if (snap.mountKind === 'horse' && snap.activeHorse) {
      this.gain.gain.setTargetAtTime(0, now, 0.05);
      const h = snap.activeHorse;
      const stepIdx = Math.floor(h.gaitPhase / Math.PI);
      if (Math.abs(h.speedMs) > 0.6 && stepIdx !== this.lastHoofStep && (h.grounded || (h.waterDepth ?? 0) > 0.8)) {
        this.lastHoofStep = stepIdx;
        if ((h.waterDepth ?? 0) > 0.03) this.playHoofWaterSplash(now, (h.waterDepth ?? 0) > 1.0, h.gait === 'gallop');
        else this.playHoofBeat(now, h.gait === 'gallop');
      }
    } else {
      this.gain.gain.setTargetAtTime(0, now, 0.08);
      for (const h of snap.horses) {
        const d = Math.hypot(h.x - snap.x, h.z - snap.z);
        if (d > 7) continue;
        if (h.eating) {
          const chompIdx = Math.floor(now * 4.5);
          if (chompIdx !== this.lastChompStep) {
            this.lastChompStep = chompIdx;
            this.playHoofBeat(now, false);
          }
        }
        if (h.postEatSnort && !this.wasPostEat) this.playHappySnort(now);
        this.wasPostEat = h.postEatSnort;
      }
    }
  }

  private playHappySnort(now: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.28);
    g.gain.setValueAtTime(0.05 * this.volumeMul, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  private playHoofBeat(now: number, heavy: boolean): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 135 : 110, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.045);
    g.gain.setValueAtTime((heavy ? 0.095 : 0.055) * this.volumeMul, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  private playHoofWaterSplash(now: number, deepSwim: boolean, heavy: boolean): void {
    if (!this.ctx || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.86 + Math.random() * 0.22;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(deepSwim ? 420 : heavy ? 780 : 640, now);
    filter.frequency.exponentialRampToValueAtTime(210, now + 0.22);
    filter.Q.value = 0.85;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime((deepSwim ? 0.14 : heavy ? 0.18 : 0.12) * this.volumeMul, now + 0.024);
    g.gain.exponentialRampToValueAtTime(0.0004, now + 0.25);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(now, Math.random() * 1.0, 0.28);
  }

  public dispose(): void {
    try {
      this.osc?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors.
    }
  }
}