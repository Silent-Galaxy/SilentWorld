import type { LanguageManager } from '../../language/LanguageManager.ts';
import { bindFastTapDirect, stopTouchLeak } from './TapHelper.ts';
import type { VehicleSnapshot } from '../../model/entities/vehicle/VehicleTypes.ts';

export class VehicleGaugeHud {
  private readonly box: HTMLDivElement;
  private readonly kmhEl: HTMLElement;
  private readonly gearEl: HTMLElement;
  private readonly rpmValEl: HTMLElement;
  private readonly rpmFill: HTMLElement;
  private readonly thrLabelEl: HTMLElement;
  private readonly thrValEl: HTMLElement;
  private readonly thrFill: HTMLElement;
  private readonly brkLabelEl: HTMLElement;
  private readonly brkValEl: HTMLElement;
  private readonly brkFill: HTMLElement;
  private readonly steerLabelEl: HTMLElement;
  private readonly steerValEl: HTMLElement;
  private readonly steerDot: HTMLElement;
  private readonly lightsEl: HTMLElement;
  private readonly handbrakeEl: HTMLElement;
  private readonly tiresEl: HTMLElement;
  private readonly tuneBtn: HTMLButtonElement;
  private visible = false;

  constructor(parent: HTMLElement, private readonly onOpenHandling?: () => void) {
    this.box = document.createElement('div');
    this.box.className = 'gauge-hud m3-surface';
    this.box.style.display = 'none';
    this.box.innerHTML = `
      <div class="gauge-top">
        <div class="gauge-speed"><span class="gauge-kmh" data-el="kmh">0</span><span class="gauge-unit">KM/H</span></div>
        <div class="gauge-gear" data-el="gear">N</div>
      </div>
      <div class="gauge-bar-label"><span>RPM</span><span data-el="rpmVal">850</span></div>
      <div class="gauge-track"><div class="gauge-fill" data-el="rpmFill"></div></div>
      <div class="gauge-pedals">
        <div>
          <div class="gauge-bar-label"><span data-el="thrLbl"></span><span data-el="thrVal">0%</span></div>
          <div class="gauge-track"><div class="gauge-fill" data-el="thrFill" style="background:#22c55e"></div></div>
        </div>
        <div>
          <div class="gauge-bar-label"><span data-el="brkLbl"></span><span data-el="brkVal">0%</span></div>
          <div class="gauge-track"><div class="gauge-fill" data-el="brkFill" style="background:#ef4444"></div></div>
        </div>
      </div>
      <div class="gauge-bar-label"><span data-el="strLbl"></span><span data-el="strVal">0°</span></div>
      <div class="gauge-steer-track"><div class="gauge-steer-dot" data-el="strDot"></div></div>
      <div class="gauge-footer">
        <span class="gauge-pill" data-el="lights"></span>
        <span class="gauge-pill" data-el="hb"></span>
        <span class="gauge-pill" data-el="tires"></span>
        <button type="button" class="gauge-tune-btn" data-el="tune"></button>
      </div>
    `;
    const q = <T extends HTMLElement>(s: string): T => this.box.querySelector(`[data-el="${s}"]`) as T;
    this.kmhEl = q('kmh');
    this.gearEl = q('gear');
    this.rpmValEl = q('rpmVal');
    this.rpmFill = q('rpmFill');
    this.thrLabelEl = q('thrLbl');
    this.thrValEl = q('thrVal');
    this.thrFill = q('thrFill');
    this.brkLabelEl = q('brkLbl');
    this.brkValEl = q('brkVal');
    this.brkFill = q('brkFill');
    this.steerLabelEl = q('strLbl');
    this.steerValEl = q('strVal');
    this.steerDot = q('strDot');
    this.lightsEl = q('lights');
    this.handbrakeEl = q('hb');
    this.tiresEl = q('tires');
    this.tuneBtn = q('tune');

    stopTouchLeak(this.box);
    bindFastTapDirect(this.tuneBtn, () => this.onOpenHandling?.());
    parent.appendChild(this.box);
  }

  public update(v: VehicleSnapshot | null, langMgr: LanguageManager): void {
    const show = Boolean(v);
    if (show !== this.visible) {
      this.visible = show;
      this.box.style.display = show ? 'block' : 'none';
    }
    if (!v) return;

    const t = langMgr.t;
    const rpmPct = Math.min(100, Math.round((v.rpm / 7000) * 100));
    const rpmColor = rpmPct > 84 ? '#ef4444' : rpmPct > 65 ? '#f59e0b' : '#38bdf8';
    const steerNorm = Math.max(-1, Math.min(1, v.steerDeg / Math.max(10, v.handling.maxSteerDeg)));

    this.kmhEl.textContent = String(v.kmh);
    this.gearEl.textContent = v.gear;
    this.gearEl.classList.toggle('rev', v.gear === 'R');
    this.rpmValEl.textContent = String(v.rpm);
    this.rpmFill.style.width = `${rpmPct}%`;
    this.rpmFill.style.background = rpmColor;

    this.thrLabelEl.textContent = t.throttleLabel;
    this.thrValEl.textContent = `${v.throttlePct}%`;
    this.thrFill.style.width = `${v.throttlePct}%`;
    this.brkLabelEl.textContent = t.brakeLabel;
    this.brkValEl.textContent = `${v.brakePct}%`;
    this.brkFill.style.width = `${v.brakePct}%`;

    this.steerLabelEl.textContent = t.steerLabel;
    this.steerValEl.textContent = `${-v.steerDeg}°`;
    this.steerDot.style.left = `${(50 - steerNorm * 44).toFixed(1)}%`;

    this.lightsEl.textContent = t.lightsPill;
    this.lightsEl.classList.toggle('on', v.headlightsOn);
    this.handbrakeEl.textContent = t.handbrakePill;
    this.handbrakeEl.classList.toggle('warn', v.handbrake);
    this.tiresEl.textContent = `${t.tires} ${v.tireHealth}%`;
    this.tuneBtn.textContent = t.tuneBtn;
  }
}
