import { readStorageString, writeStorageString } from '../../core/StorageHelper.ts';
import type { LanguageManager } from '../../language/LanguageManager.ts';
import { bindFastTapDirect, stopTouchLeak } from './TapHelper.ts';
import { PLAYER_SKIN_CATALOG, type PlayerSkinId } from '../../model/world/data/WardrobeConfig.ts';

const STORAGE_KEY = 'silentworld_player_skin_v1';

export class WardrobePanel {
  private readonly root: HTMLDivElement;
  private open = false;
  private currentSkin: PlayerSkinId = 'explorer';

  constructor(
    container: HTMLElement,
    private readonly langMgr: LanguageManager,
    private readonly callbacks: {
      onSelectSkin(skinId: PlayerSkinId): void;
      onClose(): void;
    }
  ) {
    this.root = document.createElement('div');
    this.root.className = 'wardrobe-panel';
    this.root.style.display = 'none';
    stopTouchLeak(this.root);
    this.root.addEventListener('click', (e) => e.stopPropagation());
    container.appendChild(this.root);
  }

  public isOpen(): boolean {
    return this.open;
  }

  public loadSavedSkin(): PlayerSkinId {
    const raw = readStorageString(STORAGE_KEY) as PlayerSkinId | null;
    if (raw && PLAYER_SKIN_CATALOG.some((s) => s.id === raw)) return raw;
    return 'explorer';
  }

  private saveSkin(skinId: PlayerSkinId): void {
    writeStorageString(STORAGE_KEY, skinId);
  }

  public setOpen(open: boolean, activeSkin: PlayerSkinId): void {
    this.open = open;
    this.currentSkin = activeSkin;
    this.root.style.display = open ? 'block' : 'none';
    if (open) {
      document.exitPointerLock?.();
      this.render();
    }
  }

  private render(): void {
    const isFa = this.langMgr.lang === 'fa';
    const t = this.langMgr.t;
    const cards = PLAYER_SKIN_CATALOG.map((s) => {
      const active = s.id === this.currentSkin ? 'active' : '';
      return `<button type="button" class="wp-card ${active}" data-skin="${s.id}">
        <span class="wp-swatch" style="background:${s.accentHex}"></span>
        <span class="wp-meta">
          <strong>${isFa ? s.nameFa : s.nameEn}</strong>
          <small>${isFa ? s.descFa : s.descEn}</small>
        </span>
      </button>`;
    }).join('');

    this.root.innerHTML = `
      <div class="hp-header"><strong>${t.wardrobeTitle}</strong><button type="button" class="hp-close" data-btn="close">✕</button></div>
      <div class="wp-hint">${t.wardrobeHint}</div>
      <div class="wp-grid">${cards}</div>
      <div class="hp-actions">
        <button type="button" data-btn="random">${t.wardrobeRandom}</button>
        <button type="button" data-btn="close">${t.wardrobeClose}</button>
      </div>
    `;

    this.root.querySelectorAll<HTMLElement>('[data-skin]').forEach((el) => {
      bindFastTapDirect(el, () => {
        const id = el.dataset.skin as PlayerSkinId;
        this.currentSkin = id;
        this.saveSkin(id);
        this.callbacks.onSelectSkin(id);
        this.render();
      });
    });

    const rndBtn = this.root.querySelector<HTMLElement>('[data-btn="random"]');
    if (rndBtn) bindFastTapDirect(rndBtn, () => {
      const pool = PLAYER_SKIN_CATALOG.filter((s) => s.id !== this.currentSkin);
      const pick = pool[Math.floor(Math.random() * pool.length)] ?? PLAYER_SKIN_CATALOG[0];
      this.currentSkin = pick.id;
      this.saveSkin(pick.id);
      this.callbacks.onSelectSkin(pick.id);
      this.render();
    });

    this.root.querySelectorAll<HTMLElement>('[data-btn="close"]').forEach((btn) => {
      bindFastTapDirect(btn, () => this.callbacks.onClose());
    });
  }
}