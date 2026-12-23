import type { LanguageManager } from '../../language/LanguageManager.ts';
import type { CreatorPanelRefs } from './CreatorPanelRefs.ts';
import { bindFastTapDirect } from './TapHelper.ts';

export type AiStatusTone = 'idle' | 'waiting' | 'ask' | 'ok' | 'warn' | 'err';

export class CreatorAiBoxHelper {
  private refs: CreatorPanelRefs | null = null;

  constructor(
    private readonly langMgr: LanguageManager,
    private readonly onApply: (raw: string, force: boolean) => void,
    private readonly onToast: (msg: string) => void
  ) {}

  public bind(root: HTMLElement, refs: CreatorPanelRefs): void {
    this.refs = refs;
    const act = (name: string): HTMLElement | null => root.querySelector(`[data-act="${name}"]`);
    const pasteBtn = act('pasteAi');
    const copyInBtn = act('copyInBox');
    const copyOutBtn = act('copyOutBox');
    const closeOutBtn = act('closeOutBox');
    const forceBtn = act('forceApplyAi');

    if (pasteBtn) bindFastTapDirect(pasteBtn, () => this.pasteIntoInput());
    if (copyInBtn) bindFastTapDirect(copyInBtn, () => this.copyFromBox(refs.aiJsonIn));
    if (copyOutBtn) bindFastTapDirect(copyOutBtn, () => this.copyFromBox(refs.aiOutBox));
    if (closeOutBtn) bindFastTapDirect(closeOutBtn, () => { refs.aiOutWrap.style.display = 'none'; });
    if (forceBtn) bindFastTapDirect(forceBtn, () => this.onApply(refs.aiJsonIn.value, true));
    for (const cb of root.querySelectorAll<HTMLElement>('[data-act="clearAiBox"]')) {
      bindFastTapDirect(cb, () => this.clearInput());
    }
    refs.aiJsonIn.addEventListener('input', () => this.hideDuplicatePrompt());
  }

  public setStatus(tone: AiStatusTone, text: string, showDup = false): void {
    if (!this.refs) return;
    this.refs.aiStatusBox.className = `cr-ai-status ${tone}`;
    this.refs.aiStatusText.textContent = text;
    this.refs.aiDupRow.style.display = showDup ? 'flex' : 'none';
  }

  public showOutput(title: string, content: string, statusTone: AiStatusTone, statusMsg: string): void {
    if (!this.refs) return;
    this.refs.aiOutWrap.style.display = 'flex';
    this.refs.aiOutTitle.textContent = title;
    this.refs.aiOutBox.value = content;
    this.setStatus(statusTone, statusMsg, false);
    this.tryWriteClipboard(content);
  }

  public showAskResponse(jsonText: string): void {
    if (!this.refs) return;
    const isFa = this.langMgr.lang === 'fa';
    this.refs.aiJsonIn.value = '';
    this.showOutput(
      isFa ? '📤 پاسخ Ask (برای پیست در چت AI):' : '📤 Ask Context (Paste in AI chat):',
      jsonText,
      'ask',
      isFa ? '⏳ منتظر پاسخ نهایی AI... دیتای زیر کپی شد؛ در چت AI پیست کنید!' : '⏳ Waiting for AI... Context copied — paste back into AI chat!'
    );
    this.refs.aiOutBox.focus();
    this.refs.aiOutBox.select();
  }

  public showWaitingForAi(promptText: string, label: string): void {
    const isFa = this.langMgr.lang === 'fa';
    this.showOutput(
      label,
      promptText,
      'waiting',
      isFa ? '⏳ منتظر پاسخ از چت AI... پس از دریافت دستور/JSON پایین پیست کنید' : '⏳ Waiting for AI reply... Paste JSON/Ask below once received'
    );
  }

  public showApplied(count: number, summary: string, teleportedTo?: readonly [number, number]): void {
    const isFa = this.langMgr.lang === 'fa';
    const sum = summary ? ` (${summary})` : '';
    const tp = teleportedTo ? (isFa ? ` · 📍 انتقال به (${teleportedTo[0]}, ${teleportedTo[1]})` : ` · 📍 Moved to (${teleportedTo[0]}, ${teleportedTo[1]})`) : '';
    this.setStatus('ok', isFa ? `✅ ${count} دستور AI پیاده شد${sum}${tp}` : `✅ Applied ${count} AI ops${sum}${tp}`, false);
  }

  public showDuplicateWarning(): void {
    const isFa = this.langMgr.lang === 'fa';
    this.setStatus(
      'warn',
      isFa ? '⚠️ این دستور قبلاً روی همین سیاره پیاده شده! مطمئنید مجدد اجرا شود؟' : '⚠️ Already applied on this planet! Re-apply anyway?',
      true
    );
  }

  public showError(msg?: string): void {
    const isFa = this.langMgr.lang === 'fa';
    this.setStatus('err', msg ?? (isFa ? '❌ JSON نامعتبر است یا دستوری برای اجرا نداشت' : '❌ Invalid or empty AI JSON'), false);
  }

  public showFixReport(errSummary: string, aiFixPrompt: string, partialOk: boolean): void {
    const isFa = this.langMgr.lang === 'fa';
    this.showOutput(
      isFa ? '🩹 گزارش کوتاه خطا (به AI بدهید تا فقط همین خط اصلاح شود):' : '🩹 Compact Fix Report (Paste to AI):',
      aiFixPrompt,
      partialOk ? 'warn' : 'err',
      isFa ? `⚠️ ${errSummary}` : `⚠️ ${errSummary}`
    );
  }

  public hideDuplicatePrompt(): void {
    if (!this.refs) return;
    if (this.refs.aiDupRow.style.display !== 'none') this.refs.aiDupRow.style.display = 'none';
  }

  private clearInput(): void {
    if (!this.refs) return;
    const isFa = this.langMgr.lang === 'fa';
    this.refs.aiJsonIn.value = '';
    this.hideDuplicatePrompt();
    this.refs.aiJsonIn.focus();
    this.setStatus('idle', isFa ? '🧹 کادر پاک شد — آماده پیست دستور بعدی' : '🧹 Cleared — ready for next AI paste', false);
  }

  private copyFromBox(el: HTMLTextAreaElement): void {
    const isFa = this.langMgr.lang === 'fa';
    if (!el.value.trim()) {
      this.onToast(isFa ? 'کادر خالی است' : 'Box is empty');
      return;
    }
    el.focus();
    el.select();
    el.setSelectionRange(0, el.value.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    this.tryWriteClipboard(el.value);
    this.onToast(isFa ? (ok ? '📋 متن کپی شد ✓' : 'متن انتخاب شد — Ctrl+C یا Copy بزنید') : '📋 Copied / Selected ✓');
  }

  private pasteIntoInput(): void {
    if (!this.refs) return;
    const r = this.refs;
    const isFa = this.langMgr.lang === 'fa';
    if (!navigator.clipboard?.readText) {
      r.aiJsonIn.focus();
      this.setStatus('warn', isFa ? 'کادر آماده شد؛ Ctrl+V یا نگه داشتن انگشت ← Paste را بزنید' : 'Focused — press Ctrl+V or long-press Paste');
      return;
    }
    void navigator.clipboard.readText().then((txt) => {
      if (txt.trim()) {
        r.aiJsonIn.value = txt;
        this.hideDuplicatePrompt();
        this.setStatus('waiting', isFa ? '📋 پیست شد — حالا دکمه «اجرا» را بزنید' : '📋 Pasted — click Apply Ops');
      } else {
        r.aiJsonIn.focus();
        this.setStatus('warn', isFa ? 'کلیپ‌بورد خالی است؛ دستی پیست کنید' : 'Clipboard empty — paste manually');
      }
    }).catch(() => {
      r.aiJsonIn.focus();
      this.setStatus('warn', isFa ? 'مرورگر مجوز خواندن کلیپ‌بورد نداد؛ کادر انتخاب شد (Ctrl+V بزنید)' : 'Clipboard read blocked — press Ctrl+V in box');
    });
  }

  private tryWriteClipboard(text: string): void {
    if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(text).catch(() => undefined);
  }
}