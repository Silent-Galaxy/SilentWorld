import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import type { LanguageManager } from '../../language/LanguageManager.ts';
import { bindFastTapDirect, stopTouchLeak } from './TapHelper.ts';

type FsElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};
type FsDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type OrientLock = ScreenOrientation & { lock?: (mode: string) => Promise<void> };

export class MobileFullscreenController {
  private readonly isMobile = isMobileDevice();
  private readonly banner: HTMLDivElement | null = null;
  private readonly labelEl: HTMLSpanElement | null = null;
  private userExitedFs = false;
  private wasFs = false;
  private bannerDismissed = false;
  private lastAttemptMs = 0;

  constructor(container: HTMLElement, private readonly langMgr: LanguageManager) {
    if (!this.isMobile) return;

    this.banner = document.createElement('div');
    this.banner.className = 'mobile-fs-banner';
    this.banner.innerHTML = '<span data-el="lbl"></span><button type="button" class="mobile-fs-close" aria-label="Close">✕</button>';
    this.labelEl = this.banner.querySelector('[data-el="lbl"]') as HTMLSpanElement;
    const closeBtn = this.banner.querySelector('.mobile-fs-close') as HTMLButtonElement;
    stopTouchLeak(this.banner);
    bindFastTapDirect(this.labelEl, () => {
      this.userExitedFs = false;
      this.requestFullscreenLandscape();
    });
    bindFastTapDirect(closeBtn, () => {
      this.bannerDismissed = true;
      this.syncBanner();
    });
    container.appendChild(this.banner);

    document.addEventListener('touchend', this.onFirstGesture, { capture: true, passive: true });
    document.addEventListener('click', this.onFirstGesture, { capture: true, passive: true });
    document.addEventListener('fullscreenchange', this.onFsChange);
    document.addEventListener('webkitfullscreenchange', this.onFsChange);
    window.addEventListener('resize', this.syncBanner);
    window.addEventListener('orientationchange', this.syncBanner);
    this.syncBanner();
  }

  private isFullscreen(): boolean {
    const doc = document as FsDocument;
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  }

  private canFullscreen(): boolean {
    const root = document.documentElement as FsElement;
    return Boolean(root.requestFullscreen || root.webkitRequestFullscreen);
  }

  public requestFullscreenLandscape(): void {
    const root = document.documentElement as FsElement;
    const lockLandscape = (): void => {
      const ori = screen.orientation as OrientLock | undefined;
      void ori?.lock?.('landscape').catch(() => ori?.lock?.('landscape-primary').catch(() => undefined));
      window.scrollTo(0, 1);
      window.setTimeout(() => window.dispatchEvent(new Event('resize')), 90);
      window.setTimeout(() => window.dispatchEvent(new Event('resize')), 280);
      this.syncBanner();
    };
    try {
      const res = root.requestFullscreen
        ? root.requestFullscreen({ navigationUI: 'hide' })
        : root.webkitRequestFullscreen?.();
      if (res && typeof (res as Promise<void>).then === 'function') {
        void (res as Promise<void>).then(lockLandscape).catch(lockLandscape);
      } else {
        lockLandscape();
      }
    } catch {
      lockLandscape();
    }
  }

  public toggleFullscreen(): void {
    if (this.isFullscreen()) {
      this.userExitedFs = true;
      const doc = document as FsDocument;
      try {
        if (doc.exitFullscreen) void doc.exitFullscreen().catch(() => undefined);
        else doc.webkitExitFullscreen?.();
      } catch {}
      return;
    }
    this.userExitedFs = false;
    this.bannerDismissed = false;
    this.requestFullscreenLandscape();
  }

  private readonly onFirstGesture = (): void => {
    if (!this.isMobile || this.userExitedFs || this.isFullscreen()) return;
    const now = performance.now();
    if (now - this.lastAttemptMs < 600) return;
    this.lastAttemptMs = now;
    this.requestFullscreenLandscape();
  };

  private readonly onFsChange = (): void => {
    const fs = this.isFullscreen();
    if (this.wasFs && !fs) this.userExitedFs = true;
    this.wasFs = fs;
    if (fs) {
      const ori = screen.orientation as OrientLock | undefined;
      void ori?.lock?.('landscape').catch(() => undefined);
    }
    window.dispatchEvent(new Event('resize'));
    window.setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
    window.setTimeout(() => window.dispatchEvent(new Event('resize')), 300);
    this.syncBanner();
  };

  public readonly syncBanner = (): void => {
    if (!this.banner || !this.labelEl) return;
    const fs = this.isFullscreen();
    const portrait = window.innerHeight > window.innerWidth;
    const canFs = this.canFullscreen();
    const show = !this.bannerDismissed && (!fs || portrait) && (canFs || portrait);
    this.banner.style.display = show ? 'flex' : 'none';
    if (show) {
      this.labelEl.textContent = canFs ? this.langMgr.t.mobileFsHint : this.langMgr.t.mobileIosHint;
    }
  };

  public dispose(): void {
    if (!this.isMobile) return;
    document.removeEventListener('touchend', this.onFirstGesture, true);
    document.removeEventListener('click', this.onFirstGesture, true);
    document.removeEventListener('fullscreenchange', this.onFsChange);
    document.removeEventListener('webkitfullscreenchange', this.onFsChange);
    window.removeEventListener('resize', this.syncBanner);
    window.removeEventListener('orientationchange', this.syncBanner);
    this.banner?.remove();
  }
}