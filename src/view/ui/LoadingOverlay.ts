import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import type { LanguageManager } from '../../language/LanguageManager.ts';

export class LoadingOverlay {
  private readonly root: HTMLDivElement;
  private readonly barFill: HTMLDivElement;
  private readonly pctText: HTMLSpanElement;
  private readonly stageText: HTMLSpanElement;
  private readonly detailText: HTMLSpanElement;
  private readonly tipText: HTMLDivElement;
  private readonly stages: readonly { key: 'world' | 'textures' | 'models' | 'shaders'; el: HTMLDivElement }[];
  private tipTimer = 0;
  private tipIndex = 0;

  constructor(container: HTMLElement, private readonly langMgr: LanguageManager) {
    const t = langMgr.t;
    this.root = document.createElement('div');
    this.root.className = 'loading-overlay';
    this.root.innerHTML = `
      <div class="ld-card">
        <div class="ld-badge">OPEN WORLD · 3D</div>
        <h1 class="ld-title">${t.title}</h1>
        <p class="ld-sub">${t.loadingSubtitle}</p>
        <div class="ld-stages">
          <div class="ld-stage" data-st="world"><span class="ld-dot"></span><span>${t.loadingStageWorld}</span></div>
          <div class="ld-stage" data-st="textures"><span class="ld-dot"></span><span>${t.loadingStageTextures}</span></div>
          <div class="ld-stage" data-st="models"><span class="ld-dot"></span><span>${t.loadingStageModels}</span></div>
          <div class="ld-stage" data-st="shaders"><span class="ld-dot"></span><span>${t.loadingStageShaders}</span></div>
        </div>
        <div class="ld-progress-head">
          <span class="ld-stage-cur" data-el="stage">${t.loadingStageWorld}</span>
          <span class="ld-detail" data-el="detail"></span>
          <span class="ld-pct" data-el="pct">0%</span>
        </div>
        <div class="ld-track"><div class="ld-fill" data-el="fill"></div></div>
        <div class="ld-tip" data-el="tip">${isMobileDevice() ? t.mobileFsHint : (t.loadingTips[0] ?? '')}</div>
      </div>
    `;
    this.barFill = this.root.querySelector('[data-el="fill"]') as HTMLDivElement;
    this.pctText = this.root.querySelector('[data-el="pct"]') as HTMLSpanElement;
    this.stageText = this.root.querySelector('[data-el="stage"]') as HTMLSpanElement;
    this.detailText = this.root.querySelector('[data-el="detail"]') as HTMLSpanElement;
    this.tipText = this.root.querySelector('[data-el="tip"]') as HTMLDivElement;
    this.stages = (['world', 'textures', 'models', 'shaders'] as const).map((key) => ({
      key,
      el: this.root.querySelector(`[data-st="${key}"]`) as HTMLDivElement
    }));

    container.appendChild(this.root);
    this.tipTimer = window.setInterval(() => {
      const tips = this.langMgr.t.loadingTips;
      this.tipIndex = (this.tipIndex + 1) % Math.max(1, tips.length);
      this.tipText.textContent = tips[this.tipIndex] ?? '';
    }, 3200);
  }

  public setProgress(
    pct: number,
    activeStage: 'world' | 'textures' | 'models' | 'shaders' | 'ready',
    stageLabel: string,
    detail = ''
  ): void {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    this.barFill.style.width = `${clamped}%`;
    this.pctText.textContent = `${clamped}%`;
    this.stageText.textContent = stageLabel;
    this.detailText.textContent = detail;

    const order = ['world', 'textures', 'models', 'shaders', 'ready'];
    const curIdx = order.indexOf(activeStage);
    for (const s of this.stages) {
      const idx = order.indexOf(s.key);
      s.el.classList.toggle('done', idx < curIdx);
      s.el.classList.toggle('active', idx === curIdx);
    }
  }

  public dismiss(): void {
    window.clearInterval(this.tipTimer);
    this.root.classList.add('hidden');
    window.setTimeout(() => this.root.remove(), 420);
  }
}
