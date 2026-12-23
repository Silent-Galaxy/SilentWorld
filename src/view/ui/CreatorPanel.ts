import type { LanguageManager } from '../../language/LanguageManager.ts';
import type { PaintedTreeSpecies } from '../../model/creator/CreatorFoliageGrid.ts';
import type { WaterStyleConfig } from '../../model/creator/CreatorWaterGrid.ts';
import type { CreatorSurfaceKind, PlanetDef, PlanetSurfacePreset } from '../../model/creator/WorldOverrideOps.ts';
import {
  CREATOR_TOOLS, PLANET_PRESETS, SURFACE_OPTS, TREE_SPECIES_OPTS, WATER_PRESET_OPTS,
  buildCreatorPanelHtml, buildPlanetCardsHtml
} from './CreatorPanelDom.ts';
import {
  queryCreatorRefs, type CreatorBrushSettings, type CreatorPanelCallbacks, type CreatorPanelRefs, type CreatorToolId
} from './CreatorPanelRefs.ts';
import { bindFastTap, bindFastTapDirect, stopTouchLeak } from './TapHelper.ts';
import { CreatorAiBoxHelper } from './CreatorAiBoxHelper.ts';

export type { CreatorBrushSettings, CreatorPanelCallbacks, CreatorToolId };

export class CreatorPanel {
  private readonly el: HTMLDivElement;
  private open = false;
  private lastLang = '';
  public activeTab: 'brush' | 'space' | 'file' = 'brush';
  private refs!: CreatorPanelRefs;
  public readonly aiBox: CreatorAiBoxHelper;
  public readonly settings: CreatorBrushSettings = {
    tool: 'raise', radius: 20, strength: 4, softness: 0.75, holdMode: true,
    lockTargetY: false, targetY: 10, surface: 'sand', treeSpecies: 'broadleaf',
    treeDensity: 0.65, eraseTrees: false, orbitDist: 1600, globeRadius: 110
  };

  constructor(container: HTMLElement, private readonly langMgr: LanguageManager, private readonly cb: CreatorPanelCallbacks) {
    this.aiBox = new CreatorAiBoxHelper(langMgr, (raw, force) => this.cb.onApplyAiOps(raw, force), (msg) => this.cb.onShowToast(msg));
    this.el = document.createElement('div');
    this.el.className = 'creator-inspector m3-surface';
    this.el.style.display = 'none';
    stopTouchLeak(this.el);
    container.appendChild(this.el);
    this.rebuildDom();
  }

  public isOpen(): boolean { return this.open; }
  public isBrushActive(): boolean { return this.open && this.settings.tool !== 'walk'; }
  public getActiveToolColor(): number { return CREATOR_TOOLS.find((t) => t.id === this.settings.tool)?.colorHex ?? 0x38bdf8; }

  public updateCursorReadout(valid: boolean, x: number, y: number, z: number, waterDepth: number): void {
    if (!this.open) return;
    const isFa = this.langMgr.lang === 'fa';
    if (!valid) {
      this.refs.cursorBadgeEl.textContent = isFa ? 'نشانگر را روی سطح سیاره ببرید' : 'Aim cursor on terrain surface';
      return;
    }
    const wTxt = waterDepth > 0.02 ? (isFa ? ` · 💧 عمق ${waterDepth.toFixed(1)}m` : ` · 💧 ${waterDepth.toFixed(1)}m`) : '';
    this.refs.cursorBadgeEl.textContent = `X:${Math.round(x)} Z:${Math.round(z)} · Y:${y.toFixed(1)}m${wTxt}`;
  }

  
  public adjustRadius(delta: number): void {
    this.settings.radius = Math.max(4, Math.min(250, Math.round(this.settings.radius + delta)));
    this.refs.radSlider.value = String(this.settings.radius); this.refs.radVal.textContent = `${this.settings.radius}m`;
  }

  public setTool(tool: CreatorToolId): void {
    this.settings.tool = tool;
    this.switchTab('brush');
    this.syncDynamicControls(false, 0);
    this.cb.onToolChange(this.settings);
  }

  public setOpen(open: boolean, planets: readonly PlanetDef[], activePlanetId: string, gravityY: number, hasCopy: boolean, copyRad: number, waterStyle?: WaterStyleConfig, exportBytes = 0, defaultId = 'planet_blank_1'): void {
    this.open = open;
    this.el.style.display = open ? 'flex' : 'none';
    if (!open) { this.emitPreview(false); return; }
    if (this.lastLang !== this.langMgr.lang) this.rebuildDom();
    this.syncState(planets, activePlanetId, gravityY, hasCopy, copyRad, waterStyle, exportBytes, defaultId);
  }

  public syncState(planets: readonly PlanetDef[], activePlanetId: string, gravityY: number, hasCopy: boolean, copyRad: number, waterStyle?: WaterStyleConfig, exportBytes = 0, defaultId = 'planet_blank_1'): void {
    if (!this.open) return;
    if (this.lastLang !== this.langMgr.lang) this.rebuildDom();
    const isFa = this.langMgr.lang === 'fa';
    this.refs.planetListEl.innerHTML = buildPlanetCardsHtml(planets, activePlanetId, defaultId, isFa);
    const kb = Math.max(0.1, exportBytes / 1024).toFixed(1);
    this.refs.sizeBadgeEl.textContent = isFa ? `📦 حجم خروجی فشرده (SW3): ${kb} KB` : `📦 Packed Export (SW3): ${kb} KB`;
    const active = planets.find((p) => p.id === activePlanetId);
    if (active) {
      this.refs.presetSel.disabled = !active.blankBase;
      this.refs.presetSel.value = active.surfacePreset ?? 'rolling';
    }
    if (document.activeElement !== this.refs.gravSlider) {
      this.refs.gravSlider.value = String(gravityY);
      this.refs.gravVal.textContent = gravityY.toFixed(2);
    }
    if (waterStyle) {
      this.refs.wHSlider.value = String(waterStyle.waveHeight); this.refs.wHVal.textContent = waterStyle.waveHeight.toFixed(1);
      this.refs.wSSlider.value = String(waterStyle.waveSpeed); this.refs.wSVal.textContent = waterStyle.waveSpeed.toFixed(1);
      if (document.activeElement !== this.refs.wShallowIn) this.refs.wShallowIn.value = waterStyle.shallowHex;
      if (document.activeElement !== this.refs.wDeepIn) this.refs.wDeepIn.value = waterStyle.deepHex;
      for (const wb of this.refs.waterPresetRow.querySelectorAll<HTMLButtonElement>('[data-wp]')) wb.classList.toggle('active', wb.dataset.wp === waterStyle.presetId);
    }
    this.syncDynamicControls(hasCopy, copyRad);
    this.emitPreview(this.activeTab === 'space');
  }

  private syncDynamicControls(hasCopy: boolean, copyRad: number): void {
    const isFa = this.langMgr.lang === 'fa';
    const t = this.settings.tool;
    this.refs.holdBtn.classList.toggle('primary', this.settings.holdMode);
    this.refs.holdBtn.textContent = this.settings.holdMode ? (isFa ? '🔥 پیوسته' : '🔥 Hold') : (isFa ? '🎯 تک‌کلیک' : '🎯 Tap');
    this.secEl('targetY').style.display = t === 'raise' || t === 'dig' || t === 'flatten' ? 'block' : 'none';
    this.secEl('biome').style.display = t === 'biome' ? 'block' : 'none';
    this.secEl('water').style.display = t === 'water_pour' || t === 'water_drain' ? 'block' : 'none';
    this.secEl('foliage').style.display = t === 'foliage' ? 'block' : 'none';
    this.secEl('softRow').style.display = t === 'raise' || t === 'dig' || t === 'flatten' || t === 'smooth' || t === 'paste_area' ? 'block' : 'none';
    for (const b of this.refs.biomeRow.querySelectorAll<HTMLButtonElement>('[data-surf]')) b.classList.toggle('primary', b.dataset.surf === this.settings.surface);
    for (const tb of this.refs.treeSpeciesRow.querySelectorAll<HTMLButtonElement>('[data-tsp]')) tb.classList.toggle('primary', tb.dataset.tsp === this.settings.treeSpecies);
    this.refs.copyInfoEl.textContent = hasCopy ? (isFa ? `✂️ محدوده ${copyRad}m آماده پیست در هر سیاره!` : `✂️ ${copyRad}m stamp ready!`) : '';
  }

  private secEl(name: string): HTMLElement { return this.el.querySelector(`[data-sec="${name}"]`) as HTMLElement; }
  private switchTab(tab: 'brush' | 'space' | 'file'): void {
    this.activeTab = tab;
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('[data-tab]')) b.classList.toggle('active', b.dataset.tab === tab);
    for (const p of this.el.querySelectorAll<HTMLElement>('[data-pane]')) p.style.display = p.dataset.pane === tab ? 'flex' : 'none';
    this.emitPreview(this.open && tab === 'space');
  }
  private emitPreview(show: boolean): void { this.cb.onPreviewConfigChange(this.settings.orbitDist, this.settings.globeRadius, this.refs?.planetColorIn?.value ?? '#38bdf8', show); }

  private rebuildDom(): void {
    const isFa = this.langMgr.lang === 'fa';
    this.lastLang = this.langMgr.lang;
    this.el.innerHTML = buildCreatorPanelHtml(isFa);
    this.refs = queryCreatorRefs(this.el);
    this.refs.biomeRow.innerHTML = SURFACE_OPTS.map((s) => `<button type="button" class="m3-chip-btn" data-surf="${s.id}">${isFa ? s.fa : s.en}</button>`).join('');
    this.refs.waterPresetRow.innerHTML = WATER_PRESET_OPTS.map((w) => `<button type="button" class="hp-chip" data-wp="${w.id}">${isFa ? w.fa : w.en}</button>`).join('');
    this.refs.treeSpeciesRow.innerHTML = TREE_SPECIES_OPTS.map((t) => `<button type="button" class="m3-chip-btn" data-tsp="${t.id}">${isFa ? t.fa : t.en}</button>`).join('');
    const pOpts = PLANET_PRESETS.map((p) => `<option value="${p.id}">${isFa ? p.fa : p.en}</option>`).join('');
    this.refs.presetSel.innerHTML = pOpts; this.refs.newPresetSel.innerHTML = pOpts;
    this.refs.radSlider.value = String(this.settings.radius); this.refs.radVal.textContent = `${this.settings.radius}m`;
    this.refs.strSlider.value = String(this.settings.strength); this.refs.strVal.textContent = String(this.settings.strength);
    this.refs.softSlider.value = String(this.settings.softness); this.refs.softVal.textContent = this.settings.softness.toFixed(2);
    this.refs.distSlider.value = String(this.settings.orbitDist); this.refs.distVal.textContent = `${this.settings.orbitDist}m`;
    this.refs.gRadSlider.value = String(this.settings.globeRadius); this.refs.gRadVal.textContent = `${this.settings.globeRadius}m`;
    this.switchTab(this.activeTab);
    this.bindEvents();
  }

  private bindEvents(): void {
    const r = this.refs;
    for (const tb of this.el.querySelectorAll<HTMLButtonElement>('[data-tab]')) bindFastTapDirect(tb, () => this.switchTab(tb.dataset.tab as 'brush' | 'space' | 'file'));
    bindFastTapDirect(this.el.querySelector('[data-act="close"]')!, () => this.cb.onClose());
    bindFastTapDirect(r.holdBtn, () => { this.settings.holdMode = !this.settings.holdMode; this.syncDynamicControls(false, 0); });
    bindFastTapDirect(this.el.querySelector('[data-act="pickY"]')!, () => {
      const py = this.cb.onPickGroundY();
      if (py !== null) { this.settings.targetY = Math.round(py * 10) / 10; this.settings.lockTargetY = true; r.lockYIn.checked = true; r.targetYIn.value = String(this.settings.targetY); }
    });
    bindFastTapDirect(this.el.querySelector('[data-act="clear"]')!, () => this.cb.onClearTerrain());
    bindFastTapDirect(this.el.querySelector('[data-act="clearFlat"]')!, () => this.cb.onClearFlat());
    bindFastTapDirect(this.el.querySelector('[data-act="clearWater"]')!, () => this.cb.onClearWater());
    bindFastTapDirect(this.el.querySelector('[data-act="clearTrees"]')!, () => this.cb.onClearTrees());
    bindFastTapDirect(this.el.querySelector('[data-act="spaceBtn"]')!, () => this.cb.onToggleSpace());
    bindFastTapDirect(this.el.querySelector('[data-act="saveNow"]')!, () => this.cb.onSaveNow());
    bindFastTapDirect(this.el.querySelector('[data-act="importJson"]')!, () => r.fileIn.click());
    bindFastTapDirect(this.el.querySelector('[data-act="exportJson"]')!, () => this.cb.onExportJson());
    bindFastTapDirect(this.el.querySelector('[data-act="copyAi"]')!, () => this.cb.onCopyAiSummary());
    bindFastTapDirect(this.el.querySelector('[data-act="copyState"]')!, () => this.cb.onCopyState());
    bindFastTapDirect(this.el.querySelector('[data-act="applyAi"]')!, () => this.cb.onApplyAiOps(r.aiJsonIn.value, false));
    this.aiBox.bind(this.el, r);
    bindFastTapDirect(this.el.querySelector('[data-act="addPlanet"]')!, () => {
      this.cb.onAddPlanet(r.planetNameIn.value, r.planetColorIn.value, this.settings.orbitDist, this.settings.globeRadius, r.newPresetSel.value as PlanetSurfacePreset);
      r.planetNameIn.value = '';
    });
    bindFastTap(r.planetListEl, '[data-pfocus]', (b) => this.cb.onFocusPlanet(b.dataset.pfocus!));
    bindFastTap(r.planetListEl, '[data-penter]', (b) => this.cb.onSelectPlanet(b.dataset.penter!));
    bindFastTap(r.planetListEl, '[data-pdel]', (b) => this.cb.onDeletePlanet(b.dataset.pdel!));
    bindFastTap(r.planetListEl, '[data-pdef]', (b) => this.cb.onSetDefaultPlanet(b.dataset.pdef!));
    bindFastTapDirect(this.el.querySelector('[data-act="bringEarth"]')!, () => this.cb.onBringEarthTerrain());
    bindFastTapDirect(this.el.querySelector('[data-act="cloneActive"]')!, () => this.cb.onCloneActivePlanet());
    for (const sb of r.biomeRow.querySelectorAll<HTMLButtonElement>('[data-surf]')) bindFastTapDirect(sb, () => { this.settings.surface = sb.dataset.surf as CreatorSurfaceKind; this.syncDynamicControls(false, 0); });
    for (const tb of r.treeSpeciesRow.querySelectorAll<HTMLButtonElement>('[data-tsp]')) bindFastTapDirect(tb, () => { this.settings.treeSpecies = tb.dataset.tsp as PaintedTreeSpecies; this.syncDynamicControls(false, 0); });
    for (const wb of r.waterPresetRow.querySelectorAll<HTMLButtonElement>('[data-wp]')) bindFastTapDirect(wb, () => {
      const opt = WATER_PRESET_OPTS.find((x) => x.id === wb.dataset.wp);
      if (opt) this.cb.onWaterStyleChange({ presetId: opt.id, shallowHex: opt.shallow, deepHex: opt.deep });
    });
    for (const rb of this.el.querySelectorAll<HTMLButtonElement>('[data-rad]')) bindFastTapDirect(rb, () => { this.settings.radius = Number(rb.dataset.rad); r.radSlider.value = String(this.settings.radius); r.radVal.textContent = `${this.settings.radius}m`; });
    for (const chip of this.el.querySelectorAll<HTMLButtonElement>('[data-grav]')) bindFastTapDirect(chip, () => this.cb.onGravityChange(Number(chip.dataset.grav)));

    r.fileIn.addEventListener('change', () => { const f = r.fileIn.files?.[0]; if (f) { void f.text().then((raw) => this.cb.onImportJson(raw)); r.fileIn.value = ''; } });
    r.lockYIn.addEventListener('change', () => { this.settings.lockTargetY = r.lockYIn.checked; });
    r.targetYIn.addEventListener('change', () => { const v = Number(r.targetYIn.value); if (Number.isFinite(v)) this.settings.targetY = v; });
    r.radSlider.addEventListener('input', () => { this.settings.radius = Number(r.radSlider.value); r.radVal.textContent = `${this.settings.radius}m`; });
    r.strSlider.addEventListener('input', () => { this.settings.strength = Number(r.strSlider.value); r.strVal.textContent = String(this.settings.strength); });
    r.softSlider.addEventListener('input', () => { this.settings.softness = Number(r.softSlider.value); r.softVal.textContent = this.settings.softness.toFixed(2); });
    r.distSlider.addEventListener('input', () => { this.settings.orbitDist = Number(r.distSlider.value); r.distVal.textContent = `${this.settings.orbitDist}m`; this.emitPreview(true); });
    r.gRadSlider.addEventListener('input', () => { this.settings.globeRadius = Number(r.gRadSlider.value); r.gRadVal.textContent = `${this.settings.globeRadius}m`; this.emitPreview(true); });
    r.planetColorIn.addEventListener('input', () => this.emitPreview(true));
    r.gravSlider.addEventListener('input', () => { r.gravVal.textContent = Number(r.gravSlider.value).toFixed(2); });
    r.gravSlider.addEventListener('change', () => this.cb.onGravityChange(Number(r.gravSlider.value)));
    r.presetSel.addEventListener('change', () => this.cb.onSurfacePresetChange(r.presetSel.value as PlanetSurfacePreset));
    r.wHSlider.addEventListener('input', () => { const v = Number(r.wHSlider.value); r.wHVal.textContent = v.toFixed(1); this.cb.onWaterStyleChange({ waveHeight: v }); });
    r.wSSlider.addEventListener('input', () => { const v = Number(r.wSSlider.value); r.wSVal.textContent = v.toFixed(1); this.cb.onWaterStyleChange({ waveSpeed: v }); });
    r.wShallowIn.addEventListener('input', () => this.cb.onWaterStyleChange({ shallowHex: r.wShallowIn.value }));
    r.wDeepIn.addEventListener('input', () => this.cb.onWaterStyleChange({ deepHex: r.wDeepIn.value }));
    r.densSlider.addEventListener('input', () => { this.settings.treeDensity = Number(r.densSlider.value); r.densVal.textContent = this.settings.treeDensity.toFixed(2); });
    r.eraseTreesIn.addEventListener('change', () => { this.settings.eraseTrees = r.eraseTreesIn.checked; });
  }
}
