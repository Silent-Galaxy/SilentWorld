import type { LanguageManager } from '../../language/LanguageManager.ts';
import type { HorseSnapshot } from '../../model/entities/horse/HorseModel.ts';

export class HorseGaugeHud {
  private readonly box: HTMLDivElement;
  private readonly kmhEl: HTMLElement;
  private readonly gaitEl: HTMLElement;
  private readonly stamLblEl: HTMLElement;
  private readonly stamValEl: HTMLElement;
  private readonly stamFill: HTMLElement;
  private readonly gallopEl: HTMLElement;
  private readonly rearEl: HTMLElement;
  private readonly jumpEl: HTMLElement;
  private visible = false;

  constructor(parent: HTMLElement) {
    this.box = document.createElement('div');
    this.box.className = 'gauge-hud m3-surface';
    this.box.style.display = 'none';
    this.box.innerHTML = `
      <div class="gauge-top">
        <div class="gauge-speed"><span class="gauge-kmh" data-el="kmh">0</span><span class="gauge-unit">KM/H</span></div>
        <div class="gauge-pill on" data-el="gait"></div>
      </div>
      <div class="gauge-bar-label"><span data-el="stamLbl"></span><span data-el="stamVal">100%</span></div>
      <div class="gauge-track"><div class="gauge-fill" data-el="stamFill"></div></div>
      <div class="gauge-footer">
        <span class="gauge-pill" data-el="gallop"></span>
        <span class="gauge-pill" data-el="rear"></span>
        <span class="gauge-pill" data-el="jump"></span>
      </div>
    `;
    const q = <T extends HTMLElement>(s: string): T => this.box.querySelector(`[data-el="${s}"]`) as T;
    this.kmhEl = q('kmh');
    this.gaitEl = q('gait');
    this.stamLblEl = q('stamLbl');
    this.stamValEl = q('stamVal');
    this.stamFill = q('stamFill');
    this.gallopEl = q('gallop');
    this.rearEl = q('rear');
    this.jumpEl = q('jump');
    parent.appendChild(this.box);
  }

  public update(h: HorseSnapshot | null, langMgr: LanguageManager): void {
    const show = Boolean(h);
    if (show !== this.visible) {
      this.visible = show;
      this.box.style.display = show ? 'block' : 'none';
    }
    if (!h) return;

    const t = langMgr.t;
    const stamColor = h.stamina < 25 ? '#ef4444' : h.stamina < 55 ? '#f59e0b' : '#22c55e';
    this.kmhEl.textContent = String(h.kmh);
    this.gaitEl.textContent = t.gaits[h.gait] ?? h.gait;
    this.stamLblEl.textContent = t.staminaLabel;
    this.stamValEl.textContent = `${h.stamina}%`;
    this.stamFill.style.width = `${h.stamina}%`;
    this.stamFill.style.background = stamColor;
    this.gallopEl.textContent = `Shift: ${t.gaits.gallop}`;
    this.gallopEl.classList.toggle('warn', h.gait === 'gallop');
    this.rearEl.textContent = langMgr.lang === 'fa' ? 'H: تک‌چرخ' : 'H: Rear';
    this.rearEl.classList.toggle('on', h.rearTimer > 0);
    this.jumpEl.textContent = `Space: ${t.touchLabels.jump}`;
  }
}
