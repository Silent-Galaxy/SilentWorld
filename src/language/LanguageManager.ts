import { LOCALES, type LocaleDict, type LocaleId } from './locales.ts';

export class LanguageManager {
  private current: LocaleId = 'fa';

  constructor() {
    this.applyDocumentDirection();
  }

  public get lang(): LocaleId {
    return this.current;
  }

  public get t(): LocaleDict {
    return LOCALES[this.current];
  }

  public toggle(): LocaleId {
    this.current = this.current === 'fa' ? 'en' : 'fa';
    this.applyDocumentDirection();
    return this.current;
  }

  private applyDocumentDirection(): void {
    document.documentElement.lang = this.current;
    document.documentElement.dir = this.current === 'fa' ? 'rtl' : 'ltr';
  }
}