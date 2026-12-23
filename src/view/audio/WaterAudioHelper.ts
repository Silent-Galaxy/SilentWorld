export function buildPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    d[i] = Math.max(-0.98, Math.min(0.98, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11));
    b6 = w * 0.115926;
  }
  return buf;
}

export class WaterAudioHelper {
  private pinkBuf: AudioBuffer | null = null;
  private surfaceGain: GainNode | null = null;
  private surfaceFilter: BiquadFilterNode | null = null;
  private subGain: GainNode | null = null;
  private subFilter: BiquadFilterNode | null = null;
  private bubbleClock = 0;

  public init(ctx: AudioContext): void {
    if (this.pinkBuf) return;
    this.pinkBuf = buildPinkNoiseBuffer(ctx);
    const makeBed = (type: BiquadFilterType, freq: number, q: number): { filter: BiquadFilterNode; gain: GainNode } => {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkBuf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      return { filter, gain };
    };
    const surf = makeBed('bandpass', 520, 0.75);
    this.surfaceFilter = surf.filter;
    this.surfaceGain = surf.gain;
    const sub = makeBed('lowpass', 185, 0.9);
    this.subFilter = sub.filter;
    this.subGain = sub.gain;
  }

  public updateAmbient(
    ctx: AudioContext, inWater: boolean, underwater: boolean,
    speed: number, depth: number, isMarsh: boolean, volMul: number
  ): void {
    const now = ctx.currentTime;
    if (this.surfaceGain && this.surfaceFilter) {
      const wantSurf = inWater && !underwater && volMul > 0.01;
      const lvl = wantSurf ? (0.018 + Math.min(0.088, speed * 0.019) * (0.5 + Math.min(0.5, depth))) * volMul : 0;
      this.surfaceGain.gain.setTargetAtTime(lvl, now, 0.09);
      this.surfaceFilter.frequency.setTargetAtTime((isMarsh ? 340 : 490) + Math.min(580, speed * 95), now, 0.1);
    }
    if (this.subGain && this.subFilter) {
      const wantSub = underwater && volMul > 0.01;
      this.subGain.gain.setTargetAtTime(wantSub ? (0.055 + Math.min(0.04, speed * 0.008)) * volMul : 0, now, 0.07);
      this.subFilter.frequency.setTargetAtTime(isMarsh ? 145 : 210 + Math.min(90, speed * 16), now, 0.08);
      if (wantSub) {
        this.bubbleClock += 0.016 * (1 + speed * 0.45);
        if (this.bubbleClock >= 0.68) {
          this.bubbleClock = 0;
          this.playBubblePop(ctx, 0.03 * volMul, 360 + Math.random() * 420);
        }
      }
    }
  }

  private playFilteredWash(
    ctx: AudioContext, vol: number, dur: number, attack: number,
    fType: BiquadFilterType, fStart: number, fEnd: number, q: number
  ): void {
    if (!this.pinkBuf || vol <= 0.002) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    src.playbackRate.value = 0.88 + Math.random() * 0.22;
    const filter = ctx.createBiquadFilter();
    filter.type = fType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(fStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, fEnd), now + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(vol, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 1.1, dur + 0.04);
  }

  private playBubblePop(ctx: AudioContext, vol: number, baseHz: number): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseHz, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 1.48, now + 0.055);
    g.gain.setValueAtTime(0.0004, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0003, now + 0.065);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playWadeStep(ctx: AudioContext, vol: number, depth: number, speedRatio: number, isMarsh: boolean): void {
    const dFactor = Math.min(1, depth / 0.85);
    const sloshVol = vol * (0.62 + speedRatio * 0.34);
    this.playFilteredWash(ctx, sloshVol, 0.32 + dFactor * 0.1, 0.042, 'bandpass', isMarsh ? 440 : 780, isMarsh ? 180 : 250, 0.72);
    if (!isMarsh && depth < 0.72) {
      this.playFilteredWash(ctx, sloshVol * 0.34 * (1 - dFactor * 0.65), 0.22, 0.028, 'highpass', 2100, 1250, 0.65);
    }
  }

  public playSwimStroke(ctx: AudioContext, vol: number, underwater: boolean, isMarsh: boolean, isIdleTread: boolean): void {
    if (underwater) {
      this.playFilteredWash(ctx, vol * (isIdleTread ? 0.45 : 0.78), 0.56, 0.14, 'lowpass', 240, 105, 0.7);
      if (!isIdleTread) {
        this.playBubblePop(ctx, vol * 0.11, 350 + Math.random() * 140);
        this.playBubblePop(ctx, vol * 0.07, 540 + Math.random() * 200);
      }
      return;
    }
    const dur = isIdleTread ? 0.52 : 0.58;
    this.playFilteredWash(ctx, vol * (isIdleTread ? 0.42 : 0.74), dur, 0.13, 'bandpass', isMarsh ? 360 : 580, isMarsh ? 165 : 210, 0.65);
    if (!isIdleTread && !isMarsh) {
      this.playFilteredWash(ctx, vol * 0.24, 0.36, 0.07, 'bandpass', 1900, 980, 0.9);
      this.playBubblePop(ctx, vol * 0.05, 440 + Math.random() * 180);
    }
  }

  public playPlungeSplash(ctx: AudioContext, vol: number, underwater: boolean, isMarsh: boolean): void {
    this.playFilteredWash(ctx, vol * 0.95, 0.42, 0.025, underwater ? 'lowpass' : 'bandpass', underwater ? 360 : isMarsh ? 620 : 1280, 220, 0.7);
    if (!underwater && !isMarsh) {
      this.playFilteredWash(ctx, vol * 0.42, 0.28, 0.018, 'highpass', 2400, 1500, 0.7);
    }
    this.playBubblePop(ctx, vol * 0.14, 290);
  }
}