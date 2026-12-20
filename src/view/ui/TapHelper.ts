const TAP_MOVE_SQ = 16 * 16;
const TAP_MAX_MS = 750;
const GHOST_CLICK_MS = 500;
const GHOST_CLICK_DIST_SQ = 36 * 36;

let globalTapMs = 0;
let globalTapX = 0;
let globalTapY = 0;
let globalGuardInstalled = false;

function recordTouchTap(x: number, y: number): void {
  globalTapMs = performance.now();
  globalTapX = x;
  globalTapY = y;
  if (globalGuardInstalled || typeof document === 'undefined') return;
  globalGuardInstalled = true;
  document.addEventListener(
    'click',
    (e: MouseEvent) => {
      if (e.clientX === 0 && e.clientY === 0) return;
      if (performance.now() - globalTapMs > GHOST_CLICK_MS) return;
      const dx = e.clientX - globalTapX;
      const dy = e.clientY - globalTapY;
      if (dx * dx + dy * dy <= GHOST_CLICK_DIST_SQ) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    },
    true
  );
}

export function stopTouchLeak(el: HTMLElement): void {
  const stop = (e: Event): void => e.stopPropagation();
  el.addEventListener('pointerdown', stop);
  el.addEventListener('touchstart', stop, { passive: true });
}

export function bindFastTap(
  root: HTMLElement,
  selector: string,
  onTap: (target: HTMLElement, ev: Event) => void
): void {
  let downId: number | null = null;
  let downX = 0;
  let downY = 0;
  let downMs = 0;
  let downEl: HTMLElement | null = null;
  let lastTouchTapMs = 0;

  root.addEventListener('pointerdown', (e: PointerEvent) => {
    e.stopPropagation();
    if (e.pointerType === 'mouse') return;
    const hit = (e.target as HTMLElement | null)?.closest<HTMLElement>(selector);
    if (!hit) return;
    downId = e.pointerId;
    downX = e.clientX;
    downY = e.clientY;
    downMs = performance.now();
    downEl = hit;
  });

  root.addEventListener('pointerup', (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || downId !== e.pointerId) return;
    const startEl = downEl;
    downId = null;
    downEl = null;
    if (!startEl) return;
    const dx = e.clientX - downX;
    const dy = e.clientY - downY;
    if (dx * dx + dy * dy > TAP_MOVE_SQ || performance.now() - downMs > TAP_MAX_MS) return;
    lastTouchTapMs = performance.now();
    recordTouchTap(e.clientX, e.clientY);
    e.stopPropagation();
    onTap(startEl, e);
  });

  root.addEventListener('pointercancel', (e: PointerEvent) => {
    if (downId === e.pointerId) {
      downId = null;
      downEl = null;
    }
  });

  root.addEventListener('click', (e: MouseEvent) => {
    if (performance.now() - lastTouchTapMs < GHOST_CLICK_MS) {
      e.stopPropagation();
      return;
    }
    const hit = (e.target as HTMLElement | null)?.closest<HTMLElement>(selector);
    if (!hit) return;
    e.stopPropagation();
    onTap(hit, e);
  });
}

export function bindFastTapDirect(btn: HTMLElement, onTap: (ev: Event) => void): void {
  let downId: number | null = null;
  let downX = 0;
  let downY = 0;
  let downMs = 0;
  let lastTouchTapMs = 0;

  btn.addEventListener('pointerdown', (e: PointerEvent) => {
    e.stopPropagation();
    if (e.pointerType === 'mouse') return;
    downId = e.pointerId;
    downX = e.clientX;
    downY = e.clientY;
    downMs = performance.now();
  });

  btn.addEventListener('pointerup', (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || downId !== e.pointerId) return;
    downId = null;
    const dx = e.clientX - downX;
    const dy = e.clientY - downY;
    if (dx * dx + dy * dy > TAP_MOVE_SQ || performance.now() - downMs > TAP_MAX_MS) return;
    lastTouchTapMs = performance.now();
    recordTouchTap(e.clientX, e.clientY);
    e.stopPropagation();
    onTap(e);
  });

  btn.addEventListener('pointercancel', (e: PointerEvent) => {
    if (downId === e.pointerId) downId = null;
  });

  btn.addEventListener('click', (e: MouseEvent) => {
    if (performance.now() - lastTouchTapMs < GHOST_CLICK_MS) {
      e.stopPropagation();
      return;
    }
    e.stopPropagation();
    onTap(e);
  });
}